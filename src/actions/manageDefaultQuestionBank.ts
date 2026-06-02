'use server'

import { adminDb } from '@/lib/firebase-admin'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import type { Module, QuestionBankEntry } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

const DEFAULT_DOC = adminDb.collection('system').doc('defaultQuestionBank')

export async function getDefaultQuestionBank(): Promise<{
  modules: Module[]
  question_bank: QuestionBankEntry[]
} | null> {
  const snap = await DEFAULT_DOC.get()
  if (!snap.exists) return null
  const data = JSON.parse(JSON.stringify(snap.data())) as {
    modules: Module[]
    question_bank: QuestionBankEntry[]
  }
  return data
}

export async function setDefaultQuestionBank(
  modules: Module[],
  questionBank: QuestionBankEntry[],
): Promise<void> {
  await getUid()
  await DEFAULT_DOC.set({
    modules,
    question_bank: questionBank,
    updated_at: FieldValue.serverTimestamp(),
  })
}
