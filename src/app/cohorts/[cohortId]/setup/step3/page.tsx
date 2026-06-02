'use client'

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import StepIndicator from '@/components/StepIndicator'
import { getCohort, activateCohort } from '@/actions/manageCohort'
import { getToneFiles } from '@/actions/manageToneReferences'
import type { Cohort } from '@/types'

const STEPS = ['Question bank', 'Tone files', 'Confirm']

type CohortWithId = Cohort & { id: string }

function SummaryRow({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex items-center justify-between bg-surface-lavender rounded-sm px-4 py-3">
      <span className="font-body text-sm font-medium text-brand-muted">{label}</span>
      <span
        className={[
          'font-body text-sm font-semibold',
          highlight ? 'text-success-text' : 'text-brand-dark',
        ].join(' ')}
      >
        {value}
      </span>
    </div>
  )
}

export default function Step3Page() {
  const params = useParams()
  const cohortId = params.cohortId as string
  const router = useRouter()

  const [cohort, setCohort] = useState<CohortWithId | null>(null)
  const [toneFileCount, setToneFileCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activating, setActivating] = useState(false)
  const [activateError, setActivateError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([getCohort(cohortId), getToneFiles()])
      .then(([c, tf]) => {
        setCohort(c)
        setToneFileCount(tf.length)
      })
      .catch(() => setLoadError('Could not load cohort details — please refresh.'))
      .finally(() => setLoading(false))
  }, [cohortId])

  async function handleActivate() {
    setActivating(true)
    setActivateError(null)
    try {
      await activateCohort(cohortId)
      router.push(`/cohorts/${cohortId}/upload`)
    } catch {
      setActivateError('Could not activate cohort — please try again.')
      setActivating(false)
    }
  }

  const moduleCount = cohort?.modules.length ?? 0
  const questionCount = cohort?.question_bank.length ?? 0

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
          <StepIndicator steps={STEPS} currentStep={2} />

          <h1 className="font-display text-3xl font-bold text-brand-dark mb-2">
            Ready to score
          </h1>
          <p className="font-body text-base text-brand-mid mb-8">
            Everything is set up. Review the details below then start scoring when you're ready.
          </p>

          {loading ? (
            <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
              <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
              Loading…
            </div>
          ) : loadError ? (
            <p className="font-body text-sm text-error-text">{loadError}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <SummaryRow label="Cohort" value={cohort?.cohort_name ?? '—'} />
              <SummaryRow
                label="Modules"
                value={`${moduleCount} module${moduleCount !== 1 ? 's' : ''}`}
              />
              <SummaryRow
                label="Sub-questions"
                value={`${questionCount} sub-question${questionCount !== 1 ? 's' : ''}`}
              />
              <SummaryRow
                label="Tone"
                value={
                  toneFileCount > 0
                    ? `${toneFileCount} personal file${toneFileCount !== 1 ? 's' : ''} uploaded`
                    : 'Cowry house style (default)'
                }
                highlight={toneFileCount > 0}
              />
            </div>
          )}

          {activateError && (
            <p className="mt-4 font-body text-sm text-error-text">{activateError}</p>
          )}

          {/* Nav row */}
          <div className="flex justify-between items-center mt-8">
            <button
              onClick={() => router.push(`/cohorts/${cohortId}/setup/step2`)}
              className="font-body text-sm font-medium text-brand-mid hover:text-brand-dark px-3 py-2 rounded-sm hover:bg-surface-lavender transition-colors"
            >
              ← Back
            </button>
            <button
              onClick={handleActivate}
              disabled={loading || activating}
              className="flex items-center gap-2 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-3 rounded-sm hover:bg-accent-lime-hover hover:shadow-accent transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {activating ? (
                <>
                  <span className="inline-block w-4 h-4 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
                  Starting…
                </>
              ) : (
                'Start Scoring →'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
