'use client'

import { useState, useCallback, useEffect } from 'react'
import { parseQuestionBank } from '@/actions/parseQuestionBank'
import { parseFeedbackGuide } from '@/actions/parseFeedbackGuide'
import { getDefaultQuestionBank, setDefaultQuestionBank } from '@/actions/manageDefaultQuestionBank'
import {
  getDefaultCognitiveModules,
  createDefaultCognitiveModule,
  updateDefaultCognitiveModule,
  deleteDefaultCognitiveModule,
} from '@/actions/manageDefaultCognitiveModules'
import type { Module, QuestionBankEntry, FeedbackGuide, DefaultCognitiveModule } from '@/types'

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Classic marking scheme section ─────────────────────────────────────────

function QuestionBankPreview({ modules, questionBank }: { modules: Module[]; questionBank: QuestionBankEntry[] }) {
  return (
    <div className="mt-4 border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden text-left">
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

function ClassicSection() {
  const [current, setCurrent] = useState<{ modules: Module[]; question_bank: QuestionBankEntry[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<'idle' | 'parsing' | 'parsed' | 'saving' | 'saved' | 'error'>('idle')
  const [parsedModules, setParsedModules] = useState<Module[] | null>(null)
  const [parsedBank, setParsedBank] = useState<QuestionBankEntry[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getDefaultQuestionBank()
      .then((data) => { setCurrent(data); setLoading(false) })
      .catch(() => setLoading(false))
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
    <div>
      <h2 className="font-display text-lg font-bold text-brand-dark mb-1">Default marking scheme</h2>
      <p className="font-body text-sm text-brand-muted mb-4">
        Automatically loaded for all Classic academy cohorts. Upload a new file to replace it.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
          <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
          Loading…
        </div>
      ) : current ? (
        <>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
            <span className="font-body text-sm text-success-text font-medium">
              {current.question_bank.length} questions across {current.modules.length} modules
            </span>
          </div>
          <QuestionBankPreview modules={current.modules} questionBank={current.question_bank} />
        </>
      ) : (
        <div className="rounded-sm border border-dashed border-[rgba(20,22,54,0.12)] bg-surface-lavender px-6 py-6 text-center mb-4">
          <p className="font-body text-sm font-medium text-brand-mid">No default set yet</p>
        </div>
      )}

      <div className="mt-6">
        <p className="font-body text-sm font-semibold text-brand-dark mb-2">{current ? 'Replace default' : 'Upload default'}</p>

        {(status === 'idle' || status === 'error') && (
          <label className="inline-flex items-center gap-2 cursor-pointer bg-brand-dark text-white font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-brand-mid transition-colors">
            <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={handleFileChange} />
            Choose file…
          </label>
        )}

        {status === 'parsing' && (
          <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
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
          <div className="flex items-center gap-2 text-brand-muted font-body text-sm mt-2">
            <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
            Saving…
          </div>
        )}

        {status === 'saved' && (
          <div className="mt-4 flex items-center gap-2">
            <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
            <span className="font-body text-sm text-success-text font-medium">Default updated.</span>
            <button onClick={() => setStatus('idle')} className="ml-4 font-body text-sm text-brand-muted hover:text-brand-dark underline">
              Upload another
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Cognitive module card ───────────────────────────────────────────────────

function CognitiveModuleCard({
  module,
  onReplace,
  onDelete,
}: {
  module: DefaultCognitiveModule
  onReplace: (moduleId: string, currentName: string, currentGuide: FeedbackGuide) => void
  onDelete: (moduleId: string, moduleName: string) => void
}) {
  return (
    <div className="border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden">
      <div className="bg-brand-dark px-4 py-3 flex items-center justify-between">
        <span className="font-display text-sm font-bold text-white">{module.module_name}</span>
        <div className="flex items-center gap-3">
          <span className="font-body text-xs text-brand-muted">
            {module.feedback_guide.questions.length}q · {module.feedback_guide.examples.length} example{module.feedback_guide.examples.length !== 1 ? 's' : ''}
          </span>
          <button
            onClick={() => onReplace(module.id, module.module_name, module.feedback_guide)}
            className="font-body text-xs font-semibold text-accent-lime hover:text-white transition-colors"
          >
            Replace
          </button>
          <button
            onClick={() => onDelete(module.id, module.module_name)}
            className="font-body text-xs font-semibold text-accent-red hover:text-white transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="divide-y divide-[rgba(20,22,54,0.06)]">
        {module.feedback_guide.questions.map((q) => (
          <div key={q.question_id} className="flex items-start gap-3 px-4 py-2.5 bg-surface-white">
            <span className="font-mono text-xs font-bold text-brand-muted shrink-0 mt-0.5">{q.question_id}</span>
            <p className="font-body text-sm text-brand-dark leading-normal">{q.question_text}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Add / Replace module form ───────────────────────────────────────────────

function CognitiveModuleForm({
  initialName = '',
  submitLabel,
  onSave,
  onCancel,
}: {
  initialName?: string
  submitLabel: string
  onSave: (name: string, guide: FeedbackGuide) => Promise<void>
  onCancel: () => void
}) {
  const [name, setName] = useState(initialName)
  const [parseStatus, setParseStatus] = useState<'idle' | 'parsing' | 'parsed' | 'error'>('idle')
  const [parsedGuide, setParsedGuide] = useState<FeedbackGuide | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving'>('idle')
  const [error, setError] = useState('')

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setParseStatus('parsing')
    setError('')
    setParsedGuide(null)
    try {
      const base64 = await fileToBase64(file)
      const guide = await parseFeedbackGuide(base64, file.type, file.name)
      setParsedGuide(guide)
      setParseStatus('parsed')
    } catch {
      setError('Could not parse this file — check the format and try again.')
      setParseStatus('error')
    }
  }, [])

  async function handleSave() {
    if (!name.trim() || !parsedGuide) return
    setSaveStatus('saving')
    try {
      await onSave(name.trim(), parsedGuide)
    } catch {
      setError('Could not save — please try again.')
      setSaveStatus('idle')
    }
  }

  return (
    <div className="border border-[rgba(20,22,54,0.10)] rounded-md p-5 bg-surface-lavender/30">
      <div className="mb-4">
        <label className="font-body text-sm font-semibold text-brand-dark block mb-1">Module name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Module 1 — Implicit Research"
          className="w-full font-body text-sm text-brand-dark bg-surface-white border border-[rgba(20,22,54,0.15)] rounded-sm px-3 py-2 focus:outline-none focus:border-brand-dark"
        />
      </div>

      <div className="mb-4">
        <label className="font-body text-sm font-semibold text-brand-dark block mb-1">Feedback guide document</label>
        {parseStatus === 'idle' || parseStatus === 'error' ? (
          <label className="inline-flex items-center gap-2 cursor-pointer bg-brand-dark text-white font-body font-semibold text-sm px-4 py-2.5 rounded-sm hover:bg-brand-mid transition-colors">
            <input type="file" accept=".pdf,.docx,.txt" className="sr-only" onChange={handleFileChange} />
            Choose file…
          </label>
        ) : parseStatus === 'parsing' ? (
          <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
            <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
            Parsing with AI…
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-accent-lime font-body text-sm font-semibold">✓</span>
            <span className="font-body text-sm text-success-text">
              {parsedGuide?.questions.length} questions, {parsedGuide?.examples.length} examples extracted
            </span>
            <button
              onClick={() => { setParseStatus('idle'); setParsedGuide(null) }}
              className="font-body text-xs text-brand-muted hover:text-brand-dark underline ml-2"
            >
              Change
            </button>
          </div>
        )}
        {error && <p className="font-body text-sm text-error-text mt-2">{error}</p>}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={!name.trim() || !parsedGuide || saveStatus === 'saving'}
          className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-2.5 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {saveStatus === 'saving' ? (
            <>
              <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
              Saving…
            </>
          ) : submitLabel}
        </button>
        <button onClick={onCancel} className="font-body text-sm text-brand-muted hover:text-brand-dark transition-colors">
          Cancel
        </button>
      </div>
    </div>
  )
}

// ── Cognitive modules section ───────────────────────────────────────────────

function CognitiveSection() {
  const [modules, setModules] = useState<DefaultCognitiveModule[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddForm, setShowAddForm] = useState(false)
  const [replacing, setReplacing] = useState<{ id: string; name: string; guide: FeedbackGuide } | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    getDefaultCognitiveModules()
      .then((data) => { setModules(data); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  async function handleAdd(name: string, guide: FeedbackGuide) {
    const created = await createDefaultCognitiveModule(name, guide)
    setModules((prev) => [...prev, created])
    setShowAddForm(false)
  }

  async function handleReplace(name: string, guide: FeedbackGuide) {
    if (!replacing) return
    await updateDefaultCognitiveModule(replacing.id, name, guide)
    setModules((prev) => prev.map((m) =>
      m.id !== replacing.id ? m : { ...m, module_name: name, feedback_guide: guide }
    ))
    setReplacing(null)
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    try {
      await deleteDefaultCognitiveModule(id)
      setModules((prev) => prev.filter((m) => m.id !== id))
    } finally {
      setDeletingId(null)
    }
  }

  function confirmDelete(id: string, name: string) {
    if (window.confirm(`Delete "${name}"? This cannot be undone.`)) {
      handleDelete(id)
    }
  }

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-brand-dark mb-1">Cognitive challenge modules</h2>
      <p className="font-body text-sm text-brand-muted mb-4">
        Upload a feedback guide for each module. Consultants can choose from these when setting up a cognitive cohort.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
          <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
          Loading…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {modules.length === 0 && !showAddForm && (
            <div className="rounded-sm border border-dashed border-[rgba(20,22,54,0.12)] bg-surface-lavender px-6 py-6 text-center">
              <p className="font-body text-sm font-medium text-brand-mid">No modules yet</p>
              <p className="font-body text-xs text-brand-muted mt-1">Add your first module below.</p>
            </div>
          )}

          {modules.map((m) =>
            replacing?.id === m.id ? (
              <CognitiveModuleForm
                key={m.id}
                initialName={replacing.name}
                submitLabel="Save changes →"
                onSave={handleReplace}
                onCancel={() => setReplacing(null)}
              />
            ) : (
              <div key={m.id} className={deletingId === m.id ? 'opacity-50 pointer-events-none' : ''}>
                <CognitiveModuleCard
                  module={m}
                  onReplace={(id, name, guide) => setReplacing({ id, name, guide })}
                  onDelete={confirmDelete}
                />
              </div>
            )
          )}

          {showAddForm ? (
            <CognitiveModuleForm
              submitLabel="Add module →"
              onSave={handleAdd}
              onCancel={() => setShowAddForm(false)}
            />
          ) : (
            <button
              onClick={() => setShowAddForm(true)}
              className="self-start bg-brand-dark text-white font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-brand-mid transition-colors"
            >
              + Add module
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function SeedDefaultPage() {
  const [tab, setTab] = useState<'classic' | 'cognitive'>('classic')

  return (
    <div className="min-h-screen bg-surface-white px-8 py-12">
      <div className="max-w-[720px] mx-auto">
        <div className="mb-2 inline-flex items-center gap-2 px-2.5 py-1 bg-brand-dark rounded-xs">
          <span className="font-mono text-xs text-accent-lime font-bold uppercase tracking-wider">Admin</span>
        </div>
        <h1 className="font-display text-3xl font-bold text-brand-dark mt-2">Default content</h1>
        <p className="font-body text-base text-brand-mid mt-2 mb-8 leading-relaxed">
          Manage default marking schemes and feedback guides. This page is not linked from anywhere in the app.
        </p>

        {/* Tabs */}
        <div className="flex gap-1 mb-8 border-b border-[rgba(20,22,54,0.10)]">
          {(['classic', 'cognitive'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={[
                'font-body text-sm font-semibold px-4 py-2.5 -mb-px border-b-2 transition-colors',
                tab === t
                  ? 'border-brand-dark text-brand-dark'
                  : 'border-transparent text-brand-muted hover:text-brand-dark',
              ].join(' ')}
            >
              {t === 'classic' ? 'Classic academy' : 'Cognitive challenge'}
            </button>
          ))}
        </div>

        {tab === 'classic' ? <ClassicSection /> : <CognitiveSection />}
      </div>
    </div>
  )
}
