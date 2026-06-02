'use client'

import { useState, useCallback, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import StepIndicator from '@/components/StepIndicator'
import FileUploadZone from '@/components/FileUploadZone'
import type { FileEntry } from '@/components/FileUploadZone'
import {
  getToneFiles,
  uploadToneFile,
  deleteToneFile,
} from '@/actions/manageToneReferences'
import type { ToneReference } from '@/types'

const STEPS = ['Question bank', 'Tone files', 'Confirm']

type ToneFileWithId = ToneReference & { id: string }

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve((reader.result as string).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function FileDocIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 1.5H3.5a1 1 0 00-1 1v11a1 1 0 001 1h9a1 1 0 001-1V6L9 1.5z"
        stroke="#8F8AB0" strokeWidth="1.2" strokeLinejoin="round" fill="none"
      />
      <path d="M9 1.5V6h4.5" stroke="#8F8AB0" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

export default function Step2Page() {
  const params = useParams()
  const cohortId = params.cohortId as string
  const router = useRouter()

  const [toneFiles, setToneFiles] = useState<ToneFileWithId[]>([])
  const [loadingFiles, setLoadingFiles] = useState(true)

  const [zoneStatus, setZoneStatus] = useState<
    'idle' | 'selected' | 'uploading' | 'success' | 'error'
  >('idle')
  const [fileEntries, setFileEntries] = useState<FileEntry[]>([])
  const [uploadError, setUploadError] = useState<string | null>(null)

  const loadToneFiles = useCallback(async () => {
    try {
      const files = await getToneFiles()
      setToneFiles(files)
    } catch {
      // Non-blocking — list just won't show
    } finally {
      setLoadingFiles(false)
    }
  }, [])

  useEffect(() => {
    loadToneFiles()
  }, [loadToneFiles])

  const handleFilesSelected = useCallback(
    async (files: File[]) => {
      setUploadError(null)
      setZoneStatus('uploading')

      const entries: FileEntry[] = files.map((f) => ({
        file: f,
        status: 'uploading' as const,
      }))
      setFileEntries([...entries])

      const results = await Promise.allSettled(
        files.map(async (file, i) => {
          const base64 = await fileToBase64(file)
          await uploadToneFile(base64, file.name, file.type)
          entries[i] = { file, status: 'success' }
          setFileEntries([...entries])
        }),
      )

      const allFailed = results.every((r) => r.status === 'rejected')

      if (allFailed) {
        setZoneStatus('error')
        setUploadError('Upload failed — please check the file format and try again.')
      } else {
        setZoneStatus('success')
        await loadToneFiles()
        // Reset zone so more files can be added
        setTimeout(() => {
          setZoneStatus('idle')
          setFileEntries([])
        }, 1500)
      }
    },
    [loadToneFiles],
  )

  async function handleDelete(id: string) {
    setToneFiles((prev) => prev.filter((f) => f.id !== id))
    try {
      await deleteToneFile(id)
    } catch {
      loadToneFiles()
    }
  }

  const canProceed = toneFiles.length > 0

  return (
    <div className="min-h-screen bg-surface-white flex flex-col">
      {/* Header */}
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
          <StepIndicator steps={STEPS} currentStep={1} />

          <h1 className="font-display text-3xl font-bold text-brand-dark mb-2">
            Tone reference files
          </h1>
          <p className="font-body text-base text-brand-mid mb-8">
            Upload examples of your past written feedback so the AI writes in your style.
            PDF or DOCX files work best. These are saved to your account and apply to all
            your cohorts.
          </p>

          <FileUploadZone
            accept={['.pdf', '.docx']}
            multiple
            maxFiles={50}
            status={zoneStatus}
            selectedFiles={fileEntries}
            onFilesSelected={handleFilesSelected}
            onReset={() => {
              setZoneStatus('idle')
              setFileEntries([])
              setUploadError(null)
            }}
            errorMessage={uploadError ?? undefined}
          />

          {/* Active tone files list */}
          {!loadingFiles && toneFiles.length > 0 && (
            <div className="mt-6">
              <p className="font-body text-sm font-medium text-brand-dark mb-3">
                Active tone files ({toneFiles.length})
              </p>
              <div className="flex flex-col gap-2">
                {toneFiles.map((tf) => (
                  <div
                    key={tf.id}
                    className="flex items-center gap-3 bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm px-4 py-3 shadow-xs"
                  >
                    <FileDocIcon />
                    <span className="font-body text-sm font-medium text-brand-dark flex-1 truncate">
                      {tf.filename}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDelete(tf.id)}
                      aria-label={`Remove ${tf.filename}`}
                      className="font-body text-xs text-brand-muted hover:text-accent-red transition-colors shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Skip option */}
          <div className="mt-6 pt-6 border-t border-[rgba(20,22,54,0.10)]">
            <p className="font-body text-sm text-brand-muted mb-2">
              No past feedback examples? That's fine — the AI will use Cowry house style.
            </p>
            <button
              type="button"
              onClick={() => router.push(`/cohorts/${cohortId}/setup/step3`)}
              className="font-body text-sm text-brand-mid hover:text-brand-dark underline underline-offset-2 transition-colors"
            >
              Skip — use Cowry house style →
            </button>
          </div>

          {/* Nav row */}
          <div className="flex justify-between items-center mt-8">
            <button
              onClick={() => router.push(`/cohorts/${cohortId}/setup/step1`)}
              className="font-body text-sm font-medium text-brand-mid hover:text-brand-dark px-3 py-2 rounded-sm hover:bg-surface-lavender transition-colors"
            >
              ← Back
            </button>
            <button
              onClick={() => router.push(`/cohorts/${cohortId}/setup/step3`)}
              disabled={!canProceed}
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
