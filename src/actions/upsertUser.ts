'use server'

import { adminDb } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'

interface UpsertUserParams {
  uid: string
  display_name: string
  email: string
}

export async function upsertUser({ uid, display_name, email }: UpsertUserParams) {
  const ref = adminDb.collection('users').doc(uid)
  const snap = await ref.get()

  if (snap.exists) {
    await ref.update({
      display_name,
      email,
      last_login: FieldValue.serverTimestamp(),
    })
  } else {
    await ref.set({
      display_name,
      email,
      created_at: FieldValue.serverTimestamp(),
      last_login: FieldValue.serverTimestamp(),
    })
  }
}
