'use client'

export type FilePillStatus = 'queued' | 'uploading' | 'success' | 'failed'

interface FilePillProps {
  filename: string
  fileSize: number
  status: FilePillStatus
  errorMessage?: string
  onRemove?: () => void
  onRetry?: () => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M9 1.5H3.5a1 1 0 00-1 1v11a1 1 0 001 1h9a1 1 0 001-1V6L9 1.5z"
        stroke="#8F8AB0" strokeWidth="1.2" strokeLinejoin="round" fill="none" />
      <path d="M9 1.5V6h4.5" stroke="#8F8AB0" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  )
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M2 7.5l3.5 3L12 3.5" stroke="#ACFE00" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ErrorXIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M3 3l8 8M11 3l-8 8" stroke="#FF4F59" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function RemoveXIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
      <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}

function Spinner() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="animate-spin shrink-0">
      <circle cx="7" cy="7" r="5.5" stroke="#FF4F59" strokeWidth="1.5" strokeDasharray="22 12" />
    </svg>
  )
}

export default function FilePill({
  filename,
  fileSize,
  status,
  errorMessage,
  onRemove,
  onRetry,
}: FilePillProps) {
  if (status === 'success') {
    return (
      <div className="flex items-center gap-3 bg-[rgba(172,254,0,0.06)] border border-[rgba(20,22,54,0.10)] border-l-[3px] border-l-[#ACFE00] rounded-sm px-4 py-3 shadow-xs">
        <CheckIcon />
        <span className="font-body text-sm font-medium text-success-text truncate">
          {filename} uploaded successfully
        </span>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3 bg-error-bg border border-[rgba(20,22,54,0.10)] border-l-[3px] border-l-accent-red rounded-sm px-4 py-3 shadow-xs">
          <ErrorXIcon />
          <span className="font-body text-sm text-error-text truncate">
            {errorMessage ?? 'Upload failed'}
          </span>
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="self-start font-body text-sm text-brand-mid hover:text-brand-dark transition-colors px-1"
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  if (status === 'uploading') {
    return (
      <div className="flex items-center gap-3 bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm px-4 py-3 shadow-xs">
        <Spinner />
        <span className="font-body text-sm text-brand-mid truncate max-w-[280px]">
          {filename}
        </span>
        <span className="font-body text-xs text-brand-muted ml-auto">Processing…</span>
      </div>
    )
  }

  return (
    <div className="flex items-center gap-3 bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm px-4 py-3 shadow-xs">
      <FileIcon />
      <span className="font-body text-sm font-medium text-brand-dark truncate max-w-[280px]">
        {filename}
      </span>
      <span className="font-body text-xs text-brand-muted ml-auto">{formatBytes(fileSize)}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${filename}`}
          className="ml-2 text-brand-subtle hover:text-accent-red transition-colors"
        >
          <RemoveXIcon />
        </button>
      )}
    </div>
  )
}
