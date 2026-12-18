import { INR } from '../../utils/format'

export default function ChartTooltip({ active, payload, label, formatter, currency = false }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5 shadow-xl">
      {label ? <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-muted">{label}</p> : null}
      <div className="space-y-1">
        {payload.map((item) => (
          <div key={item.dataKey || item.name} className="flex items-center justify-between gap-4 text-[11px]">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color || item.payload?.color }} />
              {item.name}
            </span>
            <span className="font-semibold text-ink">
              {formatter ? formatter(item.value, item) : currency ? INR(item.value, { compact: true }) : Number(item.value).toLocaleString('en-IN')}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
