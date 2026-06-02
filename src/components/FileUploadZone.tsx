'use client'

import { useRef, useState, useCallback } from 'react'
import type { DragEvent, ChangeEvent } from 'react'
import FilePill, { type FilePillStatus } from './FilePill'

export interface FileEntry {
  file: File
  status: FilePillStatus
  errorMessage?: string
}

interface FileUploadZoneProps {
  accept: string[]
  multiple?: boolean
  maxFiles?: number
  onFilesSelected: (files: File[]) => void
  onFilesAdded?: (files: File[]) => void
  onFileRemove?: (index: number) => void
  onReset?: () => void
  status: 'idle' | 'selected' | 'uploading' | 'success' | 'error'
  selectedFiles?: FileEntry[]
  errorMessage?: string
  successMessage?: string
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="text-brand-muted" />
    </svg>
  )
}

function UploadCloudIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"
        stroke="#8F8AB0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <polyline points="17 8 12 3 7 8"
        stroke="#8F8AB0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12" y1="3" x2="12" y2="15"
        stroke="#8F8AB0" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

export default function FileUploadZone({
  accept,
  multiple = false,
  maxFiles,
  onFilesSelected,
  onFilesAdded,
  onFileRemove,
  onReset,
  status,
  selectedFiles = [],
  errorMessage,
  successMessage,
}: FileUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const addMoreInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isAddMoreDragging, setIsAddMoreDragging] = useState(false)

  const isDisabled = status === 'uploading'

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || isDisabled) return
    const arr = Array.from(files)
    onFilesSelected(maxFiles ? arr.slice(0, maxFiles) : arr)
  }, [isDisabled, maxFiles, onFilesSelected])

  const handleAddMoreFiles = useCallback((files: FileList | null) => {
    if (!files || isDisabled) return
    const arr = Array.from(files)
    const handler = onFilesAdded ?? onFilesSelected
    handler(arr)
  }, [isDisabled, onFilesAdded, onFilesSelected])

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!isDisabled) setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleClick = () => {
    if (!isDisabled) inputRef.current?.click()
  }

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files)
    e.target.value = ''
  }

  const handleAddMoreDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!isDisabled) setIsAddMoreDragging(true)
  }

  const handleAddMoreDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsAddMoreDragging(false)
  }

  const handleAddMoreDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsAddMoreDragging(false)
    handleAddMoreFiles(e.dataTransfer.files)
  }

  const handleAddMoreChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleAddMoreFiles(e.target.files)
    e.target.value = ''
  }

  const acceptLabel = accept
    .map(a => a.replace('.', '').toUpperCase())
    .join(', ')

  const limitLabel = `Max ${maxFiles ?? 50} files`

  return (
    <div className={['w-full', isDisabled ? 'opacity-60 pointer-events-none' : ''].join(' ')}>
      {/* ── IDLE / ERROR: full drop zone ── */}
      {(status === 'idle' || status === 'error') && (
        <div
          role="button"
          tabIndex={0}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClick}
          onKeyDown={(e) => e.key === 'Enter' && handleClick()}
          className={[
            'flex flex-col items-center justify-center rounded-md px-8 py-10 cursor-pointer transition-colors outline-none',
            'border-2 border-dashed',
            'focus-visible:ring-2 focus-visible:ring-accent-lime focus-visible:ring-offset-2',
            isDragging
              ? 'border-accent-lime bg-[rgba(172,254,0,0.04)]'
              : 'border-[rgba(20,22,54,0.10)] bg-surface-lavender',
          ].join(' ')}
          aria-label="File upload zone — drop files here or click to browse"
        >
          <UploadCloudIcon />
          <p className="font-body text-md font-medium text-brand-mid mt-3 text-center">
            Drop files here or click to browse
          </p>
          <p className="font-body text-xs text-brand-muted mt-1 text-center">
            Accepted: {acceptLabel} · {limitLabel}
          </p>

          {status === 'error' && errorMessage && (
            <p className="font-body text-sm text-error-text mt-3 text-center">{errorMessage}</p>
          )}
        </div>
      )}

      {/* ── SELECTED: file pill list with remove buttons + add more zone ── */}
      {status === 'selected' && (
        <div className="flex flex-col gap-2">
          {selectedFiles.map((entry, i) => (
            <FilePill
              key={`${entry.file.name}-${i}`}
              filename={entry.file.name}
              fileSize={entry.file.size}
              status={entry.status}
              errorMessage={entry.errorMessage}
              onRemove={onFileRemove ? () => onFileRemove(i) : undefined}
            />
          ))}

          {/* Compact add-more zone */}
          {multiple && (
            <div
              role="button"
              tabIndex={0}
              onDragOver={handleAddMoreDragOver}
              onDragLeave={handleAddMoreDragLeave}
              onDrop={handleAddMoreDrop}
              onClick={() => addMoreInputRef.current?.click()}
              onKeyDown={(e) => e.key === 'Enter' && addMoreInputRef.current?.click()}
              className={[
                'flex items-center gap-2 px-4 py-2.5 rounded-sm border border-dashed cursor-pointer transition-colors outline-none mt-1',
                'focus-visible:ring-2 focus-visible:ring-accent-lime focus-visible:ring-offset-1',
                isAddMoreDragging
                  ? 'border-accent-lime bg-[rgba(172,254,0,0.06)]'
                  : 'border-[rgba(20,22,54,0.12)] hover:border-accent-lime hover:bg-[rgba(172,254,0,0.04)]',
              ].join(' ')}
              aria-label="Add more files"
            >
              <PlusIcon />
              <span className="font-body text-sm text-brand-muted">Add more files</span>
            </div>
          )}

          <input
            ref={addMoreInputRef}
            type="file"
            accept={accept.join(',')}
            multiple={multiple}
            onChange={handleAddMoreChange}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
          />
        </div>
      )}

      {/* ── UPLOADING: pill list, zone locked ── */}
      {status === 'uploading' && (
        <div className="flex flex-col gap-2">
          {selectedFiles.map((entry, i) => (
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

      {/* ── SUCCESS: success pill list ── */}
      {status === 'success' && (
        <div className="flex flex-col gap-2">
          {selectedFiles.map((entry, i) => (
            <FilePill
              key={`${entry.file.name}-${i}`}
              filename={entry.file.name}
              fileSize={entry.file.size}
              status={entry.status}
              errorMessage={entry.errorMessage}
            />
          ))}
          {successMessage && (
            <p className="font-body text-sm text-success-text mt-1">{successMessage}</p>
          )}
        </div>
      )}

      {/* ── ERROR with pills: show mixed results + Try again ── */}
      {status === 'error' && selectedFiles.length > 0 && (
        <div className="flex flex-col gap-2 mt-3">
          {selectedFiles.map((entry, i) => (
            <FilePill
              key={`${entry.file.name}-${i}`}
              filename={entry.file.name}
              fileSize={entry.file.size}
              status={entry.status}
              errorMessage={entry.errorMessage}
              onRetry={onReset}
            />
          ))}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept.join(',')}
        multiple={multiple}
        onChange={handleChange}
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  )
}
