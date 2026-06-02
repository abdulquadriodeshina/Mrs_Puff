'use server'

import { ai } from '@/lib/genkit'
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

const PARSE_PROMPT = `Extract all modules and sub-questions from this assessment document.

For each module extract:
- module_id (e.g. "1", "2")
- module_name (the section title, e.g. "Module 1 — Implicit Research")
- question_ids (array of all sub-question IDs in this module)
- max_marks (sum of all sub-question marks in this module)

For each sub-question extract:
- question_id (e.g. "1.1", "1.2", "2.3")
- module_id (parent module)
- module_name (parent module name)
- question_text (full question text)
- max_marks (integer)
- rubric.valid_answer_themes (string array — key concepts a good answer should cover)
- rubric.scoring_criteria (string — how marks are awarded)
- rubric.notes (string — any additional marking guidance, empty string if none)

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
  return ai.generate({ prompt: promptParts, config: { temperature: 0 } })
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
