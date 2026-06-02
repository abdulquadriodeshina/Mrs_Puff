'use client'

import { useState } from 'react'

interface QuestionScoreCardProps {
  questionId: string
  questionText: string
  delegateAnswer: string | null
  score: number
  maxMarks: number
  feedback: string
  editedByConsultant: boolean
  onScoreChange: (score: number) => void
  onFeedbackChange: (feedback: string) => void
}

export default function QuestionScoreCard({
  questionId,
  questionText,
  delegateAnswer,
  score,
  maxMarks,
  feedback,
  editedByConsultant,
  onScoreChange,
  onFeedbackChange,
}: QuestionScoreCardProps) {
  const [scoreInput, setScoreInput] = useState(String(score))
  const [scoreError, setScoreError] = useState('')

  const handleScoreChange = (raw: string) => {
    setScoreInput(raw)
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 0 || n > maxMarks) {
      setScoreError(`Score must be 0–${maxMarks}`)
      return
    }
    setScoreError('')
    onScoreChange(n)
  }

  return (
    <div
      className={[
        'bg-surface-white border border-[rgba(20,22,54,0.10)] rounded-md shadow-sm p-6 transition-colors duration-200',
        editedByConsultant
          ? 'border-l-[3px] border-l-warning'
          : 'border-l-[3px] border-l-[rgba(20,22,54,0.10)]',
      ].join(' ')}
    >
      {/* Question ID pill */}
      <div className="mb-3">
        <span className="inline-block font-mono text-xs font-bold uppercase tracking-wider bg-brand-dark text-accent-lime px-2 py-1 rounded-xs">
          {questionId}
        </span>
      </div>

      {/* Question text */}
      <p className="font-body text-sm text-brand-mid leading-normal mb-3">
        {questionText}
      </p>

      {/* Delegate answer */}
      <div className="bg-surface-lavender border-l-2 border-brand-subtle rounded-r-xs px-4 py-3 mb-4">
        <p className="font-body text-sm text-brand-dark leading-relaxed whitespace-pre-wrap">
          {delegateAnswer ?? (
            <span className="text-brand-muted italic">No answer provided</span>
          )}
        </p>
      </div>

      {/* Score row */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex flex-col gap-1">
          <input
            type="number"
            value={scoreInput}
            min={0}
            max={maxMarks}
            onChange={(e) => handleScoreChange(e.target.value)}
            aria-label={`Score for question ${questionId}`}
            className={[
              'font-mono text-xl font-bold text-brand-dark w-14 text-center bg-surface-lavender rounded-sm p-2',
              'border-[1.5px] outline-none transition-all',
              scoreError
                ? 'border-accent-red focus:border-accent-red'
                : 'border-[rgba(20,22,54,0.10)] focus:border-accent-lime focus:ring-2 focus:ring-[rgba(172,254,0,0.20)]',
            ].join(' ')}
          />
          {scoreError && (
            <span className="font-body text-xs text-error-text">{scoreError}</span>
          )}
        </div>

        <span className="font-body text-sm text-brand-muted">/ {maxMarks}</span>

        {editedByConsultant && (
          <span className="font-body text-xs font-medium uppercase tracking-wider bg-warning-bg text-warning-text px-2 py-0.5 rounded-xs">
            Edited
          </span>
        )}
      </div>

      {/* Feedback textarea */}
      <label className="block">
        <span className="font-body text-sm font-medium text-brand-dark block mb-2">
          Feedback
        </span>
        <textarea
          value={feedback}
          onChange={(e) => onFeedbackChange(e.target.value)}
          rows={3}
          aria-label={`Feedback for question ${questionId}`}
          className="w-full font-body text-sm text-brand-mid leading-relaxed resize-y min-h-[80px] bg-surface-white border-[1.5px] border-[rgba(20,22,54,0.10)] rounded-sm px-4 py-3 outline-none focus:border-accent-lime transition-colors placeholder:text-brand-muted"
          placeholder="AI-generated feedback will appear here…"
        />
      </label>
    </div>
  )
}
