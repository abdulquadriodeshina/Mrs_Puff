'use server'

import { adminDb } from '@/lib/firebase-admin'

const HARDCODED_FALLBACK =
  'Write in a professional, encouraging tone. Be specific and reference the ' +
  "delegate's work directly. Address the delegate as \"you\". Use clear, " +
  'constructive language that motivates improvement while acknowledging strengths.'

export async function resolveToneReference(ownerUid: string): Promise<string> {
  // Try personal tone files first
  const personalSnap = await adminDb
    .collection('toneReferences')
    .where('owner_uid', '==', ownerUid)
    .where('is_house_style', '==', false)
    .get()

  if (!personalSnap.empty) {
    const texts = personalSnap.docs
      .map((d) => d.data().content_text as string)
      .filter(Boolean)
    if (texts.length > 0) return texts.join('\n\n---\n\n')
  }

  // Fall back to Cowry house style
  const houseSnap = await adminDb
    .collection('toneReferences')
    .where('owner_uid', '==', 'system')
    .where('is_house_style', '==', true)
    .limit(1)
    .get()

  if (!houseSnap.empty) {
    const text = houseSnap.docs[0].data().content_text as string
    if (text) return text
  }

  // Never return empty
  return HARDCODED_FALLBACK
}
