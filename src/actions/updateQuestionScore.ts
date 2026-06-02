'use server'

import { adminDb } from '@/lib/firebase-admin'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import type { QuestionScore } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

export async function updateQuestionScore(
  cohortId: string,
  scoringResultId: string,
  questionId: string,
  score: number,
  feedback: string,
): Promise<void> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }

  const resultRef = adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .doc(scoringResultId)

  const resultSnap = await resultRef.get()
  if (!resultSnap.exists) throw new Error('Scoring result not found')

  const data = resultSnap.data()!
  const questionScores: QuestionScore[] = data.question_scores ?? []

  const updatedScores = questionScores.map((q) =>
    q.question_id === questionId
      ? {
          ...q,
          score,
          feedback,
          edited_by_consultant: true,
          edited_at: FieldValue.serverTimestamp(),
        }
      : q,
  )

  const newTotal = updatedScores.reduce((sum, q) => sum + q.score, 0)

  await resultRef.update({
    question_scores: updatedScores,
    total_score: newTotal,
    last_edited: FieldValue.serverTimestamp(),
  })
}
