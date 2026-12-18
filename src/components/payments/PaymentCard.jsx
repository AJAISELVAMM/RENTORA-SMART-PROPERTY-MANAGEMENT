import { CalendarDays, Download, Eye, ReceiptText, UserRound } from 'lucide-react'
import { formatDate, INR } from '../../utils/format'
import { StatusBadge } from '../common/Badge'
import Button from '../common/Button'

export default function PaymentCard({ payment, perspective = 'tenant', onView, onApprove, onReject, onReceipt }) {
  if (!payment) return null
  const pending = payment.status === 'Verification Pending' || payment.status === 'Pending'
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-display text-[14px] font-bold text-ink">{payment.period}</p>
            <StatusBadge status={payment.status} />
          </div>
          <p className="mt-1 text-[11px] text-muted">{payment.property?.title || 'Rent payment'}</p>
        </div>
        <p className="shrink-0 font-display text-lg font-bold text-ink">{INR(payment.amount)}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-line pt-3 text-[10.5px] text-muted">
        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Due {formatDate(payment.dueDate)}</span>
        {perspective === 'owner' ? (
          <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" /> {payment.tenant?.name || '—'}</span>
        ) : (
          <span className="inline-flex items-center gap-1"><ReceiptText className="h-3 w-3" /> {payment.method || '—'}</span>
        )}
        {payment.transactionRef ? <span className="truncate">Ref: {payment.transactionRef}</span> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {onView ? <Button variant="secondary" size="sm" onClick={() => onView(payment)}><Eye className="h-3.5 w-3.5" /> Details</Button> : null}
        {perspective === 'owner' && pending && onApprove ? <Button size="sm" onClick={() => onApprove(payment)}>Approve</Button> : null}
        {perspective === 'owner' && pending && onReject ? <Button variant="ghost" size="sm" onClick={() => onReject(payment)}>Reject</Button> : null}
        {perspective === 'tenant' && payment.status === 'Paid' && onReceipt ? (
          <Button variant="secondary" size="sm" onClick={() => onReceipt(payment)}><Download className="h-3.5 w-3.5" /> Receipt</Button>
        ) : null}
      </div>
    </div>
  )
}
