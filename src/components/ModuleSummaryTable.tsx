'use client'

interface ModuleSummaryRow {
  module_id: string
  module_name: string
  module_score: number
  module_max_marks: number
  summary_feedback: string
  generated_at: { seconds: number; nanoseconds: number } | null
}

interface ModuleSummaryTableProps {
  modules: ModuleSummaryRow[]
  onGenerateSummary: (moduleId: string) => Promise<void>
  onGenerateAll: () => Promise<void>
  isGenerating: string | null // module_id currently generating, or 'all', or null
}

function Spinner() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="animate-spin shrink-0">
      <circle cx="7" cy="7" r="5.5" stroke="#8F8AB0" strokeWidth="1.5" strokeDasharray="22 12" />
    </svg>
  )
}

export default function ModuleSummaryTable({
  modules,
  onGenerateSummary,
  onGenerateAll,
  isGenerating,
}: ModuleSummaryTableProps) {
  const anyGenerating = isGenerating !== null
  const allGenerated = modules.every(m => m.summary_feedback && m.generated_at)

  return (
    <div className="w-full">
      {/* Header row */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display text-xl font-bold text-brand-dark">Module summary</h3>
        <button
          type="button"
          onClick={onGenerateAll}
          disabled={anyGenerating}
          aria-label="Generate summaries for all modules"
          className={[
            'font-body text-sm font-semibold rounded-sm px-5 py-3 transition-all',
            anyGenerating
              ? 'bg-surface-subtle text-brand-muted border border-[rgba(20,22,54,0.10)] cursor-not-allowed opacity-[0.38]'
              : 'bg-accent-lime text-brand-dark hover:bg-accent-lime-hover hover:shadow-accent',
          ].join(' ')}
        >
          {isGenerating === 'all' ? (
            <span className="flex items-center gap-2">
              <Spinner />
              Generating…
            </span>
          ) : (
            allGenerated ? 'Regenerate all' : 'Generate all'
          )}
        </button>
      </div>

      {/* Table */}
      <div className="border border-[rgba(20,22,54,0.10)] rounded-md overflow-hidden shadow-sm">
        {/* Column headers */}
        <div className="grid grid-cols-[200px_1fr_120px_140px] bg-surface-lavender border-b border-[rgba(20,22,54,0.10)]">
          <div className="font-body text-xs font-semibold uppercase tracking-wider text-brand-muted px-4 py-3">
            Module
          </div>
          <div className="font-body text-xs font-semibold uppercase tracking-wider text-brand-muted px-4 py-3">
            Feedback summary
          </div>
          <div className="font-body text-xs font-semibold uppercase tracking-wider text-brand-muted px-4 py-3 text-right">
            Score
          </div>
          <div className="font-body text-xs font-semibold uppercase tracking-wider text-brand-muted px-4 py-3 text-right">
            Action
          </div>
        </div>

        {/* Rows */}
        {modules.map((module, i) => {
          const rowGenerating = isGenerating === module.module_id || isGenerating === 'all'
          const hasSummary = Boolean(module.summary_feedback && module.generated_at)

          return (
            <div
              key={module.module_id}
              className={[
                'grid grid-cols-[200px_1fr_120px_140px] items-start',
                i < modules.length - 1 ? 'border-b border-[rgba(20,22,54,0.10)]' : '',
                i % 2 === 1 ? 'bg-surface-subtle' : 'bg-surface-white',
              ].join(' ')}
            >
              {/* Module name */}
              <div className="px-4 py-4">
                <p className="font-body text-sm font-semibold text-brand-dark leading-snug">
                  {module.module_name}
                </p>
              </div>

              {/* Feedback summary */}
              <div className="px-4 py-4">
                {rowGenerating ? (
                  <span className="flex items-center gap-2 font-body text-sm text-brand-muted">
                    <Spinner />
                    Generating summary…
                  </span>
                ) : hasSummary ? (
                  <p className="font-body text-sm text-brand-dark leading-relaxed whitespace-pre-wrap">
                    {module.summary_feedback}
                  </p>
                ) : (
                  <p className="font-body text-sm text-brand-muted italic">
                    Not yet generated
                  </p>
                )}
              </div>

              {/* Score */}
              <div className="px-4 py-4 text-right">
                <span className="font-mono text-sm font-bold text-brand-dark">
                  {module.module_score}
                </span>
                <span className="font-body text-xs text-brand-muted">
                  {' '}/ {module.module_max_marks}
                </span>
              </div>

              {/* Generate button */}
              <div className="px-4 py-4 flex justify-end items-start">
                <button
                  type="button"
                  onClick={() => onGenerateSummary(module.module_id)}
                  disabled={anyGenerating}
                  aria-label={`Generate summary for ${module.module_name}`}
                  className={[
                    'font-body text-sm font-medium rounded-sm px-3 py-1.5 transition-colors whitespace-nowrap',
                    anyGenerating
                      ? 'text-brand-muted cursor-not-allowed opacity-[0.38]'
                      : hasSummary
                        ? 'text-brand-mid border border-[rgba(20,22,54,0.10)] hover:bg-surface-lavender'
                        : 'bg-accent-lime text-brand-dark hover:bg-accent-lime-hover',
                  ].join(' ')}
                >
                  {rowGenerating ? (
                    <span className="flex items-center gap-1.5">
                      <Spinner />
                      <span>Generating</span>
                    </span>
                  ) : hasSummary ? (
                    'Regenerate'
                  ) : (
                    'Generate'
                  )}
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Empty state */}
      {modules.length === 0 && (
        <div className="flex items-center justify-center py-12 border border-[rgba(20,22,54,0.10)] rounded-md">
          <p className="font-body text-base text-brand-muted">No modules available</p>
        </div>
      )}
    </div>
  )
}
