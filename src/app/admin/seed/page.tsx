'use client'

import { useState, useCallback, useEffect } from 'react'
import { parseQuestionBank } from '@/actions/parseQuestionBank'
import { getDefaultQuestionBank, setDefaultQuestionBank } from '@/actions/manageDefaultQuestionBank'
import type { Module, QuestionBankEntry } from '@/types'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function QuestionBankPreview({ modules, questionBank }: { modules: Module[]; questionBank: QuestionBankEntry[] }) {
  return (
    <div className="mt-6 border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden text-left">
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

export default function SeedDefaultPage() {
  const [current, setCurrent] = useState<{ modules: Module[]; question_bank: QuestionBankEntry[] } | null>(null)
  const [loadingCurrent, setLoadingCurrent] = useState(true)

  const [status, setStatus] = useState<'idle' | 'parsing' | 'parsed' | 'saving' | 'saved' | 'error'>('idle')
  const [parsedModules, setParsedModules] = useState<Module[] | null>(null)
  const [parsedBank, setParsedBank] = useState<QuestionBankEntry[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getDefaultQuestionBank()
      .then((data) => { setCurrent(data); setLoadingCurrent(false) })
      .catch(() => setLoadingCurrent(false))
  }, [])

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setStatus('parsing')
    setError('')
    setParsedModules(null)
    setParsedBank(null)

    try {
      const base64 = await fileToBase64(file)
      const result = await parseQuestionBank(base64, file.type, file.name)
      setParsedModules(result.modules)
      setParsedBank(result.question_bank)
      setStatus('parsed')
    } catch {
      setError('Could not parse this file — check the format and try again.')
      setStatus('error')
    }
  }, [])

  async function handleSave() {
    if (!parsedModules || !parsedBank) return
    setStatus('saving')
    try {
      await setDefaultQuestionBank(parsedModules, parsedBank)
      setCurrent({ modules: parsedModules, question_bank: parsedBank })
      setParsedModules(null)
      setParsedBank(null)
      setStatus('saved')
    } catch {
      setError('Could not save — please try again.')
      setStatus('error')
    }
  }

  return (
    <div className="min-h-screen bg-surface-white px-8 py-12">
      <div className="max-w-[720px] mx-auto">
        <div className="mb-2 inline-flex items-center gap-2 px-2.5 py-1 bg-brand-dark rounded-xs">
          <span className="font-mono text-xs text-accent-lime font-bold uppercase tracking-wider">Admin</span>
        </div>
        <h1 className="font-display text-3xl font-bold text-brand-dark mt-2">Default marking scheme</h1>
        <p className="font-body text-base text-brand-mid mt-2 leading-relaxed">
          This scheme is automatically loaded for all Classic academy cohorts. Upload a new file to replace it.
          This page is not linked from anywhere in the app.
        </p>

        {/* Current default */}
        <div className="mt-8">
          <h2 className="font-display text-base font-bold text-brand-dark mb-3">Current default</h2>

          {loadingCurrent ? (
            <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
              <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
              Loading…
            </div>
          ) : current ? (
            <>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
                <span className="font-body text-sm text-success-text font-medium">
                  {current.question_bank.length} questions across {current.modules.length} modules
                </span>
              </div>
              <QuestionBankPreview modules={current.modules} questionBank={current.question_bank} />
            </>
          ) : (
            <div className="rounded-sm border border-dashed border-[rgba(20,22,54,0.12)] bg-surface-lavender px-6 py-6 text-center">
              <p className="font-body text-sm font-medium text-brand-mid">No default set yet</p>
              <p className="font-body text-xs text-brand-muted mt-1">Upload a marking scheme below to set the first default.</p>
            </div>
          )}
        </div>

        {/* Upload new */}
        <div className="mt-10">
          <h2 className="font-display text-base font-bold text-brand-dark mb-1">
            {current ? 'Replace default' : 'Upload default'}
          </h2>
          <p className="font-body text-sm text-brand-muted mb-4">
            Upload a PDF, DOCX, or TXT file. The AI will extract modules, questions, marks, and rubric criteria.
          </p>

          {(status === 'idle' || status === 'error') && (
            <label className="inline-flex items-center gap-2 cursor-pointer bg-brand-dark text-white font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-brand-mid transition-colors">
              <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={handleFileChange} />
              Choose file…
            </label>
          )}

          {status === 'parsing' && (
            <div className="flex items-center gap-2 text-brand-muted font-body text-sm mt-2">
              <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
              Parsing with AI…
            </div>
          )}

          {error && <p className="font-body text-sm text-error-text mt-2">{error}</p>}

          {status === 'parsed' && parsedModules && parsedBank && (
            <>
              <QuestionBankPreview modules={parsedModules} questionBank={parsedBank} />
              <div className="mt-4 flex items-center gap-3">
                <button
                  onClick={handleSave}
                  className="bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
                >
                  {current ? 'Replace default →' : 'Set as default →'}
                </button>
                <button
                  onClick={() => { setStatus('idle'); setParsedModules(null); setParsedBank(null) }}
                  className="font-body text-sm text-brand-muted hover:text-brand-dark transition-colors"
                >
                  Cancel
                </button>
              </div>
            </>
          )}

          {status === 'saving' && (
            <div className="flex items-center gap-2 text-brand-muted font-body text-sm mt-4">
              <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
              Saving…
            </div>
          )}

          {status === 'saved' && (
            <div className="mt-4 flex items-center gap-2">
              <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
              <span className="font-body text-sm text-success-text font-medium">Default updated — all new Classic cohorts will use this scheme.</span>
              <button
                onClick={() => setStatus('idle')}
                className="ml-4 font-body text-sm text-brand-muted hover:text-brand-dark transition-colors underline"
              >
                Upload another
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
