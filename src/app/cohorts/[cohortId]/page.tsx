'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'
import { getCohort } from '@/actions/manageCohort'
import type { Cohort, CohortStatus } from '@/types'

type CohortWithId = Cohort & { id: string }

// ── Status badge ───────────────────────────────────────────────────────────

const STATUS_LABEL: Record<CohortStatus, string> = {
  setup: 'Setup',
  tone: 'Tone',
  ready: 'Ready',
  active: 'Active',
}

const STATUS_STYLE: Record<CohortStatus, string> = {
  setup: 'bg-[rgba(143,138,176,0.15)] text-[#8F8AB0]',
  tone: 'bg-warning-bg text-warning-text',
  ready: 'bg-info-bg text-info-text',
  active: 'bg-[rgba(172,254,0,0.15)] text-[#3A5A00]',
}

function StatusBadge({ status }: { status: CohortStatus }) {
  return (
    <span
      className={[
        'font-body text-xs font-medium uppercase tracking-wider px-2 py-1 rounded-[6px]',
        STATUS_STYLE[status],
      ].join(' ')}
    >
      {STATUS_LABEL[status]}
    </span>
  )
}

// ── Setup resume destination ───────────────────────────────────────────────

function setupHref(cohortId: string, status: CohortStatus): string | null {
  if (status === 'setup') return `/cohorts/${cohortId}/setup/step1`
  if (status === 'tone')  return `/cohorts/${cohortId}/setup/step2`
  if (status === 'ready') return `/cohorts/${cohortId}/setup/step3`
  return null
}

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
          className="flex items-center gap-2 pl-7 pr-3 py-1.5 rounded-sm text-brand-muted font-body text-xs hover:bg-brand-mid hover:text-white transition-colors"
        >
          <span className="scale-75 shrink-0"><ResultsIcon /></span>
          results
        </a>
        <a
          href={`/cohorts/${cohortId}/tone`}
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
        <button onClick={handleSignOut} aria-label="Sign out" className="shrink-0 text-brand-muted hover:text-white transition-colors">
          <SignOutIcon />
        </button>
      </div>
    </aside>
  )
}

// ── Action card ────────────────────────────────────────────────────────────

function ActionCard({
  title,
  description,
  href,
  icon,
}: {
  title: string
  description: string
  href: string
  icon: React.ReactNode
}) {
  const router = useRouter()
  return (
    <button
      onClick={() => router.push(href)}
      className="flex items-start gap-4 p-5 rounded-sm border border-[rgba(20,22,54,0.10)] bg-surface-white hover:bg-surface-lavender hover:border-[rgba(20,22,54,0.18)] hover:shadow-sm transition-all duration-150 text-left w-full group"
    >
      <div className="w-10 h-10 rounded-sm bg-surface-lavender group-hover:bg-surface-white flex items-center justify-center shrink-0 transition-colors text-brand-mid">
        {icon}
      </div>
      <div>
        <p className="font-body text-sm font-semibold text-brand-dark">{title}</p>
        <p className="font-body text-xs text-brand-muted mt-0.5">{description}</p>
      </div>
      <span className="ml-auto font-body text-sm text-brand-muted group-hover:text-brand-dark transition-colors shrink-0 self-center">→</span>
    </button>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function CohortOverviewPage() {
  const { user } = useAuth()
  const params = useParams()
  const router = useRouter()
  const cohortId = params.cohortId as string

  const [cohort, setCohort] = useState<CohortWithId | null>(null)
  const [loading, setLoading] = useState(true)

  const displayName = user?.displayName ?? 'Consultant'
  const email = user?.email ?? ''

  useEffect(() => {
    getCohort(cohortId)
      .then(setCohort)
      .catch(() => router.push('/dashboard'))
      .finally(() => setLoading(false))
  }, [cohortId, router])

  const resumeHref = cohort ? setupHref(cohortId, cohort.status) : null

  const lastUpdated = cohort?.last_updated
    ? new Date(cohort.last_updated.seconds * 1000).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

  if (loading) {
    return (
      <div className="flex min-h-screen bg-surface-white">
        <Sidebar displayName={displayName} email={email} cohortId={cohortId} />
        <main className="flex-1 flex items-center justify-center">
          <span className="inline-block w-5 h-5 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
        </main>
      </div>
    )
  }

  if (!cohort) return null

  return (
    <div className="flex min-h-screen bg-surface-white">
      <Sidebar displayName={displayName} email={email} cohortId={cohortId} />

      <main className="flex-1 overflow-y-auto px-8 py-10">
        <div className="max-w-2xl mx-auto">

          {/* Breadcrumb */}
          <p className="font-body text-xs text-brand-muted mb-4">
            <a href="/dashboard" className="hover:text-brand-dark transition-colors">dashboard</a>
            {' / '}
            <span className="text-brand-dark">{cohort.cohort_name}</span>
          </p>

          {/* Header */}
          <div className="flex items-start gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <h1 className="font-display text-3xl font-bold text-brand-dark leading-tight">
                {cohort.cohort_name}
              </h1>
            </div>
            <StatusBadge status={cohort.status} />
          </div>

          {/* Stats row */}
          <div className="mt-5 flex items-center gap-6 flex-wrap">
            <div>
              <p className="font-body text-xs uppercase tracking-wider text-brand-muted">
                Delegates scored
              </p>
              <p className="font-mono text-2xl font-bold text-brand-dark mt-0.5">
                {cohort.total_delegates}
              </p>
            </div>
            <div className="w-px h-8 bg-[rgba(20,22,54,0.10)] shrink-0" />
            <div>
              <p className="font-body text-xs uppercase tracking-wider text-brand-muted">
                Last updated
              </p>
              <p className="font-body text-sm font-medium text-brand-dark mt-0.5">
                {lastUpdated}
              </p>
            </div>
            {cohort.modules.length > 0 && (
              <>
                <div className="w-px h-8 bg-[rgba(20,22,54,0.10)] shrink-0" />
                <div>
                  <p className="font-body text-xs uppercase tracking-wider text-brand-muted">
                    Modules
                  </p>
                  <p className="font-body text-sm font-medium text-brand-dark mt-0.5">
                    {cohort.modules.length}
                  </p>
                </div>
              </>
            )}
            {cohort.question_bank.length > 0 && (
              <>
                <div className="w-px h-8 bg-[rgba(20,22,54,0.10)] shrink-0" />
                <div>
                  <p className="font-body text-xs uppercase tracking-wider text-brand-muted">
                    Sub-questions
                  </p>
                  <p className="font-body text-sm font-medium text-brand-dark mt-0.5">
                    {cohort.question_bank.length}
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Resume setup banner — shown when not yet active */}
          {resumeHref && (
            <div className="mt-8 flex items-center justify-between gap-4 px-5 py-4 rounded-sm bg-surface-lavender border border-[rgba(20,22,54,0.10)]">
              <div>
                <p className="font-body text-sm font-semibold text-brand-dark">
                  Setup not complete
                </p>
                <p className="font-body text-xs text-brand-muted mt-0.5">
                  Finish configuring this cohort before uploading delegate responses.
                </p>
              </div>
              <button
                onClick={() => router.push(resumeHref)}
                className="shrink-0 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-4 py-2 rounded-sm hover:bg-accent-lime-hover transition-colors"
              >
                Resume Setup →
              </button>
            </div>
          )}

          {/* Action cards */}
          <div className="mt-8 flex flex-col gap-3">
            <ActionCard
              title="Upload Responses"
              description="Upload delegate response PDFs to score"
              href={`/cohorts/${cohortId}/upload`}
              icon={<UploadIcon />}
            />
            <ActionCard
              title="View Results"
              description="Review scores and feedback for all delegates"
              href={`/cohorts/${cohortId}/results`}
              icon={<ResultsIcon />}
            />
            <ActionCard
              title="Manage Tone Files"
              description="Upload examples to personalise the AI's feedback voice"
              href={`/cohorts/${cohortId}/tone`}
              icon={<ToneIcon />}
            />
          </div>

        </div>
      </main>
    </div>
  )
}

// ── Icons ──────────────────────────────────────────────────────────────────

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

function ResultsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="10" width="3" height="4" rx="0.75" fill="currentColor" />
      <rect x="6.5" y="6" width="3" height="8" rx="0.75" fill="currentColor" />
      <rect x="11" y="2" width="3" height="12" rx="0.75" fill="currentColor" />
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

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M14 10v2.667A1.333 1.333 0 0 1 12.667 14H3.333A1.333 1.333 0 0 1 2 12.667V10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="11.333 5.333 8 2 4.667 5.333" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="8" y1="2" x2="8" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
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
