'use server'

import { adminDb } from '@/lib/firebase-admin'
import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import mammoth from 'mammoth'
import type { ToneReference } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}


export async function getToneFiles(): Promise<Array<ToneReference & { id: string }>> {
  const uid = await getUid()
  const snap = await adminDb
    .collection('toneReferences')
    .where('owner_uid', '==', uid)
    .where('is_house_style', '==', false)
    .orderBy('uploaded_at', 'desc')
    .get()
  return snap.docs.map((doc) => {
    const data = JSON.parse(JSON.stringify(doc.data())) as ToneReference
    return { id: doc.id, ...data }
  })
}

export async function uploadToneFile(
  base64: string,
  filename: string,
  mimeType: string,
): Promise<void> {
  const uid = await getUid()

  let contentText = ''

  if (
    mimeType ===
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const buffer = Buffer.from(base64, 'base64')
    const extracted = await mammoth.extractRawText({ buffer })
    contentText = extracted.value
  } else if (mimeType === 'application/pdf') {
    const result = await generateWithRetry({
      prompt: [
        { media: { url: `data:application/pdf;base64,${base64}` } },
        {
          text: 'Extract all text from this document. Return only the plain text content. No formatting, no JSON, no explanation.',
        },
      ],
      config: { temperature: 0 },
    })
    contentText = result.text
  }

  await adminDb.collection('toneReferences').add({
    owner_uid: uid,
    filename,
    uploaded_at: FieldValue.serverTimestamp(),
    is_house_style: false,
    content_text: contentText,
  })
}

export async function deleteToneFile(docId: string): Promise<void> {
  const uid = await getUid()
  const ref = adminDb.collection('toneReferences').doc(docId)
  const snap = await ref.get()
  if (!snap.exists || snap.data()?.owner_uid !== uid) throw new Error('Not found')
  await ref.delete()
}
