import { Building2, CreditCard, FileSignature, Flag, UserPlus, Wrench } from 'lucide-react'
import { fromNow } from '../../utils/format'

const icons = {
  user: { icon: UserPlus, style: 'bg-accent-soft text-accent' },
  property: { icon: Building2, style: 'bg-success-soft text-success' },
  payment: { icon: CreditCard, style: 'bg-warning-soft text-warning' },
  maintenance: { icon: Wrench, style: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300' },
  agreement: { icon: FileSignature, style: 'bg-accent-soft text-accent' },
  report: { icon: Flag, style: 'bg-danger-soft text-danger' },
}

export default function ActivityFeed({ items = [], compact = false }) {
  if (!items.length) return <p className="px-4 py-8 text-center text-xs text-muted">No recent activity.</p>
  return (
    <ol className="divide-y divide-line">
      {items.map((item) => {
        const meta = icons[item.type] || icons.user
        const Icon = meta.icon
        return (
          <li key={item.id} className={`flex gap-3 ${compact ? 'px-3 py-2.5' : 'px-4 py-3'}`}>
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.style}`}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold text-ink">{item.title}</p>
              <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-relaxed text-muted">{item.description}</p>
              <p className="mt-1 text-[9.5px] text-muted/80">{fromNow(item.at)}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
