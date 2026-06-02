'use server'

import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { cookies } from 'next/headers'
import mammoth from 'mammoth'
import type { Module, QuestionBankEntry } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

const PARSE_PROMPT = `You are extracting a marking scheme from an assessment document. Your job is to faithfully capture the EXACT marking criteria — do not summarise, paraphrase, or infer. Copy the criteria as literally as possible.

For each module extract:
- module_id (e.g. "1", "2")
- module_name (the section title, e.g. "Module 1 — Implicit Research")
- question_ids (array of all sub-question IDs in this module)
- max_marks (sum of all sub-question marks in this module)

For each sub-question extract:
- question_id (e.g. "1.1", "1.2", "2.3")
- module_id (parent module)
- module_name (parent module name)
- question_text (full question text — copy verbatim)
- max_marks (integer)
- rubric.valid_answer_themes: string array — copy each acceptable answer point or theme VERBATIM from the marking scheme. Include every bullet point, every acceptable answer listed, every specific concept named. Do not merge, summarise, or condense. If the scheme lists 5 bullet points, the array must have 5 entries.
- rubric.scoring_criteria: copy the mark allocation logic VERBATIM — e.g. "Award 1 mark for each valid theme up to a maximum of 3" or "Full marks only if candidate identifies X AND explains Y". Include any "do not award" or "accept/reject" conditions exactly as written.
- rubric.notes: copy verbatim any additional guidance, common errors to watch for, exemplar answers, or boundary decisions. Empty string only if genuinely nothing is there.

Critical rules:
- NEVER invent or infer rubric content that is not in the document
- NEVER condense multiple bullet points into one
- If the marking scheme uses exact wording like "must include", "only award if", "reject if", copy it exactly
- Preserve mark boundaries — if the scheme says "2 marks for X, 1 mark for Y, 0 for anything else", capture that exactly in scoring_criteria

Return ONLY a valid JSON object with this exact shape:
{
  "modules": [{ "module_id": "1", "module_name": "...", "question_ids": ["1.1","1.2"], "max_marks": 10 }],
  "question_bank": [{ "question_id": "1.1", "module_id": "1", "module_name": "...", "question_text": "...", "max_marks": 5, "rubric": { "valid_answer_themes": [], "scoring_criteria": "...", "notes": "" } }]
}
No markdown fences, no explanation.`

function extractJson(raw: string): { modules: Module[]; question_bank: QuestionBankEntry[] } {
  const cleaned = raw.trim().replace(/^```json?\n?/i, '').replace(/\n?```$/i, '')
  const parsed = JSON.parse(cleaned)
  if (!Array.isArray(parsed.modules) || !Array.isArray(parsed.question_bank)) {
    throw new Error('Unexpected response shape from AI')
  }
  return { modules: parsed.modules, question_bank: parsed.question_bank }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function callGemini(promptParts: any) {
  return generateWithRetry({ prompt: promptParts, config: { temperature: 0 } })
}

export async function parseQuestionBank(
  base64: string,
  mimeType: string,
  filename: string,
): Promise<{ modules: Module[]; question_bank: QuestionBankEntry[] }> {
  await getUid()

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let promptParts: any

  if (mimeType === 'application/pdf') {
    promptParts = [
      { media: { url: `data:application/pdf;base64,${base64}` } },
      { text: PARSE_PROMPT },
    ]
  } else {
    let textContent: string
    if (
      mimeType ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const buffer = Buffer.from(base64, 'base64')
      const extracted = await mammoth.extractRawText({ buffer })
      textContent = extracted.value
    } else {
      // TXT
      textContent = Buffer.from(base64, 'base64').toString('utf-8')
    }
    promptParts = [{ text: `${PARSE_PROMPT}\n\nDocument content:\n${textContent}` }]
  }

  const result = await callGemini(promptParts)

  try {
    return extractJson(result.text)
  } catch {
    // Retry once with the same document
    const retry = await callGemini(promptParts)
    return extractJson(retry.text)
  }
}
