'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import StepIndicator from '@/components/StepIndicator'
import FileUploadZone from '@/components/FileUploadZone'
import type { FileEntry } from '@/components/FileUploadZone'
import { parseQuestionBank } from '@/actions/parseQuestionBank'
import { parseFeedbackGuide } from '@/actions/parseFeedbackGuide'
import { getCohort, saveQuestionBank, saveCognitiveModuleGuides } from '@/actions/manageCohort'
import { getDefaultQuestionBank } from '@/actions/manageDefaultQuestionBank'
import { getDefaultCognitiveModules } from '@/actions/manageDefaultCognitiveModules'
import type { Module, QuestionBankEntry, FeedbackGuide, CohortMode, DefaultCognitiveModule, CohortModuleGuide } from '@/types'

const CLASSIC_STEPS = ['Question bank', 'Tone files', 'Confirm']
const COGNITIVE_STEPS = ['Feedback guides', 'Tone files', 'Confirm']

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Question bank preview ──────────────────────────────────────────────────

function QuestionBankPreview({ modules, questionBank }: { modules: Module[]; questionBank: QuestionBankEntry[] }) {
  return (
    <div className="mt-6 border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden">
      {modules.map((module) => {
        const questions = questionBank.filter((q) => q.module_id === module.module_id)
        return (
          <div key={module.module_id}>
            <div className="bg-brand-dark px-4 py-3 flex items-center justify-between">
              <span className="font-display text-base font-bold text-white">{module.module_name}</span>
              <span className="font-mono text-xs text-brand-muted">{module.max_marks} marks</span>
            </div>
            {questions.map((q, qi) => (
              <div key={q.question_id} className={['flex items-start gap-4 px-4 py-3 bg-surface-white', qi > 0 ? 'border-t border-[rgba(20,22,54,0.06)]' : ''].join(' ')}>
                <span className="font-mono text-xs font-bold uppercase bg-brand-dark text-accent-lime px-2 py-1 rounded-xs shrink-0">{q.question_id}</span>
                <p className="font-body text-sm text-brand-dark flex-1 leading-normal">{q.question_text}</p>
                <span className="font-mono text-sm font-bold text-brand-mid shrink-0">{q.max_marks}m</span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

// ── Cognitive: per-module guide row ───────────────────────────────────────

type ModuleGuideState = {
  defaultModule: DefaultCognitiveModule
  selected: boolean
  useCustom: boolean
  customGuide: FeedbackGuide | null
  parseStatus: 'idle' | 'parsing' | 'parsed' | 'error'
  parseError: string
}

function ModuleGuideRow({
  state,
  onChange,
}: {
  state: ModuleGuideState
  onChange: (updated: Partial<ModuleGuideState>) => void
}) {
  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    onChange({ parseStatus: 'parsing', parseError: '', customGuide: null })
    try {
      const base64 = await fileToBase64(file)
      const guide = await parseFeedbackGuide(base64, file.type, file.name)
      onChange({ parseStatus: 'parsed', customGuide: guide })
    } catch {
      onChange({ parseStatus: 'error', parseError: 'Could not parse this file — please try again.' })
    }
  }, [onChange])

  return (
    <div className={[
      'border rounded-md overflow-hidden transition-all',
      state.selected ? 'border-brand-dark' : 'border-[rgba(20,22,54,0.10)]',
    ].join(' ')}>
      {/* Header row — checkbox + module name */}
      <button
        type="button"
        onClick={() => onChange({ selected: !state.selected })}
        className="w-full flex items-center gap-3 px-4 py-3 bg-surface-white hover:bg-surface-lavender/40 transition-colors text-left"
      >
        <span className={[
          'w-4 h-4 shrink-0 rounded-xs border-2 flex items-center justify-center transition-colors',
          state.selected ? 'bg-brand-dark border-brand-dark' : 'border-[rgba(20,22,54,0.25)]',
        ].join(' ')}>
          {state.selected && (
            <svg width="8" height="6" viewBox="0 0 8 6" fill="none" aria-hidden="true">
              <path d="M1 3l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </span>
        <span className="font-body text-sm font-semibold text-brand-dark flex-1">{state.defaultModule.module_name}</span>
        <span className="font-body text-xs text-brand-muted">
          {state.defaultModule.feedback_guide.questions.length}q · {state.defaultModule.feedback_guide.examples.length} example{state.defaultModule.feedback_guide.examples.length !== 1 ? 's' : ''}
        </span>
      </button>

      {/* Expanded options when selected */}
      {state.selected && (
        <div className="px-4 pb-4 pt-2 bg-surface-lavender/20 border-t border-[rgba(20,22,54,0.06)]">
          <div className="flex gap-4 mb-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={!state.useCustom}
                onChange={() => onChange({ useCustom: false, customGuide: null, parseStatus: 'idle', parseError: '' })}
                className="accent-brand-dark"
              />
              <span className="font-body text-sm text-brand-dark">Use default guide</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={state.useCustom}
                onChange={() => onChange({ useCustom: true })}
                className="accent-brand-dark"
              />
              <span className="font-body text-sm text-brand-dark">Upload custom guide</span>
            </label>
          </div>

          {!state.useCustom && (
            <p className="font-body text-xs text-brand-muted">
              The admin-uploaded feedback guide for this module will be used.
            </p>
          )}

          {state.useCustom && (
            <>
              {state.parseStatus === 'idle' || state.parseStatus === 'error' ? (
                <label className="inline-flex items-center gap-2 cursor-pointer bg-brand-dark text-white font-body font-semibold text-sm px-4 py-2 rounded-sm hover:bg-brand-mid transition-colors">
                  <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={handleFileChange} />
                  Choose file…
                </label>
              ) : state.parseStatus === 'parsing' ? (
                <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
                  <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
                  Parsing with AI…
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                  <span className="font-body text-sm text-success-text">
                    {state.customGuide?.questions.length} questions, {state.customGuide?.examples.length} examples extracted
                  </span>
                  <button
                    onClick={() => onChange({ parseStatus: 'idle', customGuide: null })}
                    className="font-body text-xs text-brand-muted hover:text-brand-dark underline ml-2"
                  >
                    Change
                  </button>
                </div>
              )}
              {state.parseError && (
                <p className="font-body text-sm text-error-text mt-2">{state.parseError}</p>
              )}
            </>
          )}
        </div>
      )}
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
  const [usingDefault, setUsingDefault] = useState(false)
  const [showCustomUpload, setShowCustomUpload] = useState(false)

  // Cognitive state — module guide selections
  const [moduleGuideStates, setModuleGuideStates] = useState<ModuleGuideState[]>([])
  const [modulesLoading, setModulesLoading] = useState(false)

  const [confirmed, setConfirmed] = useState(false)
  const [confirmLoading, setConfirmLoading] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      const cohort = await getCohort(cohortId)
      setMode(cohort.mode ?? 'classic')

      if (cohort.mode === 'cognitive') {
        setModulesLoading(true)
        const defaultModules = await getDefaultCognitiveModules()
        const savedGuides = cohort.cognitive_module_guides ?? []

        setModuleGuideStates(defaultModules.map((dm) => {
          const saved = savedGuides.find((g: CohortModuleGuide) => g.default_module_id === dm.id)
          if (saved) {
            const isCustom = JSON.stringify(saved.feedback_guide) !== JSON.stringify(dm.feedback_guide)
            return {
              defaultModule: dm,
              selected: true,
              useCustom: isCustom,
              customGuide: isCustom ? saved.feedback_guide : null,
              parseStatus: isCustom ? 'parsed' as const : 'idle' as const,
              parseError: '',
            }
          }
          return {
            defaultModule: dm,
            selected: false,
            useCustom: false,
            customGuide: null,
            parseStatus: 'idle' as const,
            parseError: '',
          }
        }))

        if (savedGuides.length > 0) setConfirmed(true)
        setModulesLoading(false)
        return
      }

      // Classic
      if (cohort.question_bank.length > 0) {
        setExtractedModules(cohort.modules)
        setExtractedBank(cohort.question_bank)
        setConfirmed(true)
        return
      }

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

  const updateModuleGuideState = useCallback((index: number, updated: Partial<ModuleGuideState>) => {
    setModuleGuideStates((prev) => prev.map((s, i) => i === index ? { ...s, ...updated } : s))
    setConfirmed(false)
  }, [])

  const handleFilesSelected = useCallback(async (files: File[]) => {
    const file = files[0]
    if (!file) return
    setExtractedModules(null)
    setExtractedBank(null)
    setConfirmed(false)
    setConfirmError(null)
    setFileEntries([{ file, status: 'uploading' }])
    setZoneStatus('uploading')
    try {
      const base64 = await fileToBase64(file)
      const result = await parseQuestionBank(base64, file.type, file.name)
      setExtractedModules(result.modules)
      setExtractedBank(result.question_bank)
      setFileEntries([{ file, status: 'success' }])
      setZoneStatus('success')
    } catch {
      setFileEntries([{ file, status: 'failed', errorMessage: 'Could not extract content from this file — please check the format and try again.' }])
      setZoneStatus('error')
    }
  }, [])

  async function handleConfirm() {
    setConfirmLoading(true)
    setConfirmError(null)
    try {
      if (mode === 'cognitive') {
        const selected = moduleGuideStates.filter((s) => s.selected)
        if (selected.length === 0) {
          setConfirmError('Please select at least one module.')
          setConfirmLoading(false)
          return
        }
        // Validate any custom uploads are done
        const incompleteCustom = selected.some((s) => s.useCustom && !s.customGuide)
        if (incompleteCustom) {
          setConfirmError('Please upload a guide for each module set to custom.')
          setConfirmLoading(false)
          return
        }
        const guides: CohortModuleGuide[] = selected.map((s) => ({
          default_module_id: s.defaultModule.id,
          module_name: s.defaultModule.module_name,
          feedback_guide: s.useCustom && s.customGuide ? s.customGuide : s.defaultModule.feedback_guide,
        }))
        await saveCognitiveModuleGuides(cohortId, guides)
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

  const selectedModules = moduleGuideStates.filter((s) => s.selected)
  const cognitiveReady = selectedModules.length > 0 &&
    selectedModules.every((s) => !s.useCustom || s.customGuide)

  return (
    <div className="min-h-screen bg-surface-white flex flex-col">
      <header className="h-[52px] bg-brand-dark flex items-center justify-between px-4 shrink-0">
        <p className="font-display text-lg font-bold text-white">AutoGrade AI</p>
        <button onClick={() => router.push('/dashboard')} className="font-body text-sm font-medium text-brand-subtle hover:text-white transition-colors">
          ← Exit
        </button>
      </header>

      <div className="flex-1 flex flex-col items-center px-4 py-10">
        <div className="w-full max-w-[680px]">
          <StepIndicator steps={steps} currentStep={0} />

          <h1 className="font-display text-3xl font-bold text-brand-dark mb-2">
            {isCognitive ? 'Select feedback guides' : 'Marking scheme'}
          </h1>
          <p className="font-body text-base text-brand-mid mb-8">
            {isCognitive
              ? 'Select the modules included in this cohort. For each, use the default guide or upload your own.'
              : 'The default marking scheme has been loaded automatically. You can use it as-is or upload a different one for this cohort.'}
          </p>

          {/* ── Classic: confirmed ── */}
          {!isCognitive && confirmed && !showCustomUpload && (
            <>
              {usingDefault && (
                <div className="flex items-center justify-between mb-4 px-4 py-3 rounded-sm bg-surface-lavender border border-[rgba(20,22,54,0.10)]">
                  <div className="flex items-center gap-2">
                    <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                    <span className="font-body text-sm font-medium text-brand-dark">Using default marking scheme</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setShowCustomUpload(true); setConfirmed(false); setExtractedModules(null); setExtractedBank(null); setZoneStatus('idle'); setFileEntries([]) }}
                    className="font-body text-xs font-semibold text-brand-mid hover:text-brand-dark underline transition-colors shrink-0 ml-4"
                  >
                    Use a different scheme instead
                  </button>
                </div>
              )}
              <QuestionBankPreview modules={extractedModules!} questionBank={extractedBank!} />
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

          {/* ── Classic: upload ── */}
          {!isCognitive && (!confirmed || showCustomUpload) && (
            <>
              <FileUploadZone
                accept={['.pdf', '.docx', '.txt']}
                multiple={false}
                status={zoneStatus}
                selectedFiles={fileEntries}
                onFilesSelected={handleFilesSelected}
                onReset={() => { setZoneStatus('idle'); setFileEntries([]); setExtractedModules(null); setExtractedBank(null) }}
              />
              {extractedModules && extractedBank && (
                <>
                  <QuestionBankPreview modules={extractedModules} questionBank={extractedBank} />
                  {confirmError && <p className="mt-3 font-body text-sm text-error-text">{confirmError}</p>}
                  <div className="mt-4 flex items-center gap-3">
                    <button
                      onClick={handleConfirm}
                      disabled={confirmLoading}
                      className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {confirmLoading ? <><span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />Saving…</> : 'Use this scheme'}
                    </button>
                    {showCustomUpload && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomUpload(false); setConfirmed(true); setUsingDefault(true)
                          getDefaultQuestionBank().then((def) => { if (def) { setExtractedModules(def.modules); setExtractedBank(def.question_bank) } }).catch(() => {})
                          setZoneStatus('idle'); setFileEntries([])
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

          {/* ── Cognitive: module selection ── */}
          {isCognitive && (
            <>
              {modulesLoading ? (
                <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
                  <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
                  Loading available modules…
                </div>
              ) : moduleGuideStates.length === 0 ? (
                <div className="rounded-sm border border-dashed border-[rgba(20,22,54,0.12)] bg-surface-lavender px-6 py-6 text-center">
                  <p className="font-body text-sm font-medium text-brand-mid">No modules available</p>
                  <p className="font-body text-xs text-brand-muted mt-1">Ask your admin to upload feedback guides first.</p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col gap-3">
                    {moduleGuideStates.map((state, i) => (
                      <ModuleGuideRow
                        key={state.defaultModule.id}
                        state={state}
                        onChange={(updated) => updateModuleGuideState(i, updated)}
                      />
                    ))}
                  </div>

                  {confirmError && <p className="mt-3 font-body text-sm text-error-text">{confirmError}</p>}

                  {!confirmed && (
                    <button
                      onClick={handleConfirm}
                      disabled={confirmLoading || !cognitiveReady}
                      className="mt-6 flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {confirmLoading ? <><span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />Saving…</> : 'Confirm selection →'}
                    </button>
                  )}

                  {confirmed && (
                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                        <span className="font-body text-sm text-success-text font-medium">
                          {selectedModules.length} module{selectedModules.length !== 1 ? 's' : ''} selected
                        </span>
                      </div>
                      <button
                        onClick={() => setConfirmed(false)}
                        className="font-body text-xs text-brand-muted hover:text-brand-dark underline transition-colors"
                      >
                        Change
                      </button>
                    </div>
                  )}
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
                if (usingDefault && extractedModules && extractedBank) {
                  try { await saveQuestionBank(cohortId, extractedModules, extractedBank) } catch { /* non-blocking */ }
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
