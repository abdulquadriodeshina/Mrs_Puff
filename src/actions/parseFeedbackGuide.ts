'use server'

import { ai } from '@/lib/genkit'
import { getAuth } from 'firebase-admin/auth'
import { cookies } from 'next/headers'
import mammoth from 'mammoth'
import type { FeedbackGuide } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

const PARSE_PROMPT = `You are reading a feedback guide document for a behavioural science assessment.

The document contains:
1. A set of questions at the top (the same questions every delegate answers)
2. Multiple example delegate submissions — each delegate's responses to those questions, followed by the consultant's overall written feedback for that delegate

Your task is to extract the full structure.

Return ONLY a valid JSON object with this exact shape:
{
  "questions": [
    { "question_id": "Q1", "question_text": "..." },
    { "question_id": "Q2", "question_text": "..." }
  ],
  "examples": [
    {
      "delegate_label": "Delegate A",
      "responses": [
        { "question_id": "Q1", "response_text": "..." },
        { "question_id": "Q2", "response_text": "..." }
      ],
      "feedback": "The consultant's overall written feedback for this delegate..."
    }
  ]
}

Rules:
- question_id values must be short identifiers: "Q1", "Q2", "Q3", etc. — matching the order they appear
- Each delegate's responses should map to the same question_ids as the questions array
- A delegate's responses may be split into sub-parts (i, ii, iii) or merged into paragraphs — capture all of it as one response_text per question
- The feedback field is the consultant's overall paragraph(s) of written feedback for that delegate
- delegate_label should be a short label: "Delegate 1", "Delegate 2", or whatever label appears in the document
- Use empty string "" rather than null for any missing text

No markdown fences, no explanation.`

function extractJson(raw: string): FeedbackGuide {
  const cleaned = raw.trim().replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
  const parsed = JSON.parse(cleaned)
  if (!Array.isArray(parsed.questions) || !Array.isArray(parsed.examples)) {
    throw new Error('Unexpected response shape from AI')
  }
  if (parsed.questions.length === 0) {
    throw new Error('No questions found in document')
  }
  return parsed as FeedbackGuide
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callGeminiWithRetry(promptParts: any, maxAttempts = 4): Promise<{ text: string }> {
  let lastError: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.generate({ prompt: promptParts, config: { temperature: 0 } })
    } catch (err) {
      lastError = err
      const is503 = err instanceof Error && (err.message.includes('503') || err.message.includes('Service Unavailable'))
      const isRetryable = is503 || (err instanceof Error && err.message.includes('429'))
      if (!isRetryable || attempt === maxAttempts) throw err
      // Exponential backoff: 3s, 6s, 12s
      await new Promise((res) => setTimeout(res, 3000 * attempt))
    }
  }
  throw lastError
}

export async function parseFeedbackGuide(
  base64: string,
  mimeType: string,
  filename: string,
): Promise<FeedbackGuide> {
  await getUid()

  const buffer = Buffer.from(base64, 'base64')

  // Detect real file type by magic bytes — browser MIME type can be wrong or empty
  const isDocx = buffer[0] === 0x50 && buffer[1] === 0x4b // PK zip header
  const isPdf  = buffer[0] === 0x25 && buffer[1] === 0x50 // %P

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let promptParts: any

  if (isPdf) {
    promptParts = [
      { media: { url: `data:application/pdf;base64,${base64}` } },
      { text: PARSE_PROMPT },
    ]
  } else if (isDocx) {
    const extracted = await mammoth.extractRawText({ buffer })
    promptParts = [{ text: `${PARSE_PROMPT}\n\nDocument content:\n${extracted.value}` }]
  } else {
    promptParts = [{ text: `${PARSE_PROMPT}\n\nDocument content:\n${buffer.toString('utf-8')}` }]
  }

  const result = await callGeminiWithRetry(promptParts)

  try {
    return extractJson(result.text)
  } catch {
    // JSON parse failed — retry the whole call once more
    const retry = await callGeminiWithRetry(promptParts)
    return extractJson(retry.text)
  }
}
