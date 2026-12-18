import { Download, ShieldCheck } from 'lucide-react'
import Modal from '../common/Modal'
import Button from '../common/Button'
import { StatusBadge } from '../common/Badge'
import { formatDate, INR } from '../../utils/format'
import { downloadReceipt } from '../../utils/export'
import { downloadPaymentReceiptPdf } from '../../services/paymentService'

export default function ReceiptPreview({ open, onClose, payment }) {
  if (!payment) return null
  const property = payment.property
  const owner = payment.owner
  const tenant = payment.tenant
  const verified = payment.status === 'Paid'

  const handleDownload = async () => {
    if (verified && payment.id && localStorage.getItem('rentora_access_token')) {
      const res = await downloadPaymentReceiptPdf(
        payment.id,
        `rent-receipt-${payment.receiptNumber || payment.id.slice(0, 8)}.pdf`,
      )
      if (res.success) return
    }
    downloadReceipt(payment, property, owner, tenant)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Payment acknowledgement"
      description={payment.receiptNumber ? `Receipt #${payment.receiptNumber}` : 'Application-generated payment acknowledgement'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={handleDownload}>
            <Download className="h-4 w-4" /> Download PDF
          </Button>
        </>
      }
    >
      <div className="rounded-xl border border-line bg-surface p-5">
        <div className="flex items-start justify-between gap-4 border-b border-dashed border-line pb-4">
          <div>
            <p className="font-display text-sm font-bold text-ink">Rentora</p>
            <p className="mt-0.5 text-[10.5px] text-muted">Rent payment acknowledgement</p>
          </div>
          <StatusBadge status={verified ? 'Verified' : payment.status} />
        </div>
        <div className="py-5 text-center">
          <p className="text-[10.5px] uppercase tracking-wider text-muted">Amount</p>
          <p className="mt-1 font-display text-3xl font-bold text-ink">{INR(payment.amount)}</p>
          <p className="mt-1 text-[11px] text-muted">{payment.period}</p>
          {!verified ? (
            <p className="mx-auto mt-2 max-w-xs rounded-lg bg-warning-soft px-3 py-1.5 text-[10px] leading-relaxed text-warning">
              This payment has not been fully verified. This preview is not proof of settlement.
            </p>
          ) : null}
        </div>
        <dl className="space-y-2.5 border-t border-dashed border-line pt-4 text-[11px]">
          {payment.receiptNumber ? (
            <div className="flex justify-between gap-3"><dt className="text-muted">Receipt number</dt><dd className="text-right font-semibold text-ink">{payment.receiptNumber}</dd></div>
          ) : null}
          <div className="flex justify-between gap-3"><dt className="text-muted">Property</dt><dd className="max-w-[65%] text-right font-medium text-ink">{property?.title || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Paid by</dt><dd className="text-right font-medium text-ink">{tenant?.name || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Paid to</dt><dd className="text-right font-medium text-ink">{owner?.name || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Payment date</dt><dd className="text-right font-medium text-ink">{formatDate(payment.paymentDate)}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Method</dt><dd className="text-right font-medium text-ink">{payment.method || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">UTR / Reference</dt><dd className="max-w-[65%] break-all text-right font-medium text-ink">{payment.transactionRef || '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-muted">Verified</dt><dd className="text-right font-medium text-ink">{verified ? formatDate(payment.verifiedAt) || 'Owner verified' : 'Pending'}</dd></div>
        </dl>
        <p className="mt-4 flex items-start gap-1.5 border-t border-dashed border-line pt-3 text-[9.5px] leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" />
          Application-generated acknowledgement. It is not a bank-issued receipt. UPI payments are completed in an external UPI app and manually confirmed by the owner.
        </p>
      </div>
    </Modal>
  )
}
