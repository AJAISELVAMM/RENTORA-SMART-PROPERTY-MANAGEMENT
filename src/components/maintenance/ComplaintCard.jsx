import {
  AirVent,
  Brush,
  Building,
  Droplets,
  Eye,
  MapPin,
  MoreHorizontal,
  Paintbrush,
  PlugZap,
  SprayCan,
  UserRound,
  Wrench,
} from 'lucide-react'
import { formatDate, fromNow, INR } from '../../utils/format'
import { StatusBadge } from '../common/Badge'
import Badge from '../common/Badge'
import AuthorizedImage from '../common/AuthorizedImage'

const categoryIcons = {
  Plumbing: Droplets,
  Electrical: PlugZap,
  Cleaning: SprayCan,
  AC: AirVent,
  Painting: Paintbrush,
  Structural: Building,
  Other: Wrench,
}

const priorityTone = {
  Urgent: 'danger',
  High: 'danger',
  Medium: 'warning',
  Low: 'success',
}

export default function ComplaintCard({ complaint, perspective = 'owner', onView, className = '' }) {
  if (!complaint) return null
  const Icon = categoryIcons[complaint.category] || Wrench
  return (
    <article className={`card card-hover overflow-hidden ${className}`}>
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${complaint.status === 'Completed' ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent'}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={complaint.status} />
            <Badge tone={priorityTone[complaint.priority] || 'neutral'} dot>{complaint.priority}</Badge>
            <span className="text-[10px] text-muted">{complaint.category}</span>
          </div>
          <h3 className="mt-1.5 font-display text-[13.5px] font-bold text-ink">{complaint.title}</h3>
          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">{complaint.description}</p>
          <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
            <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {complaint.property?.title}</span>
            {perspective === 'owner' && complaint.tenant ? <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" /> {complaint.tenant.name}</span> : null}
            <span>{formatDate(complaint.submittedAt?.slice(0, 10))}</span>
            {complaint.actualCost > 0 ? <span className="font-medium text-ink">Actual: {INR(complaint.actualCost)}</span> : null}
          </div>
        </div>
        <button type="button" onClick={() => onView?.(complaint)} className="btn-icon h-8 w-8 shrink-0" aria-label={`View ${complaint.title}`}>
          <Eye className="h-4 w-4" />
        </button>
      </div>
      {complaint.images?.length ? (
        <div className="flex gap-1.5 border-t border-line bg-surface2/50 px-4 py-2">
          {complaint.images.slice(0, 4).map((image, index) => (
            <AuthorizedImage key={index} src={image} alt="Maintenance photo" className="h-10 w-14 rounded-md object-cover" />
          ))}
          {complaint.images.length > 4 ? <span className="flex h-10 items-center text-[10px] text-muted">+{complaint.images.length - 4} more</span> : null}
        </div>
      ) : null}
    </article>
  )
}
