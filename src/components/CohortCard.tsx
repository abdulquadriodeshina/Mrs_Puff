'use client'

import { useState, useRef, useEffect } from 'react'
import type { CohortStatus, CohortMode } from '@/types'
import ConfirmModal from './ConfirmModal'

interface CohortCardProps {
  id: string
  cohortName: string
  mode?: CohortMode
  status: CohortStatus
  delegateCount: number
  lastUpdated: { seconds: number; nanoseconds: number }
  onClick: (id: string) => void
  onRename: (id: string, newName: string) => void
  onDelete: (id: string) => void
}

const STATUS_BAR_COLOR: Record<CohortStatus, string> = {
  setup:  '#8F8AB0',
  tone:   '#F59E0B',
  ready:  '#3B5BDB',
  active: '#ACFE00',
}

const STATUS_BADGE: Record<CohortStatus, { bg: string; text: string; label: string }> = {
  setup:  { bg: 'rgba(143,138,176,0.15)', text: '#8F8AB0',  label: 'Setup'      },
  tone:   { bg: '#FFFBEB',                text: '#92400E',  label: 'Tone files' },
  ready:  { bg: '#EDF2FF',                text: '#1E3A8A',  label: 'Ready'      },
  active: { bg: 'rgba(172,254,0,0.15)',   text: '#3A5A00',  label: 'Active'     },
}

function formatDate(seconds: number | undefined): string {
  if (!seconds) return '—'
  return new Date(seconds * 1000).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function DotsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="3.5" r="1.2" fill="#8F8AB0" />
      <circle cx="8" cy="8"   r="1.2" fill="#8F8AB0" />
      <circle cx="8" cy="12.5" r="1.2" fill="#8F8AB0" />
    </svg>
  )
}

export default function CohortCard({
  id,
  cohortName,
  mode = 'classic',
  status,
  delegateCount,
  lastUpdated,
  onClick,
  onRename,
  onDelete,
}: CohortCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState(cohortName)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)

  // Focus rename input when entering rename mode
  useEffect(() => {
    if (isRenaming) renameInputRef.current?.focus()
  }, [isRenaming])

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [menuOpen])

  const handleRenameSubmit = () => {
    const trimmed = renameValue.trim()
    if (trimmed && trimmed !== cohortName) onRename(id, trimmed)
    setIsRenaming(false)
  }

  const handleRenameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleRenameSubmit()
    if (e.key === 'Escape') {
      setRenameValue(cohortName)
      setIsRenaming(false)
    }
  }

  const badge = STATUS_BADGE[status]
  const accentColor = STATUS_BAR_COLOR[status]

  return (
    <>
      <div
        className="group relative flex bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-md shadow-sm hover:shadow-md transition-shadow cursor-pointer"
        onClick={() => !isRenaming && onClick(id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && !isRenaming && onClick(id)}
        aria-label={`Open cohort: ${cohortName}`}
      >

        {/* Card content */}
        <div className="flex-1 flex items-center gap-4 px-5 py-4 min-w-0">
          <div className="flex-1 min-w-0">
            {/* Name / rename input */}
            {isRenaming ? (
              <input
                ref={renameInputRef}
                type="text"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onKeyDown={handleRenameKeyDown}
                onBlur={handleRenameSubmit}
                onClick={(e) => e.stopPropagation()}
                className="font-body text-base font-semibold text-brand-dark bg-surface-subtle border border-accent-lime rounded-sm px-2 py-0.5 w-full outline-none focus:ring-2 focus:ring-[rgba(172,254,0,0.20)]"
                aria-label="Rename cohort"
              />
            ) : (
              <p className="font-body text-base font-semibold text-brand-dark truncate">
                {cohortName}
              </p>
            )}

            {/* Meta row */}
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <span
                className="font-body text-xs font-medium uppercase tracking-wider rounded-xs px-2 py-0.5"
                style={{ backgroundColor: badge.bg, color: badge.text }}
              >
                {badge.label}
              </span>
              <span className="font-body text-xs font-medium px-2 py-0.5 rounded-xs bg-[rgba(20,22,54,0.06)] text-brand-mid">
                {mode === 'cognitive' ? 'Cognitive challenge' : 'Classic academy'}
              </span>
              <span className="font-body text-sm text-brand-muted">
                {delegateCount} delegate{delegateCount !== 1 ? 's' : ''}
              </span>
              <span className="font-body text-sm text-brand-muted">
                Updated {formatDate(lastUpdated.seconds)}
              </span>
            </div>
          </div>

          {/* Overflow menu — visible on hover */}
          <div
            ref={menuRef}
            className="relative opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Cohort options"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              className="flex items-center justify-center w-8 h-8 rounded-sm hover:bg-surface-lavender transition-colors"
            >
              <DotsIcon />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-36 bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-sm shadow-md z-10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setRenameValue(cohortName)
                    setIsRenaming(true)
                  }}
                  className="w-full text-left font-body text-sm text-brand-dark px-4 py-2.5 hover:bg-surface-lavender transition-colors"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setShowDeleteModal(true)
                  }}
                  className="w-full text-left font-body text-sm text-accent-red px-4 py-2.5 hover:bg-error-bg transition-colors"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {showDeleteModal && (
        <ConfirmModal
          title={`Delete "${cohortName}"?`}
          body="This will permanently remove all questions, responses and scoring results. This cannot be undone."
          confirmLabel="Delete permanently"
          isDestructive
          onConfirm={() => {
            setShowDeleteModal(false)
            onDelete(id)
          }}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </>
  )
}
