import { HardDrive } from 'lucide-react'
import ProgressBar from './ProgressBar'

export default function StorageUsageCard({ used, total, breakdown = [], compact = false, status }) {
  const percent = total ? (used / total) * 100 : 0
  const color = percent >= 95 ? 'danger' : percent >= 85 ? 'danger' : percent >= 70 ? 'warning' : 'success'
  return (
    <div className={`card ${compact ? 'p-4' : 'p-5'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[12px] font-semibold text-muted">
            <HardDrive className="h-4 w-4" /> Storage usage
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-ink">
            {used} <span className="text-sm font-medium text-muted">/ {total} GB</span>
          </p>
        </div>
        <span className={`text-xs font-semibold ${percent >= 85 ? 'text-danger' : percent >= 70 ? 'text-warning' : 'text-success'}`}>
          {percent.toFixed(1)}%
        </span>
      </div>
      <ProgressBar value={percent} color={color} className="mt-4" height="h-2.5" />
      {status ? <p className="mt-2 text-[10.5px] text-muted">{status}</p> : null}
      {breakdown.length ? (
        <div className="mt-4 space-y-2.5">
          {breakdown.map((item) => (
            <div key={item.name}>
              <div className="mb-1 flex items-center justify-between text-[10.5px]">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} /> {item.name}
                </span>
                <span className="font-medium text-ink">{item.value} GB</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-line/60">
                <div className="h-full rounded-full" style={{ width: `${(item.value / total) * 100}%`, backgroundColor: item.color }} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
