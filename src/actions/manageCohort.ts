'use server'

import { adminDb } from '@/lib/firebase-admin'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import type { Cohort, Module, QuestionBankEntry, ScoringResult, FeedbackGuide, FeedbackResult, CohortModuleGuide } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

export async function getCohorts(): Promise<Array<Cohort & { id: string }>> {
  const uid = await getUid()
  const snap = await adminDb
    .collection('cohorts')
    .where('owner_uid', '==', uid)
    .orderBy('last_updated', 'desc')
    .get()
  return snap.docs.map((doc) => {
    const data = JSON.parse(JSON.stringify(doc.data())) as Cohort
    return { id: doc.id, ...data }
  })
}

export async function createCohort(cohortName: string, mode: 'classic' | 'cognitive' = 'classic'): Promise<string> {
  const uid = await getUid()
  const ref = await adminDb.collection('cohorts').add({
    owner_uid: uid,
    cohort_name: cohortName,
    mode,
    status: 'setup',
    created_at: FieldValue.serverTimestamp(),
    last_updated: FieldValue.serverTimestamp(),
    total_delegates: 0,
    question_bank: [],
    modules: [],
    feedback_guide: null,
    cognitive_module_guides: [],
  })
  return ref.id
}

export async function saveCognitiveModuleGuides(
  cohortId: string,
  guides: CohortModuleGuide[],
): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  await ref.update({
    cognitive_module_guides: guides,
    status: 'tone',
    last_updated: FieldValue.serverTimestamp(),
  })
}

export async function renameCohort(cohortId: string, newName: string): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  await ref.update({
    cohort_name: newName,
    last_updated: FieldValue.serverTimestamp(),
  })
}

export async function getCohort(cohortId: string): Promise<Cohort & { id: string }> {
  const uid = await getUid()
  const snap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  const data = JSON.parse(JSON.stringify(snap.data())) as Cohort
  return { id: snap.id, ...data }
}

export async function saveQuestionBank(
  cohortId: string,
  modules: Module[],
  questionBank: QuestionBankEntry[],
): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  await ref.update({
    modules,
    question_bank: questionBank,
    status: 'tone',
    last_updated: FieldValue.serverTimestamp(),
  })
}

export async function saveFeedbackGuide(
  cohortId: string,
  feedbackGuide: FeedbackGuide,
): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  await ref.update({
    feedback_guide: feedbackGuide,
    status: 'tone',
    last_updated: FieldValue.serverTimestamp(),
  })
}

export async function activateCohort(cohortId: string): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')
  await ref.update({ status: 'active', last_updated: FieldValue.serverTimestamp() })
}

export async function getScoringResults(
  cohortId: string,
): Promise<Array<ScoringResult & { id: string }>> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const snap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('scoringResults')
    .get()

  const results = snap.docs.map((doc) => {
    // JSON round-trip converts Firestore Timestamp class instances to plain
    // { seconds, nanoseconds } objects that Next.js can serialize across the
    // server action boundary.
    const data = JSON.parse(JSON.stringify(doc.data())) as ScoringResult
    return { id: doc.id, ...data }
  })

  // Sort alphabetically by delegate_name client-side (avoids composite index requirement)
  results.sort((a, b) => a.delegate_name.localeCompare(b.delegate_name))

  return results
}

export async function deleteCohort(cohortId: string): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('cohorts').doc(cohortId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  // Delete sub-collections before the parent document
  for (const sub of ['delegateResponses', 'scoringResults']) {
    const subSnap = await ref.collection(sub).get()
    if (subSnap.docs.length > 0) {
      const batch = adminDb.batch()
      subSnap.docs.forEach((d) => batch.delete(d.ref))
      await batch.commit()
    }
  }

  await ref.delete()
}

export async function renameDelegate(
  cohortId: string,
  scoringResultId: string,
  newName: string,
): Promise<void> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const resultRef = adminDb
    .collection('cohorts').doc(cohortId)
    .collection('scoringResults').doc(scoringResultId)

  const resultSnap = await resultRef.get()
  if (!resultSnap.exists) throw new Error('Scoring result not found')

  const delegateResponseId = resultSnap.data()?.delegate_response_id as string | undefined

  await resultRef.update({ delegate_name: newName })

  if (delegateResponseId) {
    await adminDb
      .collection('cohorts').doc(cohortId)
      .collection('delegateResponses').doc(delegateResponseId)
      .update({ delegate_name: newName })
  }
}

export async function deleteDelegate(
  cohortId: string,
  scoringResultId: string,
): Promise<void> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const resultRef = adminDb
    .collection('cohorts').doc(cohortId)
    .collection('scoringResults').doc(scoringResultId)

  const resultSnap = await resultRef.get()
  if (!resultSnap.exists) throw new Error('Scoring result not found')

  const delegateResponseId = resultSnap.data()?.delegate_response_id as string | undefined

  await resultRef.delete()

  if (delegateResponseId) {
    await adminDb
      .collection('cohorts').doc(cohortId)
      .collection('delegateResponses').doc(delegateResponseId)
      .delete()
  }

  await adminDb.collection('cohorts').doc(cohortId).update({
    total_delegates: FieldValue.increment(-1),
    last_updated: FieldValue.serverTimestamp(),
  })
}

// ── Cognitive Challenge: feedbackResults ───────────────────────────────────

export async function getFeedbackResults(
  cohortId: string,
): Promise<Array<FeedbackResult & { id: string }>> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const snap = await adminDb
    .collection('cohorts')
    .doc(cohortId)
    .collection('feedbackResults')
    .get()

  const results = snap.docs.map((doc) => {
    const data = JSON.parse(JSON.stringify(doc.data())) as FeedbackResult
    return { id: doc.id, ...data }
  })

  results.sort((a, b) => a.delegate_name.localeCompare(b.delegate_name))
  return results
}

export async function updateDelegateFeedback(
  cohortId: string,
  feedbackResultId: string,
  feedback: string,
): Promise<void> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const resultRef = adminDb
    .collection('cohorts').doc(cohortId)
    .collection('feedbackResults').doc(feedbackResultId)

  const snap = await resultRef.get()
  if (!snap.exists) throw new Error('Feedback result not found')

  await resultRef.update({
    feedback,
    edited_by_consultant: true,
    edited_at: FieldValue.serverTimestamp(),
  })
}

export async function renameCognitiveDelegate(
  cohortId: string,
  feedbackResultId: string,
  newName: string,
): Promise<void> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const resultRef = adminDb
    .collection('cohorts').doc(cohortId)
    .collection('feedbackResults').doc(feedbackResultId)

  const snap = await resultRef.get()
  if (!snap.exists) throw new Error('Feedback result not found')

  const delegateResponseId = snap.data()?.delegate_response_id as string | undefined
  await resultRef.update({ delegate_name: newName })

  if (delegateResponseId) {
    await adminDb
      .collection('cohorts').doc(cohortId)
      .collection('delegateResponses').doc(delegateResponseId)
      .update({ delegate_name: newName })
  }
}

export async function deleteCognitiveDelegate(
  cohortId: string,
  feedbackResultId: string,
): Promise<void> {
  const uid = await getUid()
  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) throw new Error('Cohort not found')

  const resultRef = adminDb
    .collection('cohorts').doc(cohortId)
    .collection('feedbackResults').doc(feedbackResultId)

  const snap = await resultRef.get()
  if (!snap.exists) throw new Error('Feedback result not found')

  const delegateResponseId = snap.data()?.delegate_response_id as string | undefined
  await resultRef.delete()

  if (delegateResponseId) {
    await adminDb
      .collection('cohorts').doc(cohortId)
      .collection('delegateResponses').doc(delegateResponseId)
      .delete()
  }

  await adminDb.collection('cohorts').doc(cohortId).update({
    total_delegates: FieldValue.increment(-1),
    last_updated: FieldValue.serverTimestamp(),
  })
}
