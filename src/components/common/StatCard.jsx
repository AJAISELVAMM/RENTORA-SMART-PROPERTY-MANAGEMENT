import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

const tones = {
  brand: 'bg-accent-soft text-accent',
  green: 'bg-success-soft text-success',
  amber: 'bg-warning-soft text-warning',
  red: 'bg-danger-soft text-danger',
  indigo: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300',
  slate: 'bg-surface2 text-muted',
}

export default function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'brand',
  change,
  changeLabel,
  hint,
  onClick,
  className = '',
}) {
  const Wrapper = onClick ? 'button' : 'div'
  const up = typeof change === 'string' ? !change.startsWith('-') : Number(change) >= 0
  const isLongValue = typeof value === 'string' && value.length > 12
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`card group flex w-full items-start justify-between gap-3 p-4 text-left sm:p-5 ${
        onClick ? 'card-hover cursor-pointer' : ''
      } ${className}`}
    >
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-muted">{label}</p>
        <p className={`mt-1.5 break-words font-display font-bold leading-tight tracking-tight text-ink ${isLongValue ? 'text-lg sm:text-xl' : 'text-xl sm:text-[26px]'}`}>{value}</p>
        {change !== undefined || hint ? (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {change !== undefined ? (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
                  up ? 'text-success' : 'text-danger'
                }`}
              >
                {up ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                {change}
              </span>
            ) : null}
            {changeLabel || hint ? <span className="text-[11px] text-muted">{changeLabel || hint}</span> : null}
          </div>
        ) : null}
      </div>
      {Icon ? (
        <span className={`icon-tile ${tones[tone] || tones.brand} transition group-hover:scale-105`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      ) : null}
    </Wrapper>
  )
}
