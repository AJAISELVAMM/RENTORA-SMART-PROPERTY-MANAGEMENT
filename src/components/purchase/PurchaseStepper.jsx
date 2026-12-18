import { Check } from 'lucide-react'
import { StatusBadge } from '../common/Badge'
import { formatPurchaseStatus } from '../../services/purchaseService'

const STEPS = [
  { key: 'offer', label: 'Purchase Offer' },
  { key: 'negotiation', label: 'Negotiation & Terms' },
  { key: 'agreement', label: 'Sale Agreement' },
  { key: 'signature', label: 'E-Signatures' },
  { key: 'payment', label: 'Advance & Balance' },
  { key: 'closing', label: 'Registration & Handover' },
]

function stepIndexForStatus(status) {
  switch (status) {
    case 'VISIT_ACCEPTED':
    case 'PURCHASE_REQUESTED':
    case 'OFFER_UNDER_REVIEW':
      return 0
    case 'NEGOTIATION':
    case 'OFFER_ACCEPTED':
    case 'TERMS_CONFIRMED':
      return 1
    case 'AGREEMENT_DRAFT':
    case 'PENDING_BUYER_REVIEW':
      return 2
    case 'PENDING_BUYER_SIGNATURE':
    case 'PENDING_OWNER_SIGNATURE':
    case 'SIGNED':
      return 3
    case 'ADVANCE_PENDING':
    case 'PENDING_VERIFICATION':
    case 'ADVANCE_VERIFIED':
    case 'BALANCE_PENDING':
    case 'PAYMENT_REJECTED':
    case 'PAYMENT_COMPLETED':
      return 4
    case 'REGISTRATION_PENDING':
    case 'REGISTRATION_SCHEDULED':
    case 'REGISTRATION_IN_PROGRESS':
    case 'REGISTERED':
    case 'POSSESSION_PENDING':
    case 'TRANSACTION_COMPLETED':
      return 5
    default:
      return 0
  }
}

export default function PurchaseStepper({ status }) {
  const activeIdx = stepIndexForStatus(status)
  const isCompleted = status === 'TRANSACTION_COMPLETED'
  const isTerminal = ['OFFER_REJECTED', 'AGREEMENT_REJECTED', 'TRANSACTION_CANCELLED'].includes(status)

  return (
    <div className="rounded-xl border border-line bg-surface2/60 p-3.5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Transaction progress</p>
        <StatusBadge status={formatPurchaseStatus(status)} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {STEPS.map((step, idx) => {
          const done = isCompleted || (!isTerminal && idx < activeIdx)
          const current = !isCompleted && !isTerminal && idx === activeIdx
          return (
            <div
              key={step.key}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[10px] ${
                done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : current
                    ? 'border-accent/40 bg-accent-soft/60 font-semibold text-accent'
                    : 'border-line bg-surface text-muted'
              }`}
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : current
                      ? 'bg-accent text-white'
                      : 'bg-surface2 text-muted'
                }`}
              >
                {done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </span>
              <span className="truncate">{step.label}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
