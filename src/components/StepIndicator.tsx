'use client'

interface StepIndicatorProps {
  steps: string[]
  currentStep: number // 0-based
}

function CheckIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2 6.5l2.8 2.5L10 3" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function StepIndicator({ steps, currentStep }: StepIndicatorProps) {
  return (
    <div className="flex items-start mb-8" role="list" aria-label="Setup steps">
      {steps.map((label, i) => {
        const isCompleted = i < currentStep
        const isActive = i === currentStep
        const isUpcoming = i > currentStep

        return (
          <div key={i} className="flex items-start flex-1 min-w-0" role="listitem">
            <div className="flex flex-col items-center shrink-0">
              {/* Circle */}
              <div
                aria-current={isActive ? 'step' : undefined}
                className={[
                  'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all',
                  isCompleted
                    ? 'bg-accent-lime'
                    : isActive
                      ? 'bg-accent-lime shadow-lime'
                      : 'bg-surface-lavender border border-[rgba(20,22,54,0.10)]',
                ].join(' ')}
              >
                {isCompleted ? (
                  <CheckIcon />
                ) : (
                  <span className={[
                    'font-body text-xs font-bold leading-none',
                    isActive ? 'text-brand-dark' : 'text-brand-muted',
                  ].join(' ')}>
                    {i + 1}
                  </span>
                )}
              </div>

              {/* Label */}
              <span className={[
                'font-body text-sm mt-2 text-center leading-snug',
                isActive
                  ? 'text-brand-dark font-semibold'
                  : 'text-brand-muted',
              ].join(' ')}>
                {label}
              </span>
            </div>

            {/* Connector line — not after the last step */}
            {i < steps.length - 1 && (
              <div className="h-px flex-1 bg-[rgba(20,22,54,0.10)] self-start mt-[14px] mx-3" aria-hidden="true" />
            )}
          </div>
        )
      })}
    </div>
  )
}
