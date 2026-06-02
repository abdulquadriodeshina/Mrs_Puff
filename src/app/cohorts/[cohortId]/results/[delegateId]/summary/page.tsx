'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { getScoringResults, getCohort } from '@/actions/manageCohort'
import { generateModuleSummary } from '@/actions/generateModuleSummary'
import type { ModuleSummary, Module, ScoringResult } from '@/types'

type ScoringResultWithId = ScoringResult & { id: string }

// ── Module summary table ───────────────────────────────────────────────────

function ModuleSummaryTable({
  modules,
  summaries,
  generatingIds,
  errors,
  onGenerate,
}: {
  modules: Module[]
  summaries: ModuleSummary[]
  generatingIds: Set<string>
  errors: Record<string, string>
  onGenerate: (moduleId: string) => void
}) {
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="border-b-2 border-[rgba(20,22,54,0.12)]">
          <th className="font-body text-xs uppercase tracking-wider text-brand-muted text-left pb-3 pr-6 w-44">
            Module
          </th>
          <th className="font-body text-xs uppercase tracking-wider text-brand-muted text-left pb-3 pr-6">
            Feedback summary
          </th>
          <th className="font-body text-xs uppercase tracking-wider text-brand-muted text-right pb-3 w-24">
            Score
          </th>
        </tr>
      </thead>
      <tbody>
        {modules.map((module) => {
          const summary = summaries.find((s) => s.module_id === module.module_id)
          const hasContent = summary && summary.summary_feedback.trim().length > 0
          const isGenerating = generatingIds.has(module.module_id)
          const error = errors[module.module_id]

          return (
            <tr
              key={module.module_id}
              className="border-b border-[rgba(20,22,54,0.07)] align-top"
            >
              {/* Module name */}
              <td className="py-4 pr-6">
                <p className="font-body text-sm font-semibold text-brand-dark leading-snug">
                  {module.module_name}
                </p>
              </td>

              {/* Feedback */}
              <td className="py-4 pr-6">
                {isGenerating ? (
                  <div className="flex items-center gap-2 text-brand-muted">
                    <span className="inline-block w-3.5 h-3.5 border-2 border-brand-muted border-t-transparent rounded-full animate-spin shrink-0" />
                    <span className="font-body text-sm">Generating…</span>
                  </div>
                ) : hasContent ? (
                  <p className="font-body text-sm text-brand-mid leading-relaxed">
                    {summary!.summary_feedback}
                  </p>
                ) : (
                  <div>
                    <button
                      onClick={() => onGenerate(module.module_id)}
                      className="font-body text-sm font-semibold text-brand-dark underline underline-offset-2 hover:text-brand-mid transition-colors"
                    >
                      Generate →
                    </button>
                    {error && (
                      <p className="font-body text-xs text-accent-red mt-1">{error}</p>
                    )}
                  </div>
                )}
              </td>

              {/* Score */}
              <td className="py-4 text-right">
                {summary ? (
                  <span className="font-mono text-sm font-bold text-brand-dark whitespace-nowrap">
                    {summary.module_score}
                    <span className="font-body font-normal text-brand-muted">
                      {' '}/ {summary.module_max_marks}
                    </span>
                  </span>
                ) : (
                  <span className="font-mono text-sm text-brand-muted">—</span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function SummaryPage() {
  const params = useParams()
  const router = useRouter()
  const cohortId = params.cohortId as string
  const delegateId = params.delegateId as string

  const [result, setResult] = useState<ScoringResultWithId | null>(null)
  const [modules, setModules] = useState<Module[]>([])
  const [cohortName, setCohortName] = useState('')
  const [loading, setLoading] = useState(true)
  const [generatingIds, setGeneratingIds] = useState<Set<string>>(new Set())
  const [generatingAll, setGeneratingAll] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [allResults, cohort] = await Promise.all([
        getScoringResults(cohortId),
        getCohort(cohortId),
      ])
      const found = allResults.find((r) => r.id === delegateId) ?? null
      setResult(found)
      setModules(cohort.modules)
      setCohortName(cohort.cohort_name)
    } catch {
      // Silently fail
    } finally {
      setLoading(false)
    }
  }, [cohortId, delegateId])

  useEffect(() => {
    load()
  }, [load])

  async function handleGenerate(moduleId: string) {
    if (!result) return
    setGeneratingIds((prev) => new Set(prev).add(moduleId))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[moduleId]
      return next
    })
    try {
      const updated = await generateModuleSummary(result.id, cohortId, moduleId)
      setResult((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          module_summaries: prev.module_summaries.map((s) =>
            s.module_id === moduleId ? updated : s,
          ),
        }
      })
    } catch {
      setErrors((prev) => ({ ...prev, [moduleId]: 'Failed — please try again.' }))
    } finally {
      setGeneratingIds((prev) => {
        const next = new Set(prev)
        next.delete(moduleId)
        return next
      })
    }
  }

  async function handleGenerateAll() {
    if (!result) return
    const pending = modules.filter((m) => {
      const s = result.module_summaries.find((ms) => ms.module_id === m.module_id)
      return !s || !s.summary_feedback.trim()
    })
    if (pending.length === 0) return

    setGeneratingAll(true)
    for (const module of pending) {
      await handleGenerate(module.module_id)
    }
    setGeneratingAll(false)
  }

  const pendingCount = result
    ? modules.filter((m) => {
        const s = result.module_summaries.find((ms) => ms.module_id === m.module_id)
        return !s || !s.summary_feedback.trim()
      }).length
    : 0

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-white flex items-center justify-center">
        <div className="flex items-center gap-2 text-brand-muted font-body text-sm">
          <span className="inline-block w-4 h-4 border-2 border-brand-muted border-t-transparent rounded-full animate-spin" />
          Loading…
        </div>
      </div>
    )
  }

  if (!result) {
    return (
      <div className="min-h-screen bg-surface-white flex flex-col items-center justify-center gap-4">
        <p className="font-display text-xl font-bold text-brand-dark">Delegate not found</p>
        <button
          onClick={() => router.push(`/cohorts/${cohortId}/results`)}
          className="font-body text-sm text-brand-mid underline underline-offset-2 hover:text-brand-dark transition-colors"
        >
          ← Back to Results
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-surface-white">
      {/* Page header */}
      <div className="border-b border-[rgba(20,22,54,0.10)] bg-surface-white px-8 py-5 flex items-center gap-4 sticky top-0 z-10">
        <button
          onClick={() => router.push(`/cohorts/${cohortId}/results`)}
          className="font-body text-sm font-medium text-brand-mid hover:text-brand-dark transition-colors shrink-0"
        >
          ← Back to Results
        </button>

        <div className="flex-1 min-w-0">
          <p className="font-body text-xs text-brand-muted">{cohortName}</p>
          <h1 className="font-display text-lg font-bold text-brand-dark truncate">
            {result.delegate_name} — Module Summary
          </h1>
        </div>

        {pendingCount > 0 && (
          <button
            onClick={handleGenerateAll}
            disabled={generatingAll}
            className="shrink-0 bg-accent-lime text-brand-dark font-body font-semibold text-sm px-5 py-2.5 rounded-sm hover:bg-accent-lime-hover transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {generatingAll && (
              <span className="inline-block w-3.5 h-3.5 border-2 border-brand-dark border-t-transparent rounded-full animate-spin" />
            )}
            Generate All Summaries
          </button>
        )}
      </div>

      {/* Table */}
      <div className="max-w-4xl mx-auto px-8 py-10">
        <ModuleSummaryTable
          modules={modules}
          summaries={result.module_summaries}
          generatingIds={generatingIds}
          errors={errors}
          onGenerate={handleGenerate}
        />

        {pendingCount === 0 && modules.length > 0 && (
          <p className="font-body text-xs text-brand-muted mt-8 text-center">
            All module summaries generated.
          </p>
        )}
      </div>
    </div>
  )
}
