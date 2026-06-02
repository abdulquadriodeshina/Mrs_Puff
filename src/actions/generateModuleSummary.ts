'use server'

import { adminDb } from '@/lib/firebase-admin'
import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import { resolveToneReference } from './toneReferenceResolver'
import type { Cohort, ScoringResult, ModuleSummary } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

function buildSummaryPrompt(
  toneReference: string,
  moduleName: string,
  feedbackTexts: string[],
): string {
  const feedbackList = feedbackTexts.map((f, i) => `${i + 1}. ${f}`).join('\n')

  return `You are a behavioural science consultant writing a module feedback summary to send to a delegate. Write in this tone and style:
${toneReference}

Synthesise the following sub-question feedback into a single 3-6 sentence paragraph for ${moduleName}. Address the delegate directly. Do not repeat phrases verbatim — synthesise into a coherent narrative that gives the delegate a clear picture of their performance in this module.

Sub-question feedback:
${feedbackList}

Return ONLY the paragraph text, no JSON, no markdown.`
}

export async function generateModuleSummary(
  scoringResultId: string,
  cohortId: string,
  moduleId: string,
): Promise<ModuleSummary> {
  const uid = await getUid()

  // Load cohort — verify ownership
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }
  const cohort = cohortSnap.data() as Cohort

  const module = cohort.modules.find((m) => m.module_id === moduleId)
  if (!module) throw new Error('Module not found')

  // Load scoring result
  const resultSnap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .doc(scoringResultId)
    .get()
  if (!resultSnap.exists) throw new Error('Scoring result not found')
  const scoringResult = resultSnap.data() as ScoringResult

  // Get question IDs that belong to this module
  const moduleQuestionIds = new Set(
    cohort.question_bank
      .filter((q) => q.module_id === moduleId)
      .map((q) => q.question_id),
  )

  // Extract question_scores for this module
  const moduleScores = scoringResult.question_scores.filter((q) =>
    moduleQuestionIds.has(q.question_id),
  )

  if (moduleScores.length === 0) {
    throw new Error('No question scores found for this module')
  }

  const feedbackTexts = moduleScores.map((q) => q.feedback).filter(Boolean)
  const moduleScore = moduleScores.reduce((sum, q) => sum + q.score, 0)

  const toneReference = await resolveToneReference(uid)
  const prompt = buildSummaryPrompt(toneReference, module.module_name, feedbackTexts)

  const result = await generateWithRetry({ prompt, config: { temperature: 0.2 } })
  const summaryFeedback = result.text.trim()

  const now = new Date()
  const generatedAt = { seconds: Math.floor(now.getTime() / 1000), nanoseconds: 0 }

  const updatedSummary: ModuleSummary = {
    module_id: moduleId,
    module_name: module.module_name,
    module_score: moduleScore,
    module_max_marks: module.max_marks,
    summary_feedback: summaryFeedback,
    generated_at: generatedAt,
  }

  // Update just this module's entry in the module_summaries array
  const updatedSummaries = scoringResult.module_summaries.map((s) =>
    s.module_id === moduleId ? updatedSummary : s,
  )

  await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .doc(scoringResultId)
    .update({
      module_summaries: updatedSummaries,
      [`module_summaries_updated_at`]: FieldValue.serverTimestamp(),
    })

  return updatedSummary
}
