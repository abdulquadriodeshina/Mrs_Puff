'use server'

import { adminDb } from '@/lib/firebase-admin'
import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import mammoth from 'mammoth'
import type { Cohort, ParsedResponse } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

export interface DelegateFileInput {
  base64: string
  filename: string
  mimeType: string
}

export interface StoreDelegateResponsesResult {
  new_delegates: Array<{ name: string; responseId: string; filename: string }>
  skipped_files: string[]
  failed_files: Array<{ filename: string; error: string }>
}

export type SingleDelegateResult =
  | { status: 'new'; delegate: { name: string; responseId: string; filename: string } }
  | { status: 'skipped' }
  | { status: 'failed'; error: string }

function buildParsePrompt(questionIds: string[]): string {
  return `You are extracting information from a delegate assessment response document.

Find and extract:
1. The delegate's full name — usually near the top, labelled "Name:", "Delegate:", or similar. If unlabelled, use the name you can identify from context.
2. Their organisation — labelled "Organisation:", "Company:", "Organisation/Employer:", or similar. Use "Unknown" if not found.
3. Their written answers — one per question ID listed below.

Question IDs to extract answers for: ${JSON.stringify(questionIds)}

For each question ID, find the delegate's written answer. The document may label questions as numbers, letters, or use headings. Match as best you can.
If a delegate did not answer a question, set response_text to null.

You MUST return ONLY a single valid JSON object — no markdown fences, no explanation, no extra text before or after.

Required JSON shape:
{
  "delegate_name": "Full Name Here",
  "organisation": "Organisation Name Here",
  "responses": [
    { "question_id": "${questionIds[0] ?? '1'}", "response_text": "their answer text" },
    { "question_id": "${questionIds[1] ?? '2'}", "response_text": null }
  ]
}

Every question ID in [${questionIds.map((id) => `"${id}"`).join(', ')}] must appear exactly once in the responses array.`
}

function parseDelegateJson(
  raw: string,
  questionIds: string[],
): { delegate_name: string; organisation: string; responses: ParsedResponse[] } {
  // Strip markdown fences if present
  const cleaned = raw
    .trim()
    .replace(/^```json?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()

  // Extract first JSON object from response in case model added preamble text
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error(`AI did not return JSON. Raw response (first 300 chars): ${cleaned.slice(0, 300)}`)
  }

  const parsed = JSON.parse(jsonMatch[0])

  // Accept common alternative field names the model might use
  const name: unknown = parsed.delegate_name ?? parsed.name ?? parsed.delegate ?? parsed.participant
  const org: unknown = parsed.organisation ?? parsed.organization ?? parsed.company ?? parsed.employer
  const responses: unknown = parsed.responses ?? parsed.answers ?? parsed.questions

  if (typeof name !== 'string') {
    throw new Error(`AI response missing delegate_name. Keys returned: ${Object.keys(parsed).join(', ')}`)
  }
  if (!Array.isArray(responses)) {
    throw new Error(`AI response missing responses array. Keys returned: ${Object.keys(parsed).join(', ')}`)
  }

  // Build map from what Gemini returned — accept question_id or id
  const responseMap = new Map<string, string | null>()
  for (const r of responses as Array<Record<string, unknown>>) {
    const qid = String(r.question_id ?? r.id ?? r.question ?? '')
    const text = r.response_text ?? r.answer ?? r.text ?? r.response ?? null
    if (qid) responseMap.set(qid, typeof text === 'string' ? text : null)
  }

  // Ensure every expected question ID is present, filling null for any missing
  const parsedResponses: ParsedResponse[] = questionIds.map((id) => ({
    question_id: id,
    response_text: responseMap.has(id) ? (responseMap.get(id) ?? null) : null,
  }))

  return {
    delegate_name: String(name).trim() || 'Unknown',
    organisation: typeof org === 'string' ? org.trim() || 'Unknown' : 'Unknown',
    responses: parsedResponses,
  }
}

// Single-file version — call this per file from the client so each invocation
// stays well within Vercel's 10s serverless function limit.
export async function storeSingleDelegateResponse(
  cohortId: string,
  file: DelegateFileInput,
): Promise<SingleDelegateResult> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }
  const cohort = cohortSnap.data() as Cohort
  const isCognitive = cohort.mode === 'cognitive'
  const cognitiveQuestions = isCognitive
    ? (cohort.cognitive_module_guides?.flatMap((g) => g.feedback_guide.questions) ??
       cohort.feedback_guide?.questions ?? [])
    : []
  const questionIds = isCognitive
    ? cognitiveQuestions.map((q) => q.question_id)
    : cohort.question_bank.map((q) => q.question_id)

  if (questionIds.length === 0) {
    throw new Error(
      isCognitive
        ? 'Feedback guide is empty — complete setup before uploading delegate responses'
        : 'Question bank is empty — complete setup before uploading delegate responses',
    )
  }

  // Deduplication check
  const existingSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('delegateResponses')
    .where('source_filename', '==', file.filename)
    .limit(1)
    .get()

  if (!existingSnap.empty) return { status: 'skipped' }

  const prompt = buildParsePrompt(questionIds)

  const attempt = async () => {
    const buffer = Buffer.from(file.base64, 'base64')
    const isDocx = buffer[0] === 0x50 && buffer[1] === 0x4b
    const isPdf  = buffer[0] === 0x25 && buffer[1] === 0x50

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let promptParts: any[]
    if (isDocx) {
      const extracted = await mammoth.extractRawText({ buffer })
      promptParts = [{ text: `${prompt}\n\nDocument content:\n${extracted.value}` }]
    } else if (isPdf) {
      promptParts = [
        { media: { url: `data:application/pdf;base64,${file.base64}` } },
        { text: prompt },
      ]
    } else {
      promptParts = [{ text: `${prompt}\n\nDocument content:\n${buffer.toString('utf-8')}` }]
    }

    const geminiResult = await generateWithRetry({ prompt: promptParts, config: { temperature: 0 } })
    return parseDelegateJson(geminiResult.text, questionIds)
  }

  try {
    let parsed: ReturnType<typeof parseDelegateJson>
    try {
      parsed = await attempt()
    } catch {
      parsed = await attempt()
    }

    const ref = await adminDb
      .collection('cohorts').doc(cohortId)
      .collection('delegateResponses')
      .add({
        delegate_name: parsed.delegate_name,
        organisation: parsed.organisation,
        source_filename: file.filename,
        parsed_at: FieldValue.serverTimestamp(),
        is_locked: true,
        parse_method: 'llm',
        responses: parsed.responses,
      })

    await adminDb.collection('cohorts').doc(cohortId).update({
      total_delegates: FieldValue.increment(1),
      last_updated: FieldValue.serverTimestamp(),
    })

    return { status: 'new', delegate: { name: parsed.delegate_name, responseId: ref.id, filename: file.filename } }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { status: 'failed', error: message }
  }
}

export async function storeDelegateResponses(
  cohortId: string,
  files: DelegateFileInput[],
): Promise<StoreDelegateResponsesResult> {
  const uid = await getUid()

  // Load cohort — verify ownership and get question bank
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }
  const cohort = cohortSnap.data() as Cohort
  const isCognitive = cohort.mode === 'cognitive'
  const cognitiveQuestions = isCognitive
    ? (cohort.cognitive_module_guides?.flatMap((g) => g.feedback_guide.questions) ??
       cohort.feedback_guide?.questions ?? [])
    : []
  const questionIds = isCognitive
    ? cognitiveQuestions.map((q) => q.question_id)
    : cohort.question_bank.map((q) => q.question_id)

  if (questionIds.length === 0) {
    throw new Error(
      isCognitive
        ? 'Feedback guide is empty — complete setup before uploading delegate responses'
        : 'Question bank is empty — complete setup before uploading delegate responses',
    )
  }

  // Load existing filenames for deduplication — check before any parsing begins
  const existingSnap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('delegateResponses')
    .select('source_filename')
    .get()

  const existingFilenames = new Set(
    existingSnap.docs.map((d) => d.data().source_filename as string),
  )

  const result: StoreDelegateResponsesResult = {
    new_delegates: [],
    skipped_files: [],
    failed_files: [],
  }

  let newDelegateCount = 0
  const prompt = buildParsePrompt(questionIds)

  for (const { base64, filename } of files) {
    // Deduplication — skip if already uploaded
    if (existingFilenames.has(filename)) {
      result.skipped_files.push(filename)
      continue
    }

    const attempt = async () => {
      const buffer = Buffer.from(base64, 'base64')

      // Detect real file type by magic bytes — filenames like "foo.docx.pdf" lie
      const isDocx = buffer[0] === 0x50 && buffer[1] === 0x4b // PK zip header
      const isPdf  = buffer[0] === 0x25 && buffer[1] === 0x50 // %P

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let promptParts: any[]

      if (isDocx) {
        const extracted = await mammoth.extractRawText({ buffer })
        promptParts = [{ text: `${prompt}\n\nDocument content:\n${extracted.value}` }]
      } else if (isPdf) {
        promptParts = [
          { media: { url: `data:application/pdf;base64,${base64}` } },
          { text: prompt },
        ]
      } else {
        // Fallback: treat as plain text
        promptParts = [{ text: `${prompt}\n\nDocument content:\n${buffer.toString('utf-8')}` }]
      }

      const geminiResult = await generateWithRetry({ prompt: promptParts, config: { temperature: 0 } })
      return parseDelegateJson(geminiResult.text, questionIds)
    }

    try {
      let parsed: ReturnType<typeof parseDelegateJson>

      try {
        parsed = await attempt()
      } catch {
        // Retry once after a short delay
        await new Promise((res) => setTimeout(res, 4000))
        parsed = await attempt()
      }

      const ref = await adminDb
        .collection('cohorts')
        .doc(cohortId)
        .collection('delegateResponses')
        .add({
          delegate_name: parsed.delegate_name,
          organisation: parsed.organisation,
          source_filename: filename,
          parsed_at: FieldValue.serverTimestamp(),
          is_locked: true,
          parse_method: 'llm',
          responses: parsed.responses,
        })

      result.new_delegates.push({ name: parsed.delegate_name, responseId: ref.id, filename })
      newDelegateCount++
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      result.failed_files.push({ filename, error: message })
    }

    // Respect 15 RPM free-tier limit — wait between files
    await new Promise((res) => setTimeout(res, 4000))
  }

  // Increment total_delegates atomically
  if (newDelegateCount > 0) {
    await adminDb
      .collection('cohorts')
      .doc(cohortId)
      .update({
        total_delegates: FieldValue.increment(newDelegateCount),
        last_updated: FieldValue.serverTimestamp(),
      })
  }

  return result
}
