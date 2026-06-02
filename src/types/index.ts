// ── Shared Firestore timestamp shape ─────────────────────────────────────
// Compatible with firebase-admin Timestamp on the server and plain objects
// after Server Action serialisation on the client.
export interface FirestoreTimestamp {
  seconds: number
  nanoseconds: number
}

// ── Cohort ────────────────────────────────────────────────────────────────

export type CohortMode = 'classic' | 'cognitive'
export type CohortStatus = 'setup' | 'tone' | 'ready' | 'active'

export interface Cohort {
  owner_uid: string
  cohort_name: string
  mode: CohortMode
  created_at: FirestoreTimestamp
  last_updated: FirestoreTimestamp
  status: CohortStatus
  question_bank: QuestionBankEntry[]
  modules: Module[]
  feedback_guide: FeedbackGuide | null
  cognitive_module_guides: CohortModuleGuide[]
  total_delegates: number
}

// ── Module & Question Bank ────────────────────────────────────────────────

export interface Module {
  module_id: string
  module_name: string
  question_ids: string[]
  max_marks: number
}

export interface Rubric {
  valid_answer_themes: string[]
  scoring_criteria: string
  notes: string
}

export interface QuestionBankEntry {
  question_id: string
  module_id: string
  module_name: string
  question_text: string
  max_marks: number
  rubric: Rubric
}

// ── Delegate Responses ────────────────────────────────────────────────────

export interface ParsedResponse {
  question_id: string
  response_text: string | null
}

export interface DelegateResponse {
  delegate_name: string
  organisation: string
  source_filename: string
  parsed_at: FirestoreTimestamp
  is_locked: true
  parse_method: 'llm'
  responses: ParsedResponse[]
}

// ── Scoring Results ───────────────────────────────────────────────────────

export interface QuestionScore {
  question_id: string
  score: number
  max_marks: number
  feedback: string
  edited_by_consultant: boolean
  edited_at: FirestoreTimestamp | null
}

export interface ModuleSummary {
  module_id: string
  module_name: string
  module_score: number
  module_max_marks: number
  summary_feedback: string
  generated_at: FirestoreTimestamp | null
}

export interface ScoringResult {
  delegate_name: string
  organisation: string
  delegate_response_id: string
  total_score: number
  scored_at: FirestoreTimestamp
  question_scores: QuestionScore[]
  module_summaries: ModuleSummary[]
}

// ── Cognitive Module Guides ───────────────────────────────────────────────

export interface DefaultCognitiveModule {
  id: string
  module_name: string
  feedback_guide: FeedbackGuide
  created_at: FirestoreTimestamp
  updated_at: FirestoreTimestamp
}

// A guide attached to a cohort — either from admin default or custom-uploaded
export interface CohortModuleGuide {
  default_module_id: string | null  // null if fully custom
  module_name: string
  feedback_guide: FeedbackGuide
}

// ── Feedback Guide (Cognitive Challenge mode) ─────────────────────────────

export interface FeedbackGuideQuestion {
  question_id: string
  question_text: string
}

export interface FeedbackGuideExample {
  delegate_label: string
  responses: { question_id: string; response_text: string }[]
  feedback: string
}

export interface FeedbackGuide {
  questions: FeedbackGuideQuestion[]
  examples: FeedbackGuideExample[]
}

// ── Feedback Results (Cognitive Challenge mode) ───────────────────────────

export interface FeedbackResult {
  delegate_name: string
  organisation: string
  delegate_response_id: string
  generated_at: FirestoreTimestamp
  feedback: string
  edited_by_consultant: boolean
  edited_at: FirestoreTimestamp | null
}

// ── Tone References ───────────────────────────────────────────────────────

export interface ToneReference {
  owner_uid: string
  filename: string
  uploaded_at: FirestoreTimestamp
  is_house_style: boolean
  content_text: string
}
