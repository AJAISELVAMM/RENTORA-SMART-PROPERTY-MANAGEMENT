import { CalendarDays, Download, Eye, IndianRupee, MapPin, UserRound } from 'lucide-react'
import { formatDate, INR } from '../../utils/format'
import AgreementStatus from './AgreementStatus'
import Button from '../common/Button'

export default function AgreementCard({ agreement, perspective = 'owner', onView, onDownload, actions }) {
  if (!agreement) return null
  const person = perspective === 'owner' ? agreement.tenant : agreement.owner
  const daysLeft = Math.ceil((new Date(agreement.endDate) - new Date()) / 86400000)
  return (
    <article className="card card-hover overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        <div className="flex min-w-0 flex-1 gap-3">
          <img
            src={agreement.property?.coverImage || '/images/apartment-2.jpg'}
            alt=""
            className="h-16 w-20 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="line-clamp-1 font-display text-[13.5px] font-bold text-ink">{agreement.title}</h3>
              <AgreementStatus agreement={agreement} compact />
            </div>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
              <MapPin className="h-3 w-3" /> {agreement.property?.location?.city}
            </p>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted">
              <UserRound className="h-3 w-3" /> {person?.name || '—'}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-muted">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3 w-3" /> {formatDate(agreement.startDate)} – {formatDate(agreement.endDate)}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-ink">
                <IndianRupee className="h-3 w-3" /> {INR(agreement.monthlyRent)}/month
              </span>
              {agreement.previousAgreementNumber ? (
                <span className="rounded bg-surface2 px-1.5 py-0.5 text-[9.5px] font-medium text-accent">
                  Renewed from {agreement.previousAgreementNumber}
                </span>
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:flex-col sm:items-stretch">
          {actions}
          <Button variant="secondary" size="sm" onClick={() => onView?.(agreement)}>
            <Eye className="h-3.5 w-3.5" /> Review
          </Button>
          {onDownload ? (
            <Button variant="ghost" size="sm" onClick={() => onDownload(agreement)}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
          ) : null}
        </div>
      </div>
      {['Active', 'Expiring Soon'].includes(agreement.status) && daysLeft >= 0 && daysLeft <= 30 ? (
        <div className="border-t border-warning/15 bg-warning-soft px-4 py-2 text-[10.5px] font-medium text-warning sm:px-5">
          This agreement expires in {daysLeft} day{daysLeft === 1 ? '' : 's'}. Consider starting the renewal conversation.
        </div>
      ) : null}
    </article>
  )
}
