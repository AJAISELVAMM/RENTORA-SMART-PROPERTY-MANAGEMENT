import { Check, Circle } from 'lucide-react'
import { formatDateTime } from '../../utils/format'
import Badge from '../common/Badge'

export default function MaintenanceTimeline({ timeline = [] }) {
  if (!timeline.length) return <p className="text-xs text-muted">No updates yet.</p>
  return (
    <ol className="relative space-y-4">
      {timeline.map((event, index) => {
        const latest = index === timeline.length - 1
        return (
          <li key={`${event.status}-${index}`} className="relative flex gap-3">
            {!latest ? <span className="absolute left-[11px] top-6 h-[calc(100%+4px)] w-px bg-line" /> : null}
            <span className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${latest ? 'bg-brand text-white' : 'border border-line bg-surface text-muted'}`}>
              {latest ? <Check className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5 fill-current" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="info">{event.status}</Badge>
                <span className="text-[9.5px] text-muted">{formatDateTime(event.at)}</span>
              </div>
              {event.note ? <p className="mt-1 text-[10.5px] leading-relaxed text-ink">{event.note}</p> : null}
              {event.by ? <p className="mt-0.5 text-[9.5px] text-muted">{event.by}</p> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
