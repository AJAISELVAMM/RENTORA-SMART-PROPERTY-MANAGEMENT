import { Check, Circle } from 'lucide-react'
import { formatDateTime } from '../../utils/format'

export default function AgreementTimeline({ history = [] }) {
  if (!history.length) return <p className="text-xs text-muted">No agreement history recorded.</p>
  return (
    <ol className="relative space-y-4">
      {history.map((event, index) => {
        const last = index === history.length - 1
        return (
          <li key={`${event.action}-${index}`} className="relative flex gap-3">
            {!last ? <span className="absolute left-[11px] top-6 h-[calc(100%+4px)] w-px bg-line" aria-hidden="true" /> : null}
            <span className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${last ? 'bg-accent text-white' : 'border border-line bg-surface text-muted'}`}>
              {last ? <Check className="h-3 w-3" /> : <Circle className="h-2.5 w-2.5 fill-current" />}
            </span>
            <div className="min-w-0 pb-1">
              <p className="text-[11.5px] font-semibold text-ink">{event.action}</p>
              <p className="mt-0.5 text-[10px] text-muted">
                {formatDateTime(event.at)} {event.actor ? `· ${event.actor}` : ''}
              </p>
              {event.note ? <p className="mt-1 rounded-lg bg-surface2 px-2.5 py-1.5 text-[10px] leading-relaxed text-muted">{event.note}</p> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
