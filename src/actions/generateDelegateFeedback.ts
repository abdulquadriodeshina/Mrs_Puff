'use server'

import { adminDb } from '@/lib/firebase-admin'
import { generateWithRetry } from '@/lib/geminiWithRetry'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { cookies } from 'next/headers'
import { resolveToneReference } from './toneReferenceResolver'
import type { Cohort, DelegateResponse, FeedbackResult, FeedbackGuide, CohortModuleGuide } from '@/types'

async function getUid(): Promise<string> {
  const token = (await cookies()).get('session')?.value
  if (!token) throw new Error('Not authenticated')
  const decoded = await getAuth().verifyIdToken(token)
  return decoded.uid
}

function cleanFeedback(text: string): string {
  return text
    // Em dash and en dash → comma+space or just strip depending on context
    .replace(/\s*—\s*/g, ', ')
    .replace(/\s*–\s*/g, ', ')
    // Clean up any double commas or comma+period that might result
    .replace(/,\s*,/g, ',')
    .replace(/,\s*\./g, '.')
    .trim()
}

function firstNameOnly(fullName: string): string {
  return fullName.trim().split(/\s+/)[0]
}

function measureDepth(responses: { question_id: string; response_text: string | null }[]): {
  totalWords: number
  depth: 'brief' | 'moderate' | 'detailed'
} {
  const totalWords = responses.reduce((sum, r) => {
    if (!r.response_text) return sum
    return sum + r.response_text.trim().split(/\s+/).filter(Boolean).length
  }, 0)
  const depth = totalWords < 80 ? 'brief' : totalWords < 250 ? 'moderate' : 'detailed'
  return { totalWords, depth }
}

function mergeGuides(guides: FeedbackGuide[]): FeedbackGuide {
  return {
    questions: guides.flatMap((g) => g.questions),
    examples: guides.flatMap((g) => g.examples),
  }
}

function buildFeedbackPrompt(
  toneReference: string,
  guides: FeedbackGuide[],
  delegateName: string,
  responses: { question_id: string; response_text: string | null }[],
): string {
  const guide = mergeGuides(guides)
  const firstName = firstNameOnly(delegateName)
  const { totalWords, depth } = measureDepth(responses)

  // Format the questions list with context about what good looks like
  const questionsList = guide.questions
    .map((q) => `${q.question_id}: ${q.question_text}`)
    .join('\n')

  // Format the example delegates as benchmarks — each shows what quality looks like
  const examplesBlock = guide.examples.map((ex, i) => {
    const responseLines = ex.responses
      .map((r) => `  ${r.question_id}: ${r.response_text || '[No response]'}`)
      .join('\n')
    return `--- Example ${i + 1} (${ex.delegate_label}) ---\nResponses:\n${responseLines}\n\nConsultant feedback written for this delegate:\n${ex.feedback}`
  }).join('\n\n')

  // Format this delegate's responses
  const delegateResponseLines = guide.questions.map((q) => {
    const r = responses.find((r) => r.question_id === q.question_id)
    return `${q.question_id}: ${r?.response_text || '[No response provided]'}`
  }).join('\n\n')

  // Length instruction calibrated to how much the delegate actually wrote
  const lengthInstruction =
    depth === 'brief'
      ? `This delegate wrote very little (roughly ${totalWords} words total). Keep your feedback concise: 2–3 sentences. Don't pad it out. A short response deserves short, direct feedback.`
      : depth === 'moderate'
      ? `This delegate wrote a reasonable amount (roughly ${totalWords} words total). Write 3–4 sentences. Match your length to theirs.`
      : `This delegate wrote at length and showed real thinking (roughly ${totalWords} words total). Write 4–6 sentences. Engage properly with what they said — there is enough substance to warrant a fuller response.`

  return `You are a behavioural science facilitator writing developmental feedback for Cowry Consulting.

TONE AND STYLE GUIDE — this is the voice you must write in. Study it closely and replicate the sentence rhythm, word choices, and register exactly. Do not default to generic consultant language:
${toneReference}

---

ASSESSMENT QUESTIONS AND MARKING GUIDE:
These are the questions delegates answered. Use them to judge what a strong response looks like and what gaps to name:
${questionsList}

---

BENCHMARK EXAMPLES — these show exactly how a consultant at Cowry writes feedback. Study the structure, the balance of praise and development, the tone, and how each one starts and ends. Mirror this closely:

${examplesBlock}

---

Now write feedback for this delegate.

Delegate first name: ${firstName}
Their responses:
${delegateResponseLines}

LENGTH:
${lengthInstruction}

STRUCTURE — follow this exactly, in this order:

1. SALUTATION
   - Open with either "Hi ${firstName}," or "Hello ${firstName}," — randomise which you use, do not always pick the same one
   - This is the ONLY place the delegate's name appears. Do not use "${firstName}" anywhere else in the feedback.

2. APPRECIATION LINE (1 sentence)
   - Thank them for submitting or acknowledge that you have reviewed their responses
   - Vary the phrasing every time — do not use the same sentence across delegates
   - Keep it short and warm but not effusive

3. OVERALL FRAME (1–2 sentences)
   - Give a brief, honest overall impression of their submission before going into specifics
   - This should be positive in framing but grounded — not hollow praise
   - It sets the tone for the detailed feedback that follows

4. DETAILED FEEDBACK
   - First, name 1–2 specific strengths from their responses. Say what was strong and why it matters or what it demonstrates. Be concrete — reference what they actually wrote.
   - Then, name what was missing or underdeveloped and describe what a stronger response would have looked like. Frame this as development, not criticism — like a coach pointing toward better.
   - If there are no real gaps, push them further instead: name what excellent would look like beyond what they already did.
   - If responses were mostly blank or thin, acknowledge what little was there genuinely, then focus on what a fuller response would have included and why it matters.
   - Study the benchmark examples for how to balance this — mirror that structure and tone.

5. SIGN-OFF (1 sentence)
   - End with a short, warm closing line — for example an invitation to ask questions, a brief encouragement, or a forward-looking note
   - Vary the phrasing — do not use the same sign-off across delegates
   - No consultant name. No "Best," or "Regards," — just the closing sentence.

Writing rules — non-negotiable:
- NEVER use em dashes (—) or en dashes (–). Use a comma, full stop, or rewrite the sentence.
- NEVER use: "delve", "showcase", "navigate", "tapestry", "nuanced", "it is worth noting", "it is important to", "furthermore", "moreover", "in conclusion", "overall", "in summary", "at the end of the day", "touch on", "shed light", "underscore", "leverage", "going forward", "commendable", "notable"
- No transitional filler. No academic hedging. Write the way the tone guide writes.
- Every feedback must feel personal and specific to this delegate — not like a template was filled in.

Return ONLY the feedback text. No JSON, no markdown, no preamble.`
}

export async function generateDelegateFeedback(
  delegateResponseId: string,
  cohortId: string,
): Promise<FeedbackResult & { id: string }> {
  const uid = await getUid()

  const cohortSnap = await adminDb.collection('cohorts').doc(cohortId).get()
  if (!cohortSnap.exists || cohortSnap.data()?.owner_uid !== uid) {
    throw new Error('Cohort not found')
  }
  const cohort = cohortSnap.data() as Cohort

  const moduleGuides: FeedbackGuide[] =
    cohort.cognitive_module_guides?.length
      ? cohort.cognitive_module_guides.map((g: CohortModuleGuide) => g.feedback_guide)
      : cohort.feedback_guide
      ? [cohort.feedback_guide]
      : []

  if (moduleGuides.length === 0) throw new Error('No feedback guide set for this cohort')

  const responseSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('delegateResponses').doc(delegateResponseId)
    .get()
  if (!responseSnap.exists) throw new Error('Delegate response not found')
  const delegateResponse = responseSnap.data() as DelegateResponse

  // Return existing result if present
  const existingSnap = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('feedbackResults')
    .where('delegate_response_id', '==', delegateResponseId)
    .limit(1)
    .get()

  if (!existingSnap.empty) {
    const doc = existingSnap.docs[0]
    const data = JSON.parse(JSON.stringify(doc.data())) as FeedbackResult
    return { id: doc.id, ...data }
  }

  const toneReference = await resolveToneReference(uid)

  const prompt = buildFeedbackPrompt(
    toneReference,
    moduleGuides,
    delegateResponse.delegate_name,
    delegateResponse.responses,
  )

  const attempt = async () => {
    const r = await generateWithRetry({ prompt, config: { temperature: 0.3 } })
    return cleanFeedback(r.text.trim())
  }

  let feedback: string
  try {
    feedback = await attempt()
  } catch {
    await new Promise((res) => setTimeout(res, 4000))
    try {
      feedback = await attempt()
    } catch {
      feedback = 'Feedback generation failed — please review manually.'
    }
  }

  const now = new Date()
  const generatedAtStub = { seconds: Math.floor(now.getTime() / 1000), nanoseconds: 0 }

  const ref = await adminDb
    .collection('cohorts').doc(cohortId)
    .collection('feedbackResults')
    .add({
      delegate_name: delegateResponse.delegate_name,
      organisation: delegateResponse.organisation,
      delegate_response_id: delegateResponseId,
      generated_at: FieldValue.serverTimestamp(),
      feedback,
      edited_by_consultant: false,
      edited_at: null,
    })

  return {
    id: ref.id,
    delegate_name: delegateResponse.delegate_name,
    organisation: delegateResponse.organisation,
    delegate_response_id: delegateResponseId,
    generated_at: generatedAtStub,
    feedback,
    edited_by_consultant: false,
    edited_at: null,
  }
}
