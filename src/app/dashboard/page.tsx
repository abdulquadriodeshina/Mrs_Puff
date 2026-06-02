'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'
import { getCohorts, renameCohort, deleteCohort } from '@/actions/manageCohort'
import CohortCard from '@/components/CohortCard'
import type { Cohort, CohortStatus } from '@/types'

type CohortWithId = Cohort & { id: string }

function cohortRoute(id: string, _status: CohortStatus): string {
  return `/cohorts/${id}`
}

// ── Sidebar ────────────────────────────────────────────────────────────────

function Sidebar({ displayName, email }: { displayName: string; email: string }) {
  const router = useRouter()
  const initials = displayName.trim().charAt(0).toUpperCase() || '?'

  async function handleSignOut() {
    await signOut(auth)
    document.cookie = 'session=; path=/; max-age=0'
    router.push('/login')
  }

  return (
    <aside className="w-60 shrink-0 h-screen sticky top-0 bg-brand-dark border-r border-[rgba(255,255,255,0.12)] flex flex-col px-4 py-4">
      {/* Wordmark */}
      <div className="pb-6 border-b border-[rgba(255,255,255,0.12)]">
        <p className="font-display text-lg font-bold text-white leading-tight">AutoGrade AI</p>
        <p className="font-body text-xs text-brand-muted mt-0.5">by Cowry</p>
      </div>

      {/* Nav */}
      <nav className="mt-6 flex-1 flex flex-col gap-1">
        <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-2">workspace</p>
        <a
          href="/dashboard"
          className="flex items-center gap-3 px-3 py-2 rounded-sm bg-brand-mid text-white font-body text-sm font-medium"
        >
          <GridIcon />
          dashboard
        </a>
        <a
          href="/tone"
          className="flex items-center gap-3 px-3 py-2 rounded-sm text-brand-subtle font-body text-sm font-medium hover:bg-brand-mid hover:text-white transition-colors"
        >
          <ToneIcon />
          tone files
        </a>
      </nav>

      {/* User section */}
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

// ── Empty state ────────────────────────────────────────────────────────────

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex flex-col items-center pt-16">
      <div className="w-12 h-12 text-brand-subtle mb-4">
        <EmptyIcon />
      </div>
      <h2 className="font-display text-xl font-bold text-brand-dark">No cohorts yet</h2>
      <p className="font-body text-base text-brand-muted mt-2 text-center max-w-xs">
        Create your first cohort to start scoring delegate assessments.
      </p>
      <button
        onClick={onNew}
        className="mt-6 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
      >
        Create your first cohort
      </button>
    </div>
  )
}

// ── Dashboard page ─────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()

  const [cohorts, setCohorts] = useState<CohortWithId[]>([])
  const [fetching, setFetching] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadCohorts = useCallback(async () => {
    setFetching(true)
    setError(null)
    try {
      const data = await getCohorts()
      setCohorts(data)
    } catch {
      setError('Could not load cohorts — please refresh the page.')
    } finally {
      setFetching(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [authLoading, user, router])

  useEffect(() => {
    if (!authLoading && user) loadCohorts()
  }, [authLoading, user, loadCohorts])

  async function handleRename(id: string, newName: string) {
    // Optimistic update
    setCohorts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, cohort_name: newName } : c))
    )
    try {
      await renameCohort(id, newName)
    } catch {
      setError('Rename failed — please try again.')
      loadCohorts()
    }
  }

  async function handleDelete(id: string) {
    setCohorts((prev) => prev.filter((c) => c.id !== id))
    try {
      await deleteCohort(id)
    } catch {
      setError('Delete failed — please try again.')
      loadCohorts()
    }
  }

  if (authLoading || !user) return null

  const displayName = user.displayName ?? 'Consultant'
  const email = user.email ?? ''

  return (
    <div className="flex min-h-screen bg-surface-white">
      <Sidebar displayName={displayName} email={email} />

      <main className="flex-1 overflow-y-auto px-8 py-10">
        <div className="max-w-2xl mx-auto">
        {/* Header row */}
        <div className="flex items-center justify-between mb-8">
          <h1 className="font-display text-2xl font-bold text-brand-dark">Your Cohorts</h1>
          <button
            onClick={() => router.push('/cohorts/new')}
            className="bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
          >
            + New Cohort
          </button>
        </div>

        {error && (
          <p className="font-body text-sm text-error-text mb-4">{error}</p>
        )}

        {fetching ? (
          <div className="flex items-center gap-2 text-brand-muted font-body text-sm pt-8">
            <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
            Loading cohorts…
          </div>
        ) : cohorts.length === 0 ? (
          <EmptyState onNew={() => router.push('/cohorts/new')} />
        ) : (
          <div className="flex flex-col gap-4">
            {cohorts.map((cohort) => (
              <CohortCard
                key={cohort.id}
                id={cohort.id}
                cohortName={cohort.cohort_name}
                mode={cohort.mode}
                status={cohort.status}
                delegateCount={cohort.total_delegates}
                lastUpdated={cohort.last_updated}
                onClick={(id) => router.push(cohortRoute(id, cohort.status))}
                onRename={handleRename}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
        </div>
      </main>
    </div>
  )
}

// ── Icons ──────────────────────────────────────────────────────────────────

function ToneIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 4h12M2 8h8M2 12h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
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

function SignOutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 2H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 10.5 13 8l-2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 8H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="6" y="10" width="36" height="28" rx="4" stroke="currentColor" strokeWidth="2" />
      <path d="M6 18h36" stroke="currentColor" strokeWidth="2" />
      <path d="M14 26h8M14 32h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
