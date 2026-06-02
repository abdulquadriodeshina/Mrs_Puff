'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'
import {
  getScoringResults,
  getFeedbackResults,
  getCohort,
  renameDelegate,
  deleteDelegate,
  renameCognitiveDelegate,
  deleteCognitiveDelegate,
  updateDelegateFeedback,
} from '@/actions/manageCohort'
import { updateQuestionScore } from '@/actions/updateQuestionScore'
import { generateModuleSummary } from '@/actions/generateModuleSummary'
import type {
  ScoringResult,
  FeedbackResult,
  QuestionScore,
  QuestionBankEntry,
  Module,
  ModuleSummary,
  CohortMode,
} from '@/types'

type ScoringResultWithId = ScoringResult & { id: string }
type FeedbackResultWithId = FeedbackResult & { id: string }

// ── Sidebar ────────────────────────────────────────────────────────────────

function Sidebar({ displayName, email, cohortId }: { displayName: string; email: string; cohortId: string }) {
  const router = useRouter()
  const initials = displayName.trim().charAt(0).toUpperCase() || '?'

  async function handleSignOut() {
    await signOut(auth)
    document.cookie = 'session=; path=/; max-age=0'
    router.push('/login')
  }

  return (
    <aside className="w-60 shrink-0 h-screen sticky top-0 bg-brand-dark border-r border-[rgba(255,255,255,0.12)] flex flex-col px-4 py-4">
      <div className="pb-6 border-b border-[rgba(255,255,255,0.12)]">
        <p className="font-display text-lg font-bold text-white leading-tight">AutoGrade AI</p>
        <p className="font-body text-xs text-brand-muted mt-0.5">by Cowry</p>
      </div>

      <nav className="mt-6 flex-1 flex flex-col gap-1">
        <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-2">workspace</p>
        <a
          href="/dashboard"
          className="flex items-center gap-3 px-3 py-2 rounded-sm text-brand-subtle font-body text-sm font-medium hover:bg-brand-mid hover:text-white transition-colors"
        >
          <GridIcon />
          dashboard
        </a>
        <a
          href={`/cohorts/${cohortId}/results`}
          className="flex items-center gap-2 pl-7 pr-3 py-1.5 rounded-sm bg-brand-mid text-white font-body text-xs"
          aria-current="page"
        >
          <span className="scale-75 shrink-0"><ResultsIcon /></span>
          results
        </a>
        <a
          href="/tone"
          className="flex items-center gap-3 px-3 py-2 rounded-sm text-brand-subtle font-body text-sm font-medium hover:bg-brand-mid hover:text-white transition-colors"
        >
          <ToneIcon />
          tone files
        </a>
      </nav>

      <div className="pt-4 border-t border-[rgba(255,255,255,0.12)] flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-brand-mid flex items-center justify-center shrink-0">
          <span className="font-body text-xs font-medium text-white">{initials}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-body text-sm font-medium text-white truncate">{displayName}</p>
          <p className="font-body text-xs text-brand-muted truncate">{email}</p>
        </div>
        <button
          onClick={handleSignOut}
          aria-label="Sign out"
          className="shrink-0 text-brand-muted hover:text-white transition-colors"
        >
          <SignOutIcon />
        </button>
      </div>
    </aside>
  )
}

// ── Shared: delegate row with rename/delete ────────────────────────────────

function DelegateRowBase({
  id,
  name,
  isActive,
  rightContent,
  onSelect,
  onRename,
  onDelete,
}: {
  id: string
  name: string
  isActive: boolean
  rightContent?: React.ReactNode
  onSelect: (id: string) => void
  onRename: (id: string, newName: string) => void
  onDelete: (id: string) => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(name)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setRenameValue(name) }, [name])
  useEffect(() => { if (isRenaming) inputRef.current?.focus() }, [isRenaming])

  useEffect(() => {
    if (!menuOpen) return
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [menuOpen])

  function submitRename() {
    const trimmed = renameValue.trim()
    if (trimmed && trimmed !== name) onRename(id, trimmed)
    setIsRenaming(false)
  }

  return (
    <div
      className={[
        'group relative flex items-center rounded-sm mb-0.5 transition-all',
        isActive ? 'bg-surface-white shadow-xs' : 'hover:bg-surface-white/60',
      ].join(' ')}
    >
      {isRenaming ? (
        <input
          ref={inputRef}
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submitRename()
            if (e.key === 'Escape') { setRenameValue(name); setIsRenaming(false) }
          }}
          onBlur={submitRename}
          className="flex-1 mx-2 my-1 px-2 py-1 font-body text-sm text-brand-dark bg-surface-white border border-accent-lime rounded-sm outline-none focus:ring-2 focus:ring-[rgba(172,254,0,0.20)]"
        />
      ) : (
        <button
          type="button"
          onClick={() => onSelect(id)}
          className="flex-1 flex items-center gap-2 px-4 py-3 text-left min-w-0"
        >
          <span className="font-body text-sm font-medium text-brand-dark flex-1 truncate">{name}</span>
          {rightContent}
        </button>
      )}

      <div
        ref={menuRef}
        className="relative shrink-0 pr-1 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Delegate options"
          className="flex items-center justify-center w-6 h-6 rounded-sm hover:bg-brand-mid/20 transition-colors"
        >
          <DotsIcon />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-full mt-1 w-32 bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm shadow-md z-20">
            <button
              type="button"
              onClick={() => { setMenuOpen(false); setRenameValue(name); setIsRenaming(true) }}
              className="w-full text-left font-body text-sm text-brand-dark px-3 py-2 hover:bg-surface-lavender transition-colors"
            >
              Rename
            </button>
            <button
              type="button"
              onClick={() => { setMenuOpen(false); onDelete(id) }}
              className="w-full text-left font-body text-sm text-accent-red px-3 py-2 hover:bg-error-bg transition-colors"
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Classic: delegate list panel ───────────────────────────────────────────

function ClassicDelegateListPanel({
  results,
  loading,
  activeId,
  onSelect,
  localTotals,
  onRename,
  onDelete,
}: {
  results: ScoringResultWithId[]
  loading: boolean
  activeId: string | null
  onSelect: (id: string) => void
  localTotals: Record<string, number>
  onRename: (id: string, newName: string) => void
  onDelete: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? results.filter((r) => r.delegate_name.toLowerCase().includes(q)) : results
  }, [results, query])

  return (
    <DelegateListShell loading={loading} query={query} onQuery={setQuery}>
      {filtered.length === 0 ? (
        <p className="px-2 py-4 font-body text-sm text-brand-muted">
          {query ? 'No delegates match your search.' : 'No scored delegates yet.'}
        </p>
      ) : (
        filtered.map((r) => (
          <DelegateRowBase
            key={r.id}
            id={r.id}
            name={r.delegate_name}
            isActive={r.id === activeId}
            rightContent={
              <span className="font-mono text-sm font-bold text-brand-mid shrink-0">
                {localTotals[r.id] ?? r.total_score}
              </span>
            }
            onSelect={onSelect}
            onRename={onRename}
            onDelete={onDelete}
          />
        ))
      )}
    </DelegateListShell>
  )
}

// ── Cognitive: delegate list panel ─────────────────────────────────────────

function CognitiveDelegateListPanel({
  results,
  loading,
  activeId,
  onSelect,
  onRename,
  onDelete,
}: {
  results: FeedbackResultWithId[]
  loading: boolean
  activeId: string | null
  onSelect: (id: string) => void
  onRename: (id: string, newName: string) => void
  onDelete: (id: string) => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? results.filter((r) => r.delegate_name.toLowerCase().includes(q)) : results
  }, [results, query])

  return (
    <DelegateListShell loading={loading} query={query} onQuery={setQuery}>
      {filtered.length === 0 ? (
        <p className="px-2 py-4 font-body text-sm text-brand-muted">
          {query ? 'No delegates match your search.' : 'No feedback generated yet.'}
        </p>
      ) : (
        filtered.map((r) => (
          <DelegateRowBase
            key={r.id}
            id={r.id}
            name={r.delegate_name}
            isActive={r.id === activeId}
            onSelect={onSelect}
            onRename={onRename}
            onDelete={onDelete}
          />
        ))
      )}
    </DelegateListShell>
  )
}

function DelegateListShell({
  loading,
  query,
  onQuery,
  children,
}: {
  loading: boolean
  query: string
  onQuery: (q: string) => void
  children: React.ReactNode
}) {
  return (
    <div className="w-[300px] shrink-0 h-screen sticky top-0 bg-surface-lavender border-r border-[rgba(20,22,54,0.10)] flex flex-col overflow-hidden">
      <div className="px-4 pt-6 pb-4 shrink-0">
        <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-4">Delegates</p>
        <div className="relative">
          <SearchIcon />
          <input
            type="search"
            placeholder="Search delegates…"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="w-full bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm pl-8 pr-3 py-2 font-body text-sm text-brand-dark placeholder:text-brand-muted focus:outline-none focus:border-accent-lime focus:ring-2 focus:ring-[rgba(172,254,0,0.20)] transition-colors"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-4">
        {loading ? (
          <div className="flex items-center gap-2 px-2 py-4 text-brand-muted font-body text-sm">
            <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin shrink-0" />
            Loading…
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  )
}

// ── Classic: question score card ───────────────────────────────────────────

function QuestionScoreCard({
  qScore,
  question,
  onScoreChange,
  onBlur,
  saving,
}: {
  qScore: QuestionScore
  question: QuestionBankEntry | undefined
  onScoreChange: (questionId: string, score: number, feedback: string) => void
  onBlur: (questionId: string, score: number, feedback: string) => void
  saving: boolean
}) {
  const [localScore, setLocalScore] = useState(String(qScore.score))
  const [localFeedback, setLocalFeedback] = useState(qScore.feedback)
  const scoreEdited = useRef(false)
  const feedbackEdited = useRef(false)

  useEffect(() => {
    setLocalScore(String(qScore.score))
    setLocalFeedback(qScore.feedback)
    scoreEdited.current = false
    feedbackEdited.current = false
  }, [qScore.question_id, qScore.score, qScore.feedback])

  const isEdited = qScore.edited_by_consultant

  function handleScoreChange(raw: string) {
    setLocalScore(raw)
    scoreEdited.current = true
    const parsed = parseInt(raw, 10)
    if (!isNaN(parsed)) {
      onScoreChange(qScore.question_id, Math.max(0, Math.min(parsed, qScore.max_marks)), localFeedback)
    }
  }

  function handleFeedbackChange(val: string) {
    setLocalFeedback(val)
    feedbackEdited.current = true
  }

  function handleBlur() {
    if (!scoreEdited.current && !feedbackEdited.current) return
    const parsed = parseInt(localScore, 10)
    const clamped = isNaN(parsed) ? qScore.score : Math.max(0, Math.min(parsed, qScore.max_marks))
    setLocalScore(String(clamped))
    onBlur(qScore.question_id, clamped, localFeedback)
    scoreEdited.current = false
    feedbackEdited.current = false
  }

  return (
    <div className={['rounded-sm border bg-white mb-4 overflow-hidden', isEdited ? 'border-l-4 border-warning border-t border-r border-b border-[rgba(20,22,54,0.10)]' : 'border-[rgba(20,22,54,0.10)]'].join(' ')}>
      <div className="px-5 pt-4 pb-3 border-b border-[rgba(20,22,54,0.06)] flex items-start gap-3">
        <span className="font-mono text-xs font-bold text-accent-lime bg-brand-dark px-2 py-0.5 rounded-sm shrink-0 mt-0.5">
          {qScore.question_id}
        </span>
        <p className="font-body text-sm text-brand-dark flex-1 leading-relaxed">
          {question?.question_text ?? '—'}
        </p>
        {isEdited && (
          <span className="shrink-0 font-body text-xs font-semibold text-warning-text bg-warning-bg border border-warning px-2 py-0.5 rounded-xs">
            Edited
          </span>
        )}
        {saving && (
          <span className="shrink-0 inline-block w-3.5 h-3.5 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
        )}
      </div>

      <div className="px-5 py-4 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <label className="font-body text-xs uppercase tracking-wider text-brand-muted w-16 shrink-0">Score</label>
          <input
            type="number"
            min={0}
            max={qScore.max_marks}
            value={localScore}
            onChange={(e) => handleScoreChange(e.target.value)}
            onBlur={handleBlur}
            className={['w-20 text-center font-mono text-sm font-bold rounded-sm border px-2 py-1.5 focus:outline-none focus:ring-2 transition-colors', isEdited ? 'border-warning focus:border-warning focus:ring-warning-bg' : 'border-[rgba(20,22,54,0.15)] focus:border-accent-lime focus:ring-[rgba(172,254,0,0.20)]'].join(' ')}
          />
          <span className="font-body text-sm text-brand-muted">/ {qScore.max_marks}</span>
        </div>
        <div>
          <label className="font-body text-xs uppercase tracking-wider text-brand-muted block mb-1.5">Feedback</label>
          <textarea
            rows={3}
            value={localFeedback}
            onChange={(e) => handleFeedbackChange(e.target.value)}
            onBlur={handleBlur}
            className={['w-full font-body text-sm text-brand-dark rounded-sm border px-3 py-2 resize-y focus:outline-none focus:ring-2 transition-colors', isEdited ? 'border-warning focus:border-warning focus:ring-warning-bg' : 'border-[rgba(20,22,54,0.15)] focus:border-accent-lime focus:ring-[rgba(172,254,0,0.20)]'].join(' ')}
          />
        </div>
      </div>
    </div>
  )
}

// ── Cognitive: single feedback card ───────────────────────────────────────

function DelegateFeedbackCard({
  resultId,
  feedback,
  isEdited,
  onBlur,
  saving,
}: {
  resultId: string
  feedback: string
  isEdited: boolean
  onBlur: (resultId: string, feedback: string) => void
  saving: boolean
}) {
  const [localFeedback, setLocalFeedback] = useState(feedback)
  const edited = useRef(false)

  useEffect(() => {
    setLocalFeedback(feedback)
    edited.current = false
  }, [resultId, feedback])

  function handleBlur() {
    if (!edited.current) return
    onBlur(resultId, localFeedback)
    edited.current = false
  }

  return (
    <div className={['rounded-sm border bg-white overflow-hidden', isEdited ? 'border-l-4 border-warning border-t border-r border-b border-[rgba(20,22,54,0.10)]' : 'border-[rgba(20,22,54,0.10)]'].join(' ')}>
      <div className="px-5 pt-4 pb-3 border-b border-[rgba(20,22,54,0.06)] flex items-center justify-between">
        <span className="font-body text-xs uppercase tracking-wider text-brand-muted">Overall feedback</span>
        <div className="flex items-center gap-2">
          {isEdited && (
            <span className="font-body text-xs font-semibold text-warning-text bg-warning-bg border border-warning px-2 py-0.5 rounded-xs">
              Edited
            </span>
          )}
          {saving && (
            <span className="inline-block w-3.5 h-3.5 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
          )}
        </div>
      </div>
      <div className="px-5 py-4">
        <textarea
          rows={6}
          value={localFeedback}
          onChange={(e) => { setLocalFeedback(e.target.value); edited.current = true }}
          onBlur={handleBlur}
          className={['w-full font-body text-sm text-brand-dark rounded-sm border px-3 py-2 resize-y focus:outline-none focus:ring-2 transition-colors leading-relaxed', isEdited ? 'border-warning focus:border-warning focus:ring-warning-bg' : 'border-[rgba(20,22,54,0.15)] focus:border-accent-lime focus:ring-[rgba(172,254,0,0.20)]'].join(' ')}
        />
      </div>
    </div>
  )
}

// ── Classic: module summary section ───────────────────────────────────────

function ModuleSummarySection({
  summary,
  cohortId,
  scoringResultId,
  onGenerated,
}: {
  summary: ModuleSummary
  cohortId: string
  scoringResultId: string
  onGenerated: (updated: ModuleSummary) => void
}) {
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  async function handleGenerate() {
    setGenerating(true)
    setError('')
    try {
      const updated = await generateModuleSummary(scoringResultId, cohortId, summary.module_id)
      onGenerated(updated)
    } catch {
      setError('Failed to generate summary — please try again.')
    } finally {
      setGenerating(false)
    }
  }

  const hasContent = summary.summary_feedback.trim().length > 0

  return (
    <div className="rounded-sm border border-[rgba(20,22,54,0.10)] bg-surface-lavender/30 px-5 py-4 mb-6">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="font-body text-xs uppercase tracking-wider text-brand-muted">Module summary</p>
          <p className="font-body text-sm font-semibold text-brand-dark mt-0.5">{summary.module_name}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-sm font-bold text-brand-mid">{summary.module_score} / {summary.module_max_marks}</span>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="font-body text-xs font-semibold px-3 py-1.5 rounded-sm bg-brand-dark text-white hover:bg-brand-mid transition-colors disabled:opacity-50 flex items-center gap-1.5"
          >
            {generating && <span className="inline-block w-3 h-3 border border-white border-t-transparent rounded-full animate-spin" />}
            {hasContent ? 'Regenerate' : 'Generate summary'}
          </button>
        </div>
      </div>
      {error && <p className="font-body text-xs text-accent-red mt-1">{error}</p>}
      {hasContent && (
        <p className="font-body text-sm text-brand-mid leading-relaxed mt-3 border-t border-[rgba(20,22,54,0.08)] pt-3">
          {summary.summary_feedback}
        </p>
      )}
    </div>
  )
}

// ── Classic: detail panel ─────────────────────────────────────────────────

function ClassicDetailPanel({
  result,
  cohortId,
  questionBank,
  modules,
  cohortName,
  delegateIndex,
  totalDelegates,
  onPrev,
  onNext,
  onScoreChange,
  onSummaryGenerated,
}: {
  result: ScoringResultWithId
  cohortId: string
  questionBank: QuestionBankEntry[]
  modules: Module[]
  cohortName: string
  delegateIndex: number
  totalDelegates: number
  onPrev: () => void
  onNext: () => void
  onScoreChange: (resultId: string, questionId: string, newTotal: number) => void
  onSummaryGenerated: (resultId: string, updated: ModuleSummary) => void
}) {
  const router = useRouter()
  const [localScores, setLocalScores] = useState<QuestionScore[]>(result.question_scores)
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set())

  useEffect(() => { setLocalScores(result.question_scores) }, [result.id, result.question_scores])

  const localTotal = localScores.reduce((sum, q) => sum + q.score, 0)
  const maxPossible = localScores.reduce((sum, q) => sum + q.max_marks, 0)

  function handleScoreChange(questionId: string, score: number, feedback: string) {
    setLocalScores((prev) => {
      const next = prev.map((q) => q.question_id === questionId ? { ...q, score, feedback } : q)
      onScoreChange(result.id, questionId, next.reduce((s, q) => s + q.score, 0))
      return next
    })
  }

  async function handleBlur(questionId: string, score: number, feedback: string) {
    setSavingIds((prev) => new Set(prev).add(questionId))
    try {
      await updateQuestionScore(cohortId, result.id, questionId, score, feedback)
      setLocalScores((prev) =>
        prev.map((q) => q.question_id === questionId ? { ...q, score, feedback, edited_by_consultant: true } : q),
      )
    } catch {
      // Leave local state
    } finally {
      setSavingIds((prev) => { const next = new Set(prev); next.delete(questionId); return next })
    }
  }

  const questionsByModule = useMemo(() => modules.map((m) => {
    const moduleQuestions = questionBank.filter((q) => q.module_id === m.module_id)
    const scores = localScores.filter((s) => moduleQuestions.some((q) => q.question_id === s.question_id))
    const summary = result.module_summaries.find((ms) => ms.module_id === m.module_id) ?? null
    return { module: m, questions: moduleQuestions, scores, summary }
  }), [modules, questionBank, localScores, result.module_summaries])

  return (
    <div className="flex flex-col h-screen">
      <div className="flex-1 overflow-y-auto px-8 py-8">
        <div className="max-w-2xl mx-auto">
          <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-1">{cohortName}</p>
          <h1 className="font-display text-2xl font-bold text-brand-dark">{result.delegate_name}</h1>
          <p className="font-body text-base text-brand-mid mt-1">{result.organisation}</p>
          <div className="mt-6 mb-8 flex items-baseline gap-2">
            <span className="font-mono text-4xl font-bold text-brand-dark">{localTotal}</span>
            <span className="font-body text-sm text-brand-muted">/ {maxPossible} marks possible</span>
          </div>

          {questionsByModule.map(({ module, questions, scores, summary }) => (
            <div key={module.module_id} className="mb-8">
              <div className="flex items-center gap-3 mb-4">
                <h2 className="font-display text-base font-bold text-brand-dark flex-1">{module.module_name}</h2>
                <span className="font-mono text-sm text-brand-mid">{scores.reduce((s, q) => s + q.score, 0)} / {module.max_marks}</span>
              </div>
              {scores.slice().sort((a, b) => a.question_id.localeCompare(b.question_id, undefined, { numeric: true })).map((qScore) => (
                <QuestionScoreCard
                  key={qScore.question_id}
                  qScore={qScore}
                  question={questions.find((q) => q.question_id === qScore.question_id)}
                  onScoreChange={handleScoreChange}
                  onBlur={handleBlur}
                  saving={savingIds.has(qScore.question_id)}
                />
              ))}
              {summary && (
                <ModuleSummarySection
                  summary={summary}
                  cohortId={cohortId}
                  scoringResultId={result.id}
                  onGenerated={(updated) => onSummaryGenerated(result.id, updated)}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="shrink-0 border-t border-[rgba(20,22,54,0.10)] bg-surface-white px-8 py-4 flex items-center gap-4">
        <button onClick={onPrev} disabled={delegateIndex === 0} className="font-body text-sm font-semibold px-4 py-2 rounded-sm border border-[rgba(20,22,54,0.15)] text-brand-mid hover:bg-surface-lavender transition-colors disabled:opacity-30 disabled:cursor-not-allowed">← Previous</button>
        <p className="flex-1 text-center font-body text-sm text-brand-muted">Delegate {delegateIndex + 1} of {totalDelegates}</p>
        <button onClick={onNext} disabled={delegateIndex === totalDelegates - 1} className="font-body text-sm font-semibold px-4 py-2 rounded-sm border border-[rgba(20,22,54,0.15)] text-brand-mid hover:bg-surface-lavender transition-colors disabled:opacity-30 disabled:cursor-not-allowed">Next →</button>
        <button onClick={() => router.push(`/cohorts/${cohortId}/results/${result.id}/summary`)} className="ml-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-2 rounded-sm hover:bg-accent-lime-hover transition-colors">Generate Summary →</button>
      </div>
    </div>
  )
}

// ── Cognitive: detail panel ───────────────────────────────────────────────

function CognitiveDetailPanel({
  result,
  cohortId,
  cohortName,
  delegateIndex,
  totalDelegates,
  onPrev,
  onNext,
  onFeedbackEdited,
}: {
  result: FeedbackResultWithId
  cohortId: string
  cohortName: string
  delegateIndex: number
  totalDelegates: number
  onPrev: () => void
  onNext: () => void
  onFeedbackEdited: (resultId: string, feedback: string) => void
}) {
  const [saving, setSaving] = useState(false)

  async function handleBlur(resultId: string, feedback: string) {
    setSaving(true)
    try {
      await updateDelegateFeedback(cohortId, resultId, feedback)
      onFeedbackEdited(resultId, feedback)
    } catch {
      // Leave local state
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col h-screen">
      <div className="flex-1 overflow-y-auto px-8 py-8">
        <div className="max-w-2xl mx-auto">
          <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-1">{cohortName}</p>
          <h1 className="font-display text-2xl font-bold text-brand-dark">{result.delegate_name}</h1>
          <p className="font-body text-base text-brand-mid mt-1 mb-8">{result.organisation}</p>

          <DelegateFeedbackCard
            resultId={result.id}
            feedback={result.feedback}
            isEdited={result.edited_by_consultant}
            onBlur={handleBlur}
            saving={saving}
          />
        </div>
      </div>

      <div className="shrink-0 border-t border-[rgba(20,22,54,0.10)] bg-surface-white px-8 py-4 flex items-center gap-4">
        <button onClick={onPrev} disabled={delegateIndex === 0} className="font-body text-sm font-semibold px-4 py-2 rounded-sm border border-[rgba(20,22,54,0.15)] text-brand-mid hover:bg-surface-lavender transition-colors disabled:opacity-30 disabled:cursor-not-allowed">← Previous</button>
        <p className="flex-1 text-center font-body text-sm text-brand-muted">Delegate {delegateIndex + 1} of {totalDelegates}</p>
        <button onClick={onNext} disabled={delegateIndex === totalDelegates - 1} className="font-body text-sm font-semibold px-4 py-2 rounded-sm border border-[rgba(20,22,54,0.15)] text-brand-mid hover:bg-surface-lavender transition-colors disabled:opacity-30 disabled:cursor-not-allowed">Next →</button>
      </div>
    </div>
  )
}

// ── Results page ───────────────────────────────────────────────────────────

export default function ResultsPage() {
  const { user } = useAuth()
  const params = useParams()
  const cohortId = params.cohortId as string
  const router = useRouter()

  const [mode, setMode] = useState<CohortMode | null>(null)
  const [cohortName, setCohortName] = useState('')
  const [questionBank, setQuestionBank] = useState<QuestionBankEntry[]>([])
  const [modules, setModules] = useState<Module[]>([])

  // Classic state
  const [classicResults, setClassicResults] = useState<ScoringResultWithId[]>([])
  const [classicTotals, setClassicTotals] = useState<Record<string, number>>({})

  // Cognitive state
  const [cognitiveResults, setCognitiveResults] = useState<FeedbackResultWithId[]>([])

  const [loading, setLoading] = useState(true)
  const [activeId, setActiveId] = useState<string | null>(null)

  const displayName = user?.displayName ?? 'Consultant'
  const email = user?.email ?? ''

  const loadResults = useCallback(async () => {
    setLoading(true)
    try {
      const cohort = await getCohort(cohortId)
      setCohortName(cohort.cohort_name)
      setMode(cohort.mode ?? 'classic')

      if (cohort.mode === 'cognitive') {
        const results = await getFeedbackResults(cohortId)
        setCognitiveResults(results)
        if (results.length > 0 && !activeId) setActiveId(results[0].id)
      } else {
        const [results] = await Promise.all([getScoringResults(cohortId)])
        setClassicResults(results)
        setQuestionBank(cohort.question_bank)
        setModules(cohort.modules)
        if (results.length > 0 && !activeId) setActiveId(results[0].id)
      }
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cohortId])

  useEffect(() => { loadResults() }, [cohortId])

  // ── Classic handlers ──
  async function handleClassicRename(id: string, newName: string) {
    setClassicResults((prev) => prev.map((r) => r.id === id ? { ...r, delegate_name: newName } : r))
    try { await renameDelegate(cohortId, id, newName) } catch { loadResults() }
  }

  async function handleClassicDelete(id: string) {
    const wasActive = activeId === id
    setClassicResults((prev) => prev.filter((r) => r.id !== id))
    if (wasActive) setActiveId(null)
    try { await deleteDelegate(cohortId, id) } catch { loadResults() }
  }

  // ── Cognitive handlers ──
  async function handleCognitiveRename(id: string, newName: string) {
    setCognitiveResults((prev) => prev.map((r) => r.id === id ? { ...r, delegate_name: newName } : r))
    try { await renameCognitiveDelegate(cohortId, id, newName) } catch { loadResults() }
  }

  async function handleCognitiveDelete(id: string) {
    const wasActive = activeId === id
    setCognitiveResults((prev) => prev.filter((r) => r.id !== id))
    if (wasActive) setActiveId(null)
    try { await deleteCognitiveDelegate(cohortId, id) } catch { loadResults() }
  }

  function handleCognitiveFeedbackEdited(resultId: string, feedback: string) {
    setCognitiveResults((prev) =>
      prev.map((r) => r.id !== resultId ? r : { ...r, feedback, edited_by_consultant: true }),
    )
  }

  const isCognitive = mode === 'cognitive'
  const activeClassicResult = classicResults.find((r) => r.id === activeId) ?? null
  const activeCognitiveResult = cognitiveResults.find((r) => r.id === activeId) ?? null
  const activeIndex = isCognitive
    ? cognitiveResults.findIndex((r) => r.id === activeId)
    : classicResults.findIndex((r) => r.id === activeId)
  const totalResults = isCognitive ? cognitiveResults.length : classicResults.length

  function handlePrev() { if (activeIndex > 0) setActiveId((isCognitive ? cognitiveResults : classicResults)[activeIndex - 1].id) }
  function handleNext() { if (activeIndex < totalResults - 1) setActiveId((isCognitive ? cognitiveResults : classicResults)[activeIndex + 1].id) }

  const emptyMessage = isCognitive ? 'No feedback generated yet' : 'No delegates scored yet'

  return (
    <div className="flex min-h-screen bg-surface-white">
      <Sidebar displayName={displayName} email={email} cohortId={cohortId} />

      {/* Delegate list */}
      {isCognitive ? (
        <CognitiveDelegateListPanel
          results={cognitiveResults}
          loading={loading}
          activeId={activeId}
          onSelect={setActiveId}
          onRename={handleCognitiveRename}
          onDelete={handleCognitiveDelete}
        />
      ) : (
        <ClassicDelegateListPanel
          results={classicResults}
          loading={loading}
          activeId={activeId}
          onSelect={setActiveId}
          localTotals={classicTotals}
          onRename={handleClassicRename}
          onDelete={handleClassicDelete}
        />
      )}

      {/* Detail panel */}
      <main className="flex-1 overflow-hidden bg-surface-white">
        {isCognitive ? (
          activeCognitiveResult ? (
            <CognitiveDetailPanel
              key={activeCognitiveResult.id}
              result={activeCognitiveResult}
              cohortId={cohortId}
              cohortName={cohortName}
              delegateIndex={activeIndex}
              totalDelegates={totalResults}
              onPrev={handlePrev}
              onNext={handleNext}
              onFeedbackEdited={handleCognitiveFeedbackEdited}
            />
          ) : !loading ? (
            <EmptyDetailState message={emptyMessage} onUpload={() => router.push(`/cohorts/${cohortId}/upload`)} />
          ) : null
        ) : (
          activeClassicResult ? (
            <ClassicDetailPanel
              key={activeClassicResult.id}
              result={activeClassicResult}
              cohortId={cohortId}
              questionBank={questionBank}
              modules={modules}
              cohortName={cohortName}
              delegateIndex={activeIndex}
              totalDelegates={totalResults}
              onPrev={handlePrev}
              onNext={handleNext}
              onScoreChange={(resultId, _qId, newTotal) => setClassicTotals((prev) => ({ ...prev, [resultId]: newTotal }))}
              onSummaryGenerated={(resultId, updated) =>
                setClassicResults((prev) => prev.map((r) => r.id !== resultId ? r : {
                  ...r,
                  module_summaries: r.module_summaries.map((ms) => ms.module_id === updated.module_id ? updated : ms),
                }))
              }
            />
          ) : !loading ? (
            <EmptyDetailState message={emptyMessage} onUpload={() => router.push(`/cohorts/${cohortId}/upload`)} />
          ) : null
        )}
      </main>
    </div>
  )
}

function EmptyDetailState({ message, onUpload }: { message: string; onUpload: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center pt-16">
      <p className="font-display text-xl font-bold text-brand-dark">{message}</p>
      <p className="font-body text-base text-brand-muted mt-2 max-w-xs">
        Upload delegate response documents to begin.
      </p>
      <button
        onClick={onUpload}
        className="mt-6 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
      >
        Upload responses →
      </button>
    </div>
  )
}

// ── Icons ──────────────────────────────────────────────────────────────────

function DotsIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <circle cx="7" cy="2.5" r="1.2" fill="currentColor" />
      <circle cx="7" cy="7"   r="1.2" fill="currentColor" />
      <circle cx="7" cy="11.5" r="1.2" fill="currentColor" />
    </svg>
  )
}

function SearchIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="absolute left-2.5 top-1/2 -translate-y-1/2 text-brand-muted pointer-events-none">
      <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9.5 9.5 12 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function ResultsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="10" width="3" height="4" rx="0.75" fill="currentColor" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.75" fill="currentColor" />
      <rect x="11" y="2" width="3" height="12" rx="0.75" fill="currentColor" />
    </svg>
  )
}

function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="9" y="1" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="1" y="9" width="6" height="6" rx="1.5" fill="currentColor" />
      <rect x="9" y="9" width="6" height="6" rx="1.5" fill="currentColor" />
    </svg>
  )
}

function ToneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 4h12M2 8h8M2 12h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function SignOutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 2H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 10.5 13 8l-2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 8H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
