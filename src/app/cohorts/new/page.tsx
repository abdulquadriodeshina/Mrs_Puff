'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createCohort } from '@/actions/manageCohort'
import type { CohortMode } from '@/types'

export default function NewCohortPage() {
  const router = useRouter()
  const [cohortName, setCohortName] = useState('')
  const [mode, setMode] = useState<CohortMode>('classic')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = cohortName.trim().length > 0 && !loading

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!canSubmit) return
    setLoading(true)
    setError(null)
    try {
      const cohortId = await createCohort(cohortName.trim(), mode)
      router.push(`/cohorts/${cohortId}/setup/step1`)
    } catch {
      setError('Could not create cohort — please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-surface-white flex flex-col">
      {/* Thin header */}
      <header className="h-[52px] bg-brand-dark flex items-center justify-between px-4 shrink-0">
        <p className="font-display text-lg font-bold text-white">AutoGrade AI</p>
        <button
          onClick={() => router.push('/dashboard')}
          className="font-body text-sm font-medium text-brand-subtle hover:text-white transition-colors"
        >
          ← Exit
        </button>
      </header>

      {/* Content */}
      <div className="flex-1 flex items-start justify-center px-4 pt-10">
        <div className="w-full max-w-[680px]">
          <h1 className="font-display text-3xl font-bold text-brand-dark mb-2">
            New cohort
          </h1>
          <p className="font-body text-base text-brand-mid mb-8">
            Enter the cohort name and select the assessment type.
          </p>

          <form onSubmit={handleSubmit} noValidate>
            <label htmlFor="cohort-name" className="block font-body text-sm font-medium text-brand-dark mb-2">
              Cohort name <span className="text-accent-red">*</span>
            </label>
            <input
              id="cohort-name"
              type="text"
              value={cohortName}
              onChange={(e) => setCohortName(e.target.value)}
              placeholder="e.g. P&O Cruises — BeSci Masterclass 2025"
              disabled={loading}
              className="w-full bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm px-3 py-[10px] font-body text-base text-brand-dark placeholder:text-brand-muted focus:outline-none focus:border-accent-lime focus:ring-2 focus:ring-[rgba(172,254,0,0.20)] disabled:bg-surface-subtle disabled:opacity-40 transition-colors"
            />

            {/* Mode picker */}
            <p className="block font-body text-sm font-medium text-brand-dark mt-6 mb-3">
              Assessment type <span className="text-accent-red">*</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <ModeCard
                selected={mode === 'classic'}
                onSelect={() => setMode('classic')}
                title="Classic academy"
                description="Questions with marks and rubrics. Delegates receive a score plus written feedback per question."
                icon={<ClassicIcon />}
                disabled={loading}
              />
              <ModeCard
                selected={mode === 'cognitive'}
                onSelect={() => setMode('cognitive')}
                title="Cognitive challenge"
                description="Feedback only — no marks. Upload a feedback guide with example questions and responses."
                icon={<CognitiveIcon />}
                disabled={loading}
              />
            </div>

            {error && (
              <p className="mt-4 font-body text-xs text-error-text">{error}</p>
            )}

            <div className="mt-8 flex justify-end">
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:bg-surface-subtle disabled:text-brand-muted disabled:border disabled:border-[rgba(20,22,54,0.10)] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
              >
                {loading ? (
                  <>
                    <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                    Creating…
                  </>
                ) : (
                  'Create Cohort →'
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}

// ── Mode card ──────────────────────────────────────────────────────────────

function ModeCard({
  selected,
  onSelect,
  title,
  description,
  icon,
  disabled,
}: {
  selected: boolean
  onSelect: () => void
  title: string
  description: string
  icon: React.ReactNode
  disabled: boolean
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={[
        'text-left px-4 py-4 rounded-sm border transition-all duration-150',
        selected
          ? 'border-accent-lime bg-[rgba(172,254,0,0.06)] ring-2 ring-[rgba(172,254,0,0.25)]'
          : 'border-[rgba(20,22,54,0.10)] bg-surface-white hover:border-[rgba(20,22,54,0.20)]',
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
      ].join(' ')}
    >
      <div className="flex items-start gap-3">
        <div className={`shrink-0 mt-0.5 ${selected ? 'text-accent-lime' : 'text-brand-muted'}`}>
          {icon}
        </div>
        <div>
          <p className="font-body text-sm font-semibold text-brand-dark">{title}</p>
          <p className="font-body text-xs text-brand-muted mt-1 leading-relaxed">{description}</p>
        </div>
      </div>
    </button>
  )
}

// ── Icons ──────────────────────────────────────────────────────────────────

function ClassicIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5.5 9l2.5 2.5 4.5-4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CognitiveIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M4 5h10M4 8.5h7M4 12h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
