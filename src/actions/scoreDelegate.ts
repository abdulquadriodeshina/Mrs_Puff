'use server'

import { adminDb } from '@/lib/firebase-admin'
import { ai } from '@/lib/genkit'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import { resolveToneReference } from './toneReferenceResolver'
import type { Cohort, DelegateResponse, ScoringResult, QuestionScore, ModuleSummary } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

function firstNameOnly(fullName: string): string {
  return fullName.trim().split(/\s+/)[0]
}

function buildScoringPrompt(
  toneReference: string,
  delegateName: string,
  questionText: string,
  responseText: string | null,
  maxMarks: number,
  rubric: { valid_answer_themes: string[]; scoring_criteria: string; notes: string },
): string {
  const firstName = firstNameOnly(delegateName)
  return `You are a behavioural science assessment marker for Cowry Consulting.

TONE AND STYLE GUIDE — this is the most important instruction. Study this consultant's voice carefully and replicate it exactly: their vocabulary, sentence rhythm, level of formality, warmth, and how they phrase criticism and praise:
${toneReference}

The delegate's first name is: ${firstName}

Question: ${questionText}
Max marks: ${maxMarks}
Rubric:
- Valid answer themes: ${rubric.valid_answer_themes.join('; ')}
- Scoring criteria: ${rubric.scoring_criteria}
- Notes: ${rubric.notes || 'None'}

Delegate's answer: ${responseText ?? '[No answer provided]'}

Feedback rules:
- Write 1–3 sentences of specific, substantive feedback grounded in what the delegate actually wrote
- The tone guide above is your primary instruction — every word choice, sentence length, and level of directness must match that consultant's voice
- Do NOT begin the feedback with the delegate's name. Never open with "[Name], you..." or "[Name], your..."
- Use "${firstName}" sparingly — at most once, and only mid-sentence or at the end when it feels natural. Most feedback should not use the name at all
- Never use a formulaic opener. Do not start with praise words like "Great", "Well done", "Excellent" unless the tone guide does that consistently
- Lead with a direct, specific observation about their answer — vary how you open each piece of feedback
- Reference at least one concrete thing from the delegate's answer
- Null or blank answers: score 0, one brief encouraging sentence in the consultant's voice

Return ONLY JSON: { "score": number, "feedback": string }
No markdown fences, no explanation.`
}

function parseScoreJson(raw: string): { score: number; feedback: string } {
  const cleaned = raw.trim().replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
  const parsed = JSON.parse(cleaned)
  if (typeof parsed.score !== 'number' || typeof parsed.feedback !== 'string') {
    throw new Error('Invalid score response shape')
  }
  return parsed
}

function validateScore(score: number, maxMarks: number): number {
  const rounded = Math.round(score)
  if (rounded < 0) return 0
  if (rounded > maxMarks) return maxMarks
  return rounded
}

export async function scoreDelegate(
  delegateResponseId: string,
  cohortId: string,
): Promise<ScoringResult & { id: string }> {
  const uid = await getUid()

  // Load cohort
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }
  const cohort = cohortSnap.data() as Cohort

  // Load delegate response
  const responseSnap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('delegateResponses')
    .doc(delegateResponseId)
    .get()
  if (!responseSnap.exists) throw new Error('Delegate response not found')
  const delegateResponse = responseSnap.data() as DelegateResponse

  // Never auto-regenerate — return existing result if it exists
  const existingSnap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .where('delegate_response_id', '==', delegateResponseId)
    .limit(1)
    .get()

  if (!existingSnap.empty) {
    const doc = existingSnap.docs[0]
    const data = JSON.parse(JSON.stringify(doc.data())) as ScoringResult
    return { id: doc.id, ...data }
  }

  const toneReference = await resolveToneReference(uid)

  // Map delegate responses by question_id for O(1) lookup
  const responseMap = new Map(
    delegateResponse.responses.map((r) => [r.question_id, r.response_text]),
  )

  // Score sub-questions sequentially to stay within RPM limits
  const questionScores: QuestionScore[] = []
  for (const question of cohort.question_bank) {
    const responseText = responseMap.get(question.question_id) ?? null
    const prompt = buildScoringPrompt(
      toneReference,
      delegateResponse.delegate_name,
      question.question_text,
      responseText,
      question.max_marks,
      question.rubric,
    )

    const attempt = async () => {
      const r = await ai.generate({ prompt, config: { temperature: 0.2 } })
      return parseScoreJson(r.text)
    }

    let score: number
    let feedback: string

    try {
      const first = await attempt()
      score = validateScore(first.score, question.max_marks)
      feedback = first.feedback
    } catch {
      // Wait 4s then retry — gives rate limiter time to recover
      await new Promise((res) => setTimeout(res, 4000))
      try {
        const retry = await attempt()
        score = validateScore(retry.score, question.max_marks)
        feedback = retry.feedback
      } catch {
        score = 0
        feedback = 'Scoring failed — please review manually.'
      }
    }

    questionScores.push({
      question_id: question.question_id,
      score,
      max_marks: question.max_marks,
      feedback,
      edited_by_consultant: false,
      edited_at: null,
    })
  }

  const totalScore = questionScores.reduce((sum, q) => sum + q.score, 0)

  // Build module summary stubs — populated on demand via generateModuleSummary
  const moduleSummaries: ModuleSummary[] = cohort.modules.map((m) => {
    const moduleScore = questionScores
      .filter((q) => {
        const entry = cohort.question_bank.find((qb) => qb.question_id === q.question_id)
        return entry?.module_id === m.module_id
      })
      .reduce((sum, q) => sum + q.score, 0)

    return {
      module_id: m.module_id,
      module_name: m.module_name,
      module_score: moduleScore,
      module_max_marks: m.max_marks,
      summary_feedback: '',
      generated_at: null,
    }
  })

  const now = new Date()
  const scoredAtStub = { seconds: Math.floor(now.getTime() / 1000), nanoseconds: 0 }

  const writePayload = {
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    total_score: totalScore,
    scored_at: FieldValue.serverTimestamp(),
    question_scores: questionScores,
    module_summaries: moduleSummaries,
  }

  const ref = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .add(writePayload)

  return {
    id: ref.id,
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    total_score: totalScore,
    scored_at: scoredAtStub,
    question_scores: questionScores,
    module_summaries: moduleSummaries,
  }
}
