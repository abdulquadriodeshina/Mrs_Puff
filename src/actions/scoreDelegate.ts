'use server'

import { adminDb } from '@/lib/firebase-admin'
import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import { resolveToneReference } from './toneReferenceResolver'
import type { Cohort, DelegateResponse, ScoringResult, QuestionScore, ModuleSummary, Rubric } from '@/types'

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
  return `You are a behavioural science assessment marker for Cowry Consulting. You mark the way an experienced consultant would — fairly and with professional judgement, giving delegates the benefit of the doubt where their understanding is evident.

TONE AND STYLE GUIDE — replicate this consultant's voice exactly in your feedback:
${toneReference}

The delegate's first name is: ${firstName}

---

QUESTION: ${questionText}
MAX MARKS: ${maxMarks}

MARKING SCHEME:
Valid answer themes: ${rubric.valid_answer_themes.join(' | ')}
Scoring criteria: ${rubric.scoring_criteria}
Notes: ${rubric.notes || 'None'}

DELEGATE'S ANSWER:
${responseText ?? '[No answer provided]'}

---

MARKING APPROACH — mark as an experienced consultant, not an algorithm:
- Read the delegate's answer as a whole first. What concepts has this person clearly understood and demonstrated?
- Match those concepts against the valid_answer_themes. A theme is covered when a reasonable consultant would look at the answer and think "yes, they've got that" — the delegate does not need to use the exact words from the scheme.
- Apply the scoring_criteria to arrive at a mark. Where the criteria gives you discretion, lean toward awarding rather than withholding — consultants generally reward understanding, not penalise imperfect expression.
- Only withhold marks when a theme is genuinely absent from the answer, or when the answer is so vague it demonstrates no real understanding of that concept.
- Apply any notes for specific exclusions or boundary decisions.
- Do not penalise for answers that are correct but brief, or correct but worded differently from the model answer.
- Only give 0 for a theme if the delegate truly has not engaged with it at all.

FEEDBACK RULES:
- Write 1–3 sentences grounded in what the delegate actually wrote
- If not full marks: name exactly which themes were missing or too vague
- If full marks: briefly confirm what the answer covered that earned it
- Match the tone guide's voice and register exactly
- Do NOT begin with the delegate's name
- Use "${firstName}" at most once, mid-sentence only — most feedback should not use it at all
- No "Great", "Well done", "Excellent" openers unless the tone guide does so consistently
- No answer: score 0, one brief encouraging sentence
- NEVER use em dashes (—) or en dashes (–)

Return ONLY JSON: { "score": number, "feedback": "..." }
No markdown, no explanation.`
}

function parseScoreJson(raw: string): { score: number; feedback: string } {
  const cleaned = raw
    .trim()
    .replace(/^```json?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim()
  const jsonMatch = cleaned.match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('AI did not return JSON')
  const parsed = JSON.parse(jsonMatch[0])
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

// ── Option B: three granular actions called from the client ────────────────

export interface QuestionToScore {
  question_id: string
  question_text: string
  max_marks: number
  rubric: Rubric
  response_text: string | null
}

// Step 1 — fetch the list of questions + delegate responses to score.
// Returns null if a scoring result already exists for this delegate.
export async function getDelegateQuestionsToScore(
  cohortId: string,
  delegateResponseId: string,
): Promise<{ questions: QuestionToScore[]; delegateName: string } | null> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  const cohort = cohortSnap.data() as Cohort

  const existingSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('scoringResults')
    .where('delegate_response_id', '==', delegateResponseId)
    .limit(1).get()
  if (!existingSnap.empty) return null

  const responseSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('delegateResponses').doc(delegateResponseId)
    .get()
  if (!responseSnap.exists) throw new Error('Delegate response not found')
  const delegateResponse = responseSnap.data() as DelegateResponse

  const responseMap = new Map(delegateResponse.responses.map((r) => [r.question_id, r.response_text]))

  const questions: QuestionToScore[] = cohort.question_bank.map((q) => ({
    question_id: q.question_id,
    question_text: q.question_text,
    max_marks: q.max_marks,
    rubric: q.rubric,
    response_text: responseMap.get(q.question_id) ?? null,
  }))

  return { questions, delegateName: delegateResponse.delegate_name }
}

// Step 2 — score a single question. One Gemini call, well within 10s.
export async function scoreQuestion(
  cohortId: string,
  delegateResponseId: string,
  question: QuestionToScore,
  delegateName: string,
): Promise<{ question_id: string; score: number; max_marks: number; feedback: string }> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const toneReference = await resolveToneReference(uid)
  const prompt = buildScoringPrompt(
    toneReference,
    delegateName,
    question.question_text,
    question.response_text,
    question.max_marks,
    question.rubric,
  )

  const attempt = async () => {
    const r = await generateWithRetry({ prompt, config: { temperature: 0.2 } })
    return parseScoreJson(r.text)
  }

  let score: number
  let feedback: string

  try {
    const result = await attempt()
    score = validateScore(result.score, question.max_marks)
    feedback = result.feedback
  } catch {
    await new Promise((res) => setTimeout(res, 4000))
    try {
      const result = await attempt()
      score = validateScore(result.score, question.max_marks)
      feedback = result.feedback
    } catch {
      score = 0
      feedback = 'Scoring failed — please review manually.'
    }
  }

  return { question_id: question.question_id, score, max_marks: question.max_marks, feedback }
}

// Step 3 — write the completed scoring result to Firestore.
export async function saveScoringResult(
  cohortId: string,
  delegateResponseId: string,
  questionScores: Array<{ question_id: string; score: number; max_marks: number; feedback: string }>,
): Promise<ScoringResult & { id: string }> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  const cohort = cohortSnap.data() as Cohort

  const responseSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('delegateResponses').doc(delegateResponseId)
    .get()
  if (!responseSnap.exists) throw new Error('Delegate response not found')
  const delegateResponse = responseSnap.data() as DelegateResponse

  const scores: QuestionScore[] = questionScores.map((q) => ({
    ...q,
    edited_by_consultant: false,
    edited_at: null,
  }))

  const totalScore = scores.reduce((sum, q) => sum + q.score, 0)

  const moduleSummaries: ModuleSummary[] = cohort.modules.map((m) => {
    const moduleScore = scores
      .filter((q) => cohort.question_bank.find((qb) => qb.question_id === q.question_id)?.module_id === m.module_id)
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

  const ref = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('scoringResults')
    .add({
      delegate_name: delegateResponse.delegate_name,
      organisation: delegateResponse.organisation,
      delegate_response_id: delegateResponseId,
      total_score: totalScore,
      scored_at: FieldValue.serverTimestamp(),
      question_scores: scores,
      module_summaries: moduleSummaries,
    })

  return {
    id: ref.id,
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    total_score: totalScore,
    scored_at: scoredAtStub,
    question_scores: scores,
    module_summaries: moduleSummaries,
  }
}

// ── Legacy: kept for any direct call sites outside the upload page ─────────
export async function scoreDelegate(
  delegateResponseId: string,
  cohortId: string,
): Promise<ScoringResult & { id: string }> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  const cohort = cohortSnap.data() as Cohort

  const responseSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('delegateResponses').doc(delegateResponseId)
    .get()
  if (!responseSnap.exists) throw new Error('Delegate response not found')
  const delegateResponse = responseSnap.data() as DelegateResponse

  const existingSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('scoringResults')
    .where('delegate_response_id', '==', delegateResponseId)
    .limit(1).get()
  if (!existingSnap.empty) {
    const doc = existingSnap.docs[0]
    return { id: doc.id, ...(JSON.parse(JSON.stringify(doc.data())) as ScoringResult) }
  }

  const toneReference = await resolveToneReference(uid)
  const responseMap = new Map(delegateResponse.responses.map((r) => [r.question_id, r.response_text]))
  const questionScores: QuestionScore[] = []

  for (const question of cohort.question_bank) {
    const prompt = buildScoringPrompt(
      toneReference,
      delegateResponse.delegate_name,
      question.question_text,
      responseMap.get(question.question_id) ?? null,
      question.max_marks,
      question.rubric,
    )
    const attempt = async () => {
      const r = await generateWithRetry({ prompt, config: { temperature: 0.2 } })
      return parseScoreJson(r.text)
    }
    let score = 0
    let feedback = 'Scoring failed — please review manually.'
    try {
      const result = await attempt()
      score = validateScore(result.score, question.max_marks)
      feedback = result.feedback
    } catch {
      await new Promise((res) => setTimeout(res, 4000))
      try {
        const result = await attempt()
        score = validateScore(result.score, question.max_marks)
        feedback = result.feedback
      } catch { /* fall through to defaults */ }
    }
    questionScores.push({ question_id: question.question_id, score, max_marks: question.max_marks, feedback, edited_by_consultant: false, edited_at: null })
  }

  const totalScore = questionScores.reduce((sum, q) => sum + q.score, 0)
  const moduleSummaries: ModuleSummary[] = cohort.modules.map((m) => ({
    module_id: m.module_id,
    module_name: m.module_name,
    module_score: questionScores.filter((q) => cohort.question_bank.find((qb) => qb.question_id === q.question_id)?.module_id === m.module_id).reduce((s, q) => s + q.score, 0),
    module_max_marks: m.max_marks,
    summary_feedback: '',
    generated_at: null,
  }))
  const now = new Date()
  const ref = await adminDb.collection('cohorts').doc(cohortId).collection('scoringResults').add({
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    total_score: totalScore,
    scored_at: FieldValue.serverTimestamp(),
    question_scores: questionScores,
    module_summaries: moduleSummaries,
  })
  return {
    id: ref.id,
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    total_score: totalScore,
    scored_at: { seconds: Math.floor(now.getTime() / 1000), nanoseconds: 0 },
    question_scores: questionScores,
    module_summaries: moduleSummaries,
  }
}
