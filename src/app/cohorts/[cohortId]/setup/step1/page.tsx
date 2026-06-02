'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import StepIndicator from '@/components/StepIndicator'
import FileUploadZone from '@/components/FileUploadZone'
import type { FileEntry } from '@/components/FileUploadZone'
import { parseQuestionBank } from '@/actions/parseQuestionBank'
import { parseFeedbackGuide } from '@/actions/parseFeedbackGuide'
import { getCohort, saveQuestionBank, saveFeedbackGuide } from '@/actions/manageCohort'
import { getDefaultQuestionBank } from '@/actions/manageDefaultQuestionBank'
import type { Module, QuestionBankEntry, FeedbackGuide, CohortMode } from '@/types'

const CLASSIC_STEPS = ['Question bank', 'Tone files', 'Confirm']
const COGNITIVE_STEPS = ['Feedback guide', 'Tone files', 'Confirm']

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Question bank preview ──────────────────────────────────────────────────

function QuestionBankPreview({
  modules,
  questionBank,
}: {
  modules: Module[]
  questionBank: QuestionBankEntry[]
}) {
  return (
    <div className="mt-6 border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden">
      {modules.map((module) => {
        const questions = questionBank.filter((q) => q.module_id === module.module_id)
        return (
          <div key={module.module_id}>
            <div className="bg-brand-dark px-4 py-3 flex items-center justify-between">
              <span className="font-display text-base font-bold text-white">
                {module.module_name}
              </span>
              <span className="font-mono text-xs text-brand-muted">{module.max_marks} marks</span>
            </div>
            {questions.map((q, qi) => (
              <div
                key={q.question_id}
                className={[
                  'flex items-start gap-4 px-4 py-3 bg-surface-white',
                  qi > 0 ? 'border-t border-[rgba(20,22,54,0.06)]' : '',
                ].join(' ')}
              >
                <span className="font-mono text-xs font-bold uppercase bg-brand-dark text-accent-lime px-2 py-1 rounded-xs shrink-0">
                  {q.question_id}
                </span>
                <p className="font-body text-sm text-brand-dark flex-1 leading-normal">
                  {q.question_text}
                </p>
                <span className="font-mono text-sm font-bold text-brand-mid shrink-0">
                  {q.max_marks}m
                </span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

// ── Feedback guide preview ─────────────────────────────────────────────────

function FeedbackGuidePreview({ guide }: { guide: FeedbackGuide }) {
  return (
    <div className="mt-6 flex flex-col gap-4">
      {/* Questions list */}
      <div className="border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden">
        <div className="bg-brand-dark px-4 py-3">
          <span className="font-display text-sm font-bold text-white">Assessment questions</span>
        </div>
        {guide.questions.map((q, qi) => (
          <div key={q.question_id} className={['flex items-start gap-3 px-4 py-3 bg-surface-white', qi > 0 ? 'border-t border-[rgba(20,22,54,0.06)]' : ''].join(' ')}>
            <span className="font-mono text-xs font-bold bg-brand-dark text-accent-lime px-2 py-0.5 rounded-xs shrink-0 mt-0.5">{q.question_id}</span>
            <p className="font-body text-sm text-brand-dark leading-normal">{q.question_text}</p>
          </div>
        ))}
      </div>

      {/* Example delegates */}
      <p className="font-body text-xs uppercase tracking-wider text-brand-muted">
        {guide.examples.length} example delegate{guide.examples.length !== 1 ? 's' : ''} loaded as benchmarks
      </p>
      {guide.examples.map((ex, i) => (
        <div key={i} className="border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden">
          <div className="bg-surface-lavender px-4 py-2.5 flex items-center gap-2 border-b border-[rgba(20,22,54,0.08)]">
            <span className="font-body text-xs font-semibold text-brand-dark">{ex.delegate_label}</span>
          </div>
          <div className="divide-y divide-[rgba(20,22,54,0.06)]">
            {ex.responses.map((r) => (
              <div key={r.question_id} className="px-4 py-3 flex items-start gap-3">
                <span className="font-mono text-xs font-bold text-brand-muted shrink-0 mt-0.5">{r.question_id}</span>
                <p className="font-body text-xs text-brand-mid leading-relaxed line-clamp-2">{r.response_text || '—'}</p>
              </div>
            ))}
            <div className="px-4 py-3 bg-surface-lavender/30">
              <p className="font-body text-xs font-medium uppercase tracking-wider text-brand-muted mb-1">Consultant feedback</p>
              <p className="font-body text-sm text-brand-dark leading-relaxed line-clamp-3">{ex.feedback}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function Step1Page() {
  const params = useParams()
  const cohortId = params.cohortId as string
  const router = useRouter()

  const [mode, setMode] = useState<CohortMode | null>(null)

  const [zoneStatus, setZoneStatus] = useState<'idle' | 'selected' | 'uploading' | 'success' | 'error'>('idle')
  const [fileEntries, setFileEntries] = useState<FileEntry[]>([])

  // Classic state
  const [extractedModules, setExtractedModules] = useState<Module[] | null>(null)
  const [extractedBank, setExtractedBank] = useState<QuestionBankEntry[] | null>(null)
  // true when the currently-loaded scheme came from the system default (not uploaded by consultant)
  const [usingDefault, setUsingDefault] = useState(false)
  // true when consultant has clicked "Use a different scheme instead"
  const [showCustomUpload, setShowCustomUpload] = useState(false)

  // Cognitive state
  const [extractedGuide, setExtractedGuide] = useState<FeedbackGuide | null>(null)

  const [confirmed, setConfirmed] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const cohort = await getCohort(cohortId)
      setMode(cohort.mode ?? 'classic')

      if (cohort.mode === 'cognitive') {
        if ((cohort.feedback_guide?.questions?.length ?? 0) > 0) {
          setExtractedGuide(cohort.feedback_guide)
          setConfirmed(true)
        }
        return
      }

      // Classic — if cohort already has a saved scheme, use that
      if (cohort.question_bank.length > 0) {
        setExtractedModules(cohort.modules)
        setExtractedBank(cohort.question_bank)
        setConfirmed(true)
        return
      }

      // Otherwise load the system default
      const def = await getDefaultQuestionBank()
      if (def) {
        setExtractedModules(def.modules)
        setExtractedBank(def.question_bank)
        setUsingDefault(true)
        setConfirmed(true)
      }
    }
    load().catch(() => {})
  }, [cohortId])

  const handleFilesSelected = useCallback(async (files: File[]) => {
    const file = files[0]
    if (!file) return

    setExtractedModules(null)
    setExtractedBank(null)
    setExtractedGuide(null)
    setConfirmed(false)
    setConfirmError(null)
    setFileEntries([{ file, status: 'uploading' }])
    setZoneStatus('uploading')

    try {
      const base64 = await fileToBase64(file)
      if (mode === 'cognitive') {
        const guide = await parseFeedbackGuide(base64, file.type, file.name)
        setExtractedGuide(guide)
      } else {
        const result = await parseQuestionBank(base64, file.type, file.name)
        setExtractedModules(result.modules)
        setExtractedBank(result.question_bank)
      }
      setFileEntries([{ file, status: 'success' }])
      setZoneStatus('success')
    } catch {
      setFileEntries([{
        file,
        status: 'failed',
        errorMessage: 'Could not extract content from this file — please check the format and try again.',
      }])
      setZoneStatus('error')
    }
  }, [mode])

  async function handleConfirm() {
    setConfirmLoading(true)
    setConfirmError(null)
    try {
      if (mode === 'cognitive' && extractedGuide) {
        await saveFeedbackGuide(cohortId, extractedGuide)
      } else if (extractedModules && extractedBank) {
        await saveQuestionBank(cohortId, extractedModules, extractedBank)
      }
      setConfirmed(true)
      setUsingDefault(false)
      setShowCustomUpload(false)
    } catch {
      setConfirmError('Could not save — please try again.')
    } finally {
      setConfirmLoading(false)
    }
  }

  if (mode === null) return null

  const steps = mode === 'cognitive' ? COGNITIVE_STEPS : CLASSIC_STEPS
  const isCognitive = mode === 'cognitive'
  const hasExtracted = isCognitive ? !!extractedGuide : (!!extractedModules && !!extractedBank)

  return (
    <div className="min-h-screen bg-surface-white flex flex-col">
      <header className="h-[52px] bg-brand-dark flex items-center justify-between px-4 shrink-0">
        <p className="font-display text-lg font-bold text-white">AutoGrade AI</p>
        <button
          onClick={() => router.push('/dashboard')}
          className="font-body text-sm font-medium text-brand-subtle hover:text-white transition-colors"
        >
          ← Exit
        </button>
      </header>

      <div className="flex-1 flex flex-col items-center px-4 py-10">
        <div className="w-full max-w-[680px]">
          <StepIndicator steps={steps} currentStep={0} />

          <h1 className="font-display text-3xl font-bold text-brand-dark mb-2">
            {isCognitive ? 'Upload feedback guide' : 'Marking scheme'}
          </h1>
          <p className="font-body text-base text-brand-mid mb-8">
            {isCognitive
              ? 'Upload your feedback guide document. The AI will extract each question, its example submission, and the example feedback.'
              : 'The default marking scheme has been loaded automatically. You can use it as-is or upload a different one for this cohort.'}
          </p>

          {/* ── Classic: confirmed (default or saved) ── */}
          {!isCognitive && confirmed && !showCustomUpload && (
            <>
              {/* Default banner */}
              {usingDefault && (
                <div className="flex items-center justify-between mb-4 px-4 py-3 rounded-sm bg-surface-lavender border border-[rgba(20,22,54,0.10)]">
                  <div className="flex items-center gap-2">
                    <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                    <span className="font-body text-sm font-medium text-brand-dark">
                      Using default marking scheme
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCustomUpload(true)
                      setConfirmed(false)
                      setExtractedModules(null)
                      setExtractedBank(null)
                      setZoneStatus('idle')
                      setFileEntries([])
                    }}
                    className="font-body text-xs font-semibold text-brand-mid hover:text-brand-dark underline transition-colors shrink-0 ml-4"
                  >
                    Use a different scheme instead
                  </button>
                </div>
              )}

              <QuestionBankPreview modules={extractedModules!} questionBank={extractedBank!} />

              {/* Saved (non-default) confirmation row */}
              {!usingDefault && (
                <div className="mt-4 flex items-center gap-2">
                  <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                  <span className="font-body text-sm text-success-text font-medium">
                    Marking scheme confirmed — {extractedBank?.length ?? 0} questions across {extractedModules?.length ?? 0} modules
                  </span>
                </div>
              )}
            </>
          )}

          {/* ── Classic: custom upload flow ── */}
          {!isCognitive && (!confirmed || showCustomUpload) && (
            <>
              <FileUploadZone
                accept={['.pdf', '.docx', '.txt']}
                multiple={false}
                status={zoneStatus}
                selectedFiles={fileEntries}
                onFilesSelected={handleFilesSelected}
                onReset={() => {
                  setZoneStatus('idle')
                  setFileEntries([])
                  setExtractedModules(null)
                  setExtractedBank(null)
                }}
              />

              {extractedModules && extractedBank && (
                <>
                  <QuestionBankPreview modules={extractedModules} questionBank={extractedBank} />

                  {confirmError && (
                    <p className="mt-3 font-body text-sm text-error-text">{confirmError}</p>
                  )}

                  <div className="mt-4 flex items-center gap-3">
                    <button
                      onClick={handleConfirm}
                      disabled={confirmLoading}
                      className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {confirmLoading ? (
                        <>
                          <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                          Saving…
                        </>
                      ) : (
                        'Use this scheme'
                      )}
                    </button>

                    {showCustomUpload && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomUpload(false)
                          setConfirmed(true)
                          setUsingDefault(true)
                          // Reload default into state
                          getDefaultQuestionBank().then((def) => {
                            if (def) {
                              setExtractedModules(def.modules)
                              setExtractedBank(def.question_bank)
                            }
                          }).catch(() => {})
                          setZoneStatus('idle')
                          setFileEntries([])
                        }}
                        className="font-body text-sm text-brand-muted hover:text-brand-dark transition-colors"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {/* ── Cognitive: confirmed ── */}
          {isCognitive && confirmed && (
            <>
              <FeedbackGuidePreview guide={extractedGuide!} />
              <div className="mt-4 flex items-center gap-2">
                <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                <span className="font-body text-sm text-success-text font-medium">
                  Feedback guide confirmed — {extractedGuide?.questions.length ?? 0} question{(extractedGuide?.questions.length ?? 0) !== 1 ? 's' : ''}, {extractedGuide?.examples.length ?? 0} example delegate{(extractedGuide?.examples.length ?? 0) !== 1 ? 's' : ''}
                </span>
              </div>
            </>
          )}

          {/* ── Cognitive: upload ── */}
          {isCognitive && !confirmed && (
            <>
              <FileUploadZone
                accept={['.pdf', '.docx', '.txt']}
                multiple={false}
                status={zoneStatus}
                selectedFiles={fileEntries}
                onFilesSelected={handleFilesSelected}
                onReset={() => {
                  setZoneStatus('idle')
                  setFileEntries([])
                  setExtractedGuide(null)
                }}
              />

              {(extractedGuide?.questions.length ?? 0) > 0 && (
                <>
                  <FeedbackGuidePreview guide={extractedGuide!} />

                  {confirmError && (
                    <p className="mt-3 font-body text-sm text-error-text">{confirmError}</p>
                  )}

                  <button
                    onClick={handleConfirm}
                    disabled={confirmLoading}
                    className="mt-4 flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {confirmLoading ? (
                      <>
                        <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                        Saving…
                      </>
                    ) : (
                      'Confirm feedback guide'
                    )}
                  </button>
                </>
              )}
            </>
          )}

          <div className="flex justify-between mt-8">
            <button
              onClick={() => router.push(`/cohorts/${cohortId}`)}
              className="font-body text-sm font-semibold text-brand-mid hover:text-brand-dark transition-colors px-2 py-1"
            >
              ← Back
            </button>
            <button
              onClick={async () => {
                // If using the default scheme, persist it to this cohort before advancing
                if (usingDefault && extractedModules && extractedBank) {
                  try {
                    await saveQuestionBank(cohortId, extractedModules, extractedBank)
                  } catch {
                    // Non-blocking — cohort will still load from the default on reload
                  }
                }
                router.push(`/cohorts/${cohortId}/setup/step2`)
              }}
              disabled={!confirmed}
              className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:bg-surface-subtle disabled:text-brand-muted disabled:border disabled:border-[rgba(20,22,54,0.10)] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
            >
              Continue →
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
