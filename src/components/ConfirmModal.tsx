'use client'

import { useEffect, useRef } from 'react'

interface ConfirmModalProps {
  title: string
  body: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  isDestructive?: boolean
}

export default function ConfirmModal({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  isDestructive = false,
}: ConfirmModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)

  // Focus cancel button on mount, trap focus, close on Escape
  useEffect(() => {
    cancelRef.current?.focus()

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onCancel])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      aria-describedby="confirm-modal-body"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[rgba(20,22,54,0.50)]"
        onClick={onCancel}
        aria-hidden="true"
      />

      {/* Container */}
      <div className="relative bg-surface-white rounded-lg shadow-xl max-w-[480px] w-full mx-4 p-8 animate-[modal-in_200ms_ease-out]">
        <h2
          id="confirm-modal-title"
          className="font-display text-xl font-bold text-brand-dark leading-snug"
        >
          {title}
        </h2>

        <p
          id="confirm-modal-body"
          className="font-body text-base text-brand-mid leading-normal mt-3"
        >
          {body}
        </p>

        <div className="flex justify-end gap-3 mt-6">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="font-body text-sm font-medium text-brand-dark bg-transparent border border-[rgba(20,22,54,0.10)] rounded-sm px-5 py-[11px] hover:bg-surface-lavender hover:border-brand-subtle transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            className={[
              'font-body text-sm font-semibold rounded-sm px-5 py-3 transition-colors',
              isDestructive
                ? 'bg-accent-red text-white hover:bg-accent-red-deep'
                : 'bg-accent-lime text-brand-dark hover:bg-accent-lime-hover hover:shadow-accent',
            ].join(' ')}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
