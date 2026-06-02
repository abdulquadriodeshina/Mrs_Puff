'use server'

import { adminDb } from '@/lib/firebase-admin'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import type { DefaultCognitiveModule, FeedbackGuide } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

const COLLECTION = adminDb.collection('defaultCognitiveModules')

export async function getDefaultCognitiveModules(): Promise<DefaultCognitiveModule[]> {
  const snap = await COLLECTION.orderBy('created_at', 'asc').get()
  return snap.docs.map((doc) => {
    const data = JSON.parse(JSON.stringify(doc.data())) as Omit<DefaultCognitiveModule, 'id'>
    return { id: doc.id, ...data }
  })
}

export async function createDefaultCognitiveModule(
  moduleName: string,
  feedbackGuide: FeedbackGuide,
): Promise<DefaultCognitiveModule> {
  await getUid()
  const now = FieldValue.serverTimestamp()
  const ref = await COLLECTION.add({
    module_name: moduleName,
    feedback_guide: feedbackGuide,
    created_at: now,
    updated_at: now,
  })
  const snap = await ref.get()
  const data = JSON.parse(JSON.stringify(snap.data())) as Omit<DefaultCognitiveModule, 'id'>
  return { id: ref.id, ...data }
}

export async function updateDefaultCognitiveModule(
  moduleId: string,
  moduleName: string,
  feedbackGuide: FeedbackGuide,
): Promise<void> {
  await getUid()
  await COLLECTION.doc(moduleId).update({
    module_name: moduleName,
    feedback_guide: feedbackGuide,
    updated_at: FieldValue.serverTimestamp(),
  })
}

export async function deleteDefaultCognitiveModule(moduleId: string): Promise<void> {
  await getUid()
  await COLLECTION.doc(moduleId).delete()
}
