'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'
import FileUploadZone from '@/components/FileUploadZone'
import FilePill from '@/components/FilePill'
import type { FileEntry } from '@/components/FileUploadZone'
import type { FilePillStatus } from '@/components/FilePill'
import { storeDelegateResponses } from '@/actions/storeDelegateResponses'
import { scoreDelegate } from '@/actions/scoreDelegate'
import { generateDelegateFeedback } from '@/actions/generateDelegateFeedback'
import { getCohort } from '@/actions/manageCohort'
import type { CohortMode } from '@/types'

type Phase = 'idle' | 'selected' | 'uploading' | 'scoring' | 'complete'

type SummaryData = {
  newDelegates: Array<{ name: string; responseId: string; filename: string }>
  skippedFiles: string[]
  failedFiles: Array<{ filename: string; error: string }>
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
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
      <div className="pb-6 border-b border-[rgba(255,255,255,0.12)]">
        <p className="font-display text-lg font-bold text-white leading-tight">AutoGrade AI</p>
        <p className="font-body text-xs text-brand-muted mt-0.5">by Cowry</p>
      </div>
      <nav className="mt-6 flex-1">
        <p className="font-body text-xs uppercase tracking-wider text-brand-muted mb-2">workspace</p>
        <a
          href="/dashboard"
          className="flex items-center gap-3 px-3 py-2 rounded-sm text-brand-subtle font-body text-sm font-medium hover:bg-brand-mid hover:text-white transition-colors"
        >
          <GridIcon />
          dashboard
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

// ── Upload page ────────────────────────────────────────────────────────────

export default function UploadPage() {
  const { user } = useAuth()
  const params = useParams()
  const cohortId = params.cohortId as string
  const router = useRouter()

  const [phase, setPhase] = useState<Phase>('idle')
  const [fileEntries, setFileEntries] = useState<FileEntry[]>([])
  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [scoringProgress, setScoringProgress] = useState({ current: 0, total: 0 })
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [cohortMode, setCohortMode] = useState<CohortMode>('classic')

  useEffect(() => {
    getCohort(cohortId).then((c) => setCohortMode(c.mode ?? 'classic')).catch(() => {})
  }, [cohortId])

  const handleFilesSelected = useCallback((files: File[]) => {
    setPhase('selected')
    setUploadError(null)
    setFileEntries(files.map((f) => ({ file: f, status: 'queued' as FilePillStatus })))
  }, [])

  const handleFilesAdded = useCallback((files: File[]) => {
    setFileEntries((prev) => {
      const existingNames = new Set(prev.map((e) => e.file.name))
      const newEntries = files
        .filter((f) => !existingNames.has(f.name))
        .map((f) => ({ file: f, status: 'queued' as FilePillStatus }))
      return [...prev, ...newEntries]
    })
  }, [])

  const handleRemove = useCallback((index: number) => {
    setFileEntries((prev) => {
      const next = prev.filter((_, i) => i !== index)
      if (next.length === 0) setPhase('idle')
      return next
    })
  }, [])

  async function handleUpload() {
    if (fileEntries.length === 0) return
    setUploadError(null)
    setPhase('uploading')
    setFileEntries((prev) => prev.map((e) => ({ ...e, status: 'uploading' as FilePillStatus })))

    let result: Awaited<ReturnType<typeof storeDelegateResponses>>

    try {
      const filesWithBase64 = await Promise.all(
        fileEntries.map(async ({ file }) => ({
          base64: await fileToBase64(file),
          filename: file.name,
          mimeType: file.type || 'application/pdf',
        })),
      )
      result = await storeDelegateResponses(cohortId, filesWithBase64)
    } catch {
      setUploadError('Upload failed — please try again.')
      setPhase('selected')
      setFileEntries((prev) => prev.map((e) => ({ ...e, status: 'queued' as FilePillStatus })))
      return
    }

    // Update per-file pill status based on results
    const failedMap = new Map(result.failed_files.map((f) => [f.filename, f.error]))
    const skippedSet = new Set(result.skipped_files)
    const newSet = new Set(result.new_delegates.map((d) => d.filename))

    setFileEntries((prev) =>
      prev.map((e) => {
        if (failedMap.has(e.file.name)) {
          return { ...e, status: 'failed' as FilePillStatus, errorMessage: failedMap.get(e.file.name) }
        }
        if (skippedSet.has(e.file.name) || newSet.has(e.file.name)) {
          return { ...e, status: 'success' as FilePillStatus }
        }
        return e
      }),
    )

    setSummary({
      newDelegates: result.new_delegates,
      skippedFiles: result.skipped_files,
      failedFiles: result.failed_files,
    })

    // Score each new delegate sequentially so we can show live progress
    if (result.new_delegates.length > 0) {
      setPhase('scoring')
      setScoringProgress({ current: 0, total: result.new_delegates.length })

      for (let i = 0; i < result.new_delegates.length; i++) {
        setScoringProgress({ current: i + 1, total: result.new_delegates.length })
        try {
          if (cohortMode === 'cognitive') {
            await generateDelegateFeedback(result.new_delegates[i].responseId, cohortId)
          } else {
            await scoreDelegate(result.new_delegates[i].responseId, cohortId)
          }
        } catch {
          // Non-blocking — a single delegate failure doesn't stop the batch
        }
      }
    }

    setPhase('complete')
  }

  // Zone status only applies during idle/selected/uploading
  const zoneStatus: 'idle' | 'selected' | 'uploading' =
    phase === 'uploading' ? 'uploading' : phase === 'selected' ? 'selected' : 'idle'

  const displayName = user?.displayName ?? 'Consultant'
  const email = user?.email ?? ''

  return (
    <div className="flex min-h-screen bg-surface-white">
      <Sidebar displayName={displayName} email={email} />

      <main className="flex-1 px-8 py-6">
        {/* Back link */}
        <a
          href={`/cohorts/${cohortId}`}
          className="inline-flex items-center gap-1 font-body text-sm text-brand-muted hover:text-brand-dark transition-colors mb-6"
        >
          ← Back to cohort
        </a>

        <h1 className="font-display text-2xl font-bold text-brand-dark mb-2">
          Upload delegate responses
        </h1>
        <p className="font-body text-base text-brand-mid mb-8">
          Upload PDF response documents — one per delegate. The AI will extract answers and{' '}
          {cohortMode === 'cognitive' ? 'generate feedback for' : 'score'} each response automatically.
          Files already uploaded will be skipped.
        </p>

        <div className="max-w-[640px]">
          {/* ── File selection & upload zone ── */}
          {(phase === 'idle' || phase === 'selected' || phase === 'uploading') && (
            <>
              <FileUploadZone
                accept={['.pdf', '.docx', '.txt']}
                multiple
                maxFiles={50}
                status={zoneStatus}
                selectedFiles={fileEntries}
                onFilesSelected={handleFilesSelected}
                onFilesAdded={handleFilesAdded}
                onFileRemove={phase === 'selected' ? handleRemove : undefined}
                onReset={() => {
                  setPhase('idle')
                  setFileEntries([])
                  setUploadError(null)
                }}
              />

              {uploadError && (
                <p className="mt-2 font-body text-sm text-error-text">{uploadError}</p>
              )}

              {phase === 'selected' && (
                <div className="mt-4 flex justify-end">
                  <button
                    onClick={handleUpload}
                    className="bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
                  >
                    {cohortMode === 'cognitive' ? 'Upload and generate feedback →' : 'Upload and score delegates →'}
                  </button>
                </div>
              )}
            </>
          )}

          {/* ── Per-file result list (scoring and complete phases) ── */}
          {(phase === 'scoring' || phase === 'complete') && fileEntries.length > 0 && (
            <div
              className="flex flex-col gap-3 overflow-y-auto"
              style={{ maxHeight: fileEntries.length > 6 ? '300px' : undefined }}
            >
              {fileEntries.map((entry, i) => (
                <FilePill
                  key={`${entry.file.name}-${i}`}
                  filename={entry.file.name}
                  fileSize={entry.file.size}
                  status={entry.status}
                  errorMessage={entry.errorMessage}
                />
              ))}
            </div>
          )}

          {/* ── Scoring progress bar ── */}
          {phase === 'scoring' && (
            <div className="mt-6">
              <p className="font-body text-sm text-brand-mid mb-2">
                {cohortMode === 'cognitive' ? 'Generating feedback for' : 'Scoring'} delegate {scoringProgress.current} of {scoringProgress.total}…
              </p>
              <div className="w-full h-1.5 bg-surface-lavender rounded-full overflow-hidden">
                <div
                  className="h-full bg-accent-lime rounded-full transition-[width] duration-300 ease-out"
                  style={{
                    width: `${
                      scoringProgress.total > 0
                        ? (scoringProgress.current / scoringProgress.total) * 100
                        : 0
                    }%`,
                    boxShadow: '0 0 8px rgba(172,254,0,0.50)',
                  }}
                />
              </div>
            </div>
          )}

          {/* ── Batch summary banner ── */}
          {phase === 'complete' && summary && (
            <div className="mt-6">
              <div className="bg-brand-dark rounded-md px-6 py-4 flex flex-wrap items-center gap-6">
                <span className="font-body text-sm font-semibold text-accent-lime">
                  ✓ {summary.newDelegates.length} added and {cohortMode === 'cognitive' ? 'feedback generated' : 'scored'}
                </span>

                {summary.skippedFiles.length > 0 && (
                  <span className="font-body text-sm text-brand-muted">
                    ⊘ {summary.skippedFiles.length} skipped
                  </span>
                )}

                {summary.failedFiles.length > 0 && (
                  <span className="font-body text-sm font-semibold text-accent-red">
                    ✕ {summary.failedFiles.length} failed
                  </span>
                )}

                <button
                  onClick={() => router.push(`/cohorts/${cohortId}/results`)}
                  className="ml-auto bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
                >
                  Go to Results →
                </button>
              </div>

              {/* Failed files detail */}
              {summary.failedFiles.length > 0 && (
                <div className="mt-3 flex flex-col gap-2">
                  {summary.failedFiles.map((f, i) => (
                    <div
                      key={i}
                      className="bg-error-bg border border-[rgba(20,22,54,0.10)] border-l-[3px] border-l-accent-red rounded-sm px-4 py-3"
                    >
                      <p className="font-body text-sm font-medium text-brand-dark truncate">
                        {f.filename}
                      </p>
                      <p className="font-body text-xs text-error-text mt-1">{f.error}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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

function SignOutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M6 2H3a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 10.5 13 8l-2.5-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13 8H6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
