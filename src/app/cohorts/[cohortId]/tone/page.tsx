'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { signOut } from 'firebase/auth'
import { auth } from '@/lib/firebase'
import { useAuth } from '@/hooks/useAuth'
import { getToneFiles, uploadToneFile, deleteToneFile } from '@/actions/manageToneReferences'
import FileUploadZone, { type FileEntry } from '@/components/FileUploadZone'
import type { ToneReference } from '@/types'

type ToneFile = ToneReference & { id: string }

const ACCEPTED = ['.pdf', '.docx']
const ACCEPT_MIME = 'application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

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
        {cohortId && (
          <a
            href={`/cohorts/${cohortId}/results`}
            className="flex items-center gap-2 pl-7 pr-3 py-1.5 rounded-sm text-brand-muted font-body text-xs hover:bg-brand-mid hover:text-white transition-colors"
          >
            <span className="scale-75 shrink-0"><ResultsIcon /></span>
            results
          </a>
        )}
        <a
          href={cohortId ? `/cohorts/${cohortId}/tone` : '#'}
          className="flex items-center gap-3 px-3 py-2 rounded-sm bg-brand-mid text-white font-body text-sm font-medium"
          aria-current="page"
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

// ── File list row ──────────────────────────────────────────────────────────

function ToneFileRow({
  file,
  onDelete,
  deleting,
}: {
  file: ToneFile
  onDelete: (id: string) => void
  deleting: boolean
}) {
  const uploadedAt = file.uploaded_at
    ? new Date(file.uploaded_at.seconds * 1000).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—'

  return (
    <div className="flex items-center gap-4 px-4 py-3 rounded-sm bg-surface-white border border-[rgba(20,22,54,0.10)] group">
      <DocumentIcon />
      <div className="flex-1 min-w-0">
        <p className="font-body text-sm font-medium text-brand-dark truncate">{file.filename}</p>
        <p className="font-body text-xs text-brand-muted mt-0.5">Uploaded {uploadedAt}</p>
      </div>
      <button
        onClick={() => onDelete(file.id)}
        disabled={deleting}
        aria-label={`Delete ${file.filename}`}
        className="shrink-0 text-brand-muted hover:text-accent-red transition-colors disabled:opacity-40"
      >
        {deleting ? (
          <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
        ) : (
          <TrashIcon />
        )}
      </button>
    </div>
  )
}

// ── fileToBase64 ───────────────────────────────────────────────────────────

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.split(',')[1])
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function TonePage() {
  const { user } = useAuth()
  const params = useParams()
  const cohortId = (params.cohortId as string) ?? ''

  const [toneFiles, setToneFiles] = useState<ToneFile[]>([])
  const [loadingFiles, setLoadingFiles] = useState(true)

  // Upload zone state
  const [zoneStatus, setZoneStatus] = useState<'idle' | 'selected' | 'uploading' | 'success' | 'error'>('idle')
  const [selectedFiles, setSelectedFiles] = useState<FileEntry[]>([])
  const [uploadError, setUploadError] = useState('')

  // Per-file delete tracking
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())

  const displayName = user?.displayName ?? 'Consultant'
  const email = user?.email ?? ''

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true)
    try {
      const files = await getToneFiles()
      setToneFiles(files)
    } catch {
      // Silently fail — list will stay empty
    } finally {
      setLoadingFiles(false)
    }
  }, [])

  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  function handleFilesSelected(files: File[]) {
    setSelectedFiles(files.map((f) => ({ file: f, status: 'queued' as const })))
    setZoneStatus('selected')
    setUploadError('')
  }

  function handleRemoveFile(index: number) {
    const next = selectedFiles.filter((_, i) => i !== index)
    setSelectedFiles(next)
    if (next.length === 0) setZoneStatus('idle')
  }

  async function handleUpload() {
    if (selectedFiles.length === 0) return
    setZoneStatus('uploading')

    // Mark all as uploading
    setSelectedFiles((prev) => prev.map((f) => ({ ...f, status: 'uploading' as const })))

    let anyFailed = false

    const updated = await Promise.all(
      selectedFiles.map(async (entry) => {
        try {
          const base64 = await fileToBase64(entry.file)
          await uploadToneFile(base64, entry.file.name, entry.file.type)
          return { ...entry, status: 'success' as const }
        } catch {
          anyFailed = true
          return { ...entry, status: 'failed' as const, errorMessage: 'Upload failed — please try again.' }
        }
      }),
    )

    setSelectedFiles(updated)

    if (anyFailed) {
      setZoneStatus('error')
    } else {
      setZoneStatus('success')
      // Reload file list, then reset zone after short delay
      await loadFiles()
      setTimeout(() => {
        setZoneStatus('idle')
        setSelectedFiles([])
      }, 1500)
    }
  }

  async function handleDelete(id: string) {
    setDeletingIds((prev) => new Set(prev).add(id))
    try {
      await deleteToneFile(id)
      setToneFiles((prev) => prev.filter((f) => f.id !== id))
    } catch {
      // Silently fail — file stays in list
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  const activeLabel =
    toneFiles.length > 0
      ? `${toneFiles.length} personal file${toneFiles.length === 1 ? '' : 's'}`
      : 'Cowry house style'

  return (
    <div className="flex min-h-screen bg-surface-white">
      <Sidebar displayName={displayName} email={email} cohortId={cohortId} />

      <main className="flex-1 overflow-y-auto px-8 py-10">
        <div className="max-w-2xl mx-auto">

          {/* Page title */}
          <h1 className="font-display text-2xl font-bold text-brand-dark">Tone files</h1>
          <p className="font-body text-base text-brand-mid mt-2 leading-relaxed max-w-lg">
            These files teach the AI to write feedback in your voice. Upload examples of feedback
            you have written in the past.
          </p>

          {/* Active status indicator */}
          <div className="mt-5 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-lavender border border-[rgba(20,22,54,0.10)]">
            <span className="w-2 h-2 rounded-full bg-accent-lime shrink-0" />
            <span className="font-body text-xs font-medium text-brand-dark">
              Currently active: {activeLabel}
            </span>
          </div>

          {/* Upload zone */}
          <div className="mt-8">
            <FileUploadZone
              accept={ACCEPTED}
              multiple
              status={zoneStatus}
              selectedFiles={selectedFiles}
              onFilesSelected={handleFilesSelected}
              onFileRemove={handleRemoveFile}
              onReset={() => { setZoneStatus('idle'); setSelectedFiles([]) }}
              errorMessage={uploadError}
              successMessage="Files uploaded successfully."
            />

            {zoneStatus === 'selected' && (
              <button
                onClick={handleUpload}
                className="mt-4 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150"
              >
                Upload {selectedFiles.length} file{selectedFiles.length === 1 ? '' : 's'} →
              </button>
            )}
          </div>

          {/* Uploaded file list */}
          <div className="mt-10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-bold text-brand-dark">Your tone files</h2>
              {loadingFiles && (
                <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            {!loadingFiles && toneFiles.length === 0 ? (
              <div className="rounded-sm border border-dashed border-[rgba(20,22,54,0.12)] bg-surface-lavender px-6 py-8 text-center">
                <p className="font-body text-sm font-medium text-brand-mid">No personal tone files yet</p>
                <p className="font-body text-xs text-brand-muted mt-1">
                  The AI will use Cowry house style until you upload your own files.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {toneFiles.map((file) => (
                  <ToneFileRow
                    key={file.id}
                    file={file}
                    onDelete={handleDelete}
                    deleting={deletingIds.has(file.id)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Footer note */}
          <p className="font-body text-xs text-brand-muted mt-8">
            Changes apply to all future scoring runs. Existing scored delegates are not affected.
          </p>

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

function DocumentIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="text-brand-muted shrink-0">
      <path d="M9 2H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V6L9 2Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M9 2v4h4" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M5 9h6M5 11.5h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
      <path d="M2 4h11M5 4V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1M6 7v4M9 7v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M3 4l.8 8a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9L12 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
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
