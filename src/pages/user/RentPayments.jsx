import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  IndianRupee,
  Info,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  Wallet,
} from 'lucide-react'
import { getOwnerPaymentProfile, getPaymentSummary, listPayments, submitPayment } from '../../services/paymentService'
import { getTenantDashboard } from '../../services/analyticsService'
import { paymentSchema } from '../../validations'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Textarea from '../../components/common/Textarea'
import ImageUploader from '../../components/common/ImageUploader'
import PaymentTable from '../../components/payments/PaymentTable'
import PaymentCard from '../../components/payments/PaymentCard'
import ReceiptPreview from '../../components/payments/ReceiptPreview'
import Drawer from '../../components/common/Drawer'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import { StatusBadge } from '../../components/common/Badge'
import Badge from '../../components/common/Badge'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { downloadReceipt } from '../../utils/export'

export default function TenantPayments() {
  usePageTitle('Rent & payments')
  const { user } = useAuth()
  const [payOpen, setPayOpen] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [selected, setSelected] = useState(null)
  const [proof, setProof] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [periods] = useState(() => {
    const values = []
    const date = new Date()
    for (let index = 0; index < 4; index += 1) {
      const next = new Date(date.getFullYear(), date.getMonth() + index, 1)
      values.push(next.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }))
    }
    return values
  })

  const { data: payments = [], loading, reload } = useApi(() => listPayments({ tenantId: user.id, sort: 'newest' }), [user.id])
  const { data: summary, reload: reloadSummary } = useApi(() => getPaymentSummary({ tenantId: user.id }), [user.id])
  const { data: dashboard } = useApi(() => getTenantDashboard(user.id), [user.id])

  const property = dashboard?.property
  const agreement = dashboard?.agreement
  const nextDue = dashboard?.pendingPayment
  const { data: ownerPayment } = useApi(
    () => (property?.id || property?.ownerId) ? getOwnerPaymentProfile(property.id || property.ownerId) : Promise.resolve({ success: true, data: null }),
    [property?.id, property?.ownerId],
  )
  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      propertyId: property?.id || '',
      amount: property?.monthlyRent || '',
      method: 'UPI',
      transactionRef: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      period: periods[0] || '',
      notes: '',
    },
  })

  useEffect(() => {
    if (property) {
      reset((current) => ({
        ...current,
        propertyId: property.id,
        amount: property.monthlyRent || '',
      }))
    }
  }, [property, reset])

  const method = watch('method')

  const downloadQr = () => {
    if (!ownerPayment?.qrCode) {
      notify.info('QR unavailable', 'The owner has not uploaded a UPI QR code.')
      return
    }
    const link = document.createElement('a')
    link.href = ownerPayment.qrCode
    link.download = 'rentora-owner-upi-qr'
    document.body.appendChild(link)
    link.click()
    link.remove()
  }

  const copyUpi = async () => {
    if (!ownerPayment?.upiId) {
      notify.info('UPI details unavailable', 'Ask your property owner to add a registered UPI ID in Payment methods.')
      return
    }
    try {
      await navigator.clipboard.writeText(ownerPayment.upiId)
      notify.success('UPI ID copied')
    } catch {
      notify.info('UPI ID', ownerPayment.upiId)
    }
  }

  const upiLink = ownerPayment?.upiId
    ? `upi://pay?pa=${encodeURIComponent(ownerPayment.upiId)}&pn=${encodeURIComponent(ownerPayment.ownerName || 'Rentora property owner')}&am=${encodeURIComponent(String(nextDue?.amount || property?.monthlyRent || ''))}&cu=INR&tn=${encodeURIComponent(`Rent ${nextDue?.period || periods[0] || ''}`)}`
    : ''

  const openPayment = () => {
    reset({
      propertyId: property?.id || '',
      amount: nextDue?.amount || property?.monthlyRent || '',
      method: 'UPI',
      transactionRef: '',
      paymentDate: new Date().toISOString().slice(0, 10),
      period: nextDue?.period || periods[0] || '',
      notes: '',
    })
    setProof(null)
    setPayOpen(true)
  }

  const submit = async (values) => {
    setSubmitting(true)
    const response = await submitPayment(user.id, {
      ...values,
      propertyId: property?.id,
      proofFile: proof?.file || null,
      proofName: proof?.name || '',
      proofUrl: proof?.dataUrl || '',
    })
    setSubmitting(false)
    if (response.success) {
      notify.success('Payment submitted', 'Your submission is awaiting manual verification by the owner.')
      setPayOpen(false)
      reload()
      reloadSummary()
    } else notify.error('Could not submit payment', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Rent & payments"
        subtitle="Review your rent cycle, submit payment details and download receipts after owner verification."
        breadcrumbs={[{ label: 'Tenant', href: '/user/dashboard' }, { label: 'Rent & payments' }]}
        actions={<Button onClick={openPayment}><UploadCloud className="h-4 w-4" /> Submit payment</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Monthly rent" value={INR(summary?.monthlyRent || property?.monthlyRent || 0)} icon={Wallet} tone="brand" hint={`Due on ${property?.rentDueDay || 5}th`} />
        <StatCard label="Security deposit" value={INR(summary?.securityDeposits || agreement?.securityDeposit || 0)} icon={ShieldCheck} tone="green" hint="Held against the agreement" />
        <StatCard label="Pending amount" value={INR(summary?.pending || nextDue?.amount || 0)} icon={CreditCard} tone="amber" hint={`${summary?.verificationPending || 0} awaiting owner review`} />
        <StatCard label="Latest status" value={payments[0]?.status || '—'} icon={ReceiptText} tone={payments[0]?.status === 'Paid' ? 'green' : 'indigo'} hint={payments[0]?.period || 'No payment yet'} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-[14px] font-bold text-ink">Current rent cycle</h2>
              <p className="mt-0.5 text-[10px] text-muted">{property?.title || 'No active rental selected'}</p>
            </div>
            <StatusBadge status={nextDue?.status || (summary?.verificationPending ? 'Verification Pending' : 'Clear')} />
          </div>
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <div><p className="text-[9px] text-muted">Amount</p><p className="mt-1 text-lg font-bold text-ink">{INR(nextDue?.amount || property?.monthlyRent || 0)}</p></div>
            <div><p className="text-[9px] text-muted">Due date</p><p className="mt-1 text-[12px] font-semibold text-ink">{nextDue ? formatDate(nextDue.dueDate) : `${property?.rentDueDay || 5}th of this month`}</p></div>
            <div><p className="text-[9px] text-muted">Period</p><p className="mt-1 text-[12px] font-semibold text-ink">{nextDue?.period || periods[0]}</p></div>
          </div>
          {nextDue?.status === 'Rejected' ? (
            <div className="mx-4 mb-4 rounded-lg bg-danger-soft p-3"><p className="text-[10px] font-semibold text-danger">Your submission was rejected</p><p className="mt-1 text-[10px] text-danger/90">{nextDue.rejectionReason}</p></div>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
            <p className="flex items-center gap-1.5 text-[9.5px] text-muted"><Info className="h-3 w-3" /> Payments are confirmed manually by the owner.</p>
            <Button size="sm" onClick={openPayment}>Submit payment <UploadCloud className="h-3.5 w-3.5" /></Button>
          </div>
        </div>

        <div className="card p-4">
          <h2 className="font-display text-[13.5px] font-bold text-ink">How to pay</h2>
          <div className="mt-2.5 space-y-2.5">
            <div className="rounded-lg border border-line p-2.5">
              <div className="flex items-center gap-2"><Smartphone className="h-4 w-4 text-accent" /><p className="text-[10.5px] font-semibold text-ink">UPI · GPay · PhonePe</p></div>
            <div className="mt-2 rounded-lg bg-surface2 px-3 py-2 text-[10px]">
              <p className="text-[9px] text-muted">Owner</p>
              <p className="mt-0.5 font-semibold text-ink">{ownerPayment?.ownerName || 'Property owner'}</p>
              <p className="mt-1 text-[9px] text-muted">Amount to pay</p>
              <p className="mt-0.5 font-semibold text-ink">{INR(nextDue?.amount || property?.monthlyRent || 0)}</p>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded bg-surface2 px-2 py-1.5"><code className="truncate text-[9.5px] text-ink">{ownerPayment?.upiId || 'Owner has not added a UPI ID'}</code>{ownerPayment?.upiId ? <button type="button" onClick={copyUpi} className="text-muted hover:text-accent" aria-label="Copy owner UPI ID"><Copy className="h-3 w-3" /></button> : null}</div>
            {ownerPayment?.qrCode ? (
              <div className="mt-3 flex flex-col items-center">
                <div className="flex w-full items-center justify-center rounded-xl bg-white p-3">
                  <img
                    src={ownerPayment.qrCode}
                    alt={`UPI QR code for ${ownerPayment.ownerName || 'property owner'}`}
                    className="h-[240px] w-[240px] max-w-full object-contain sm:h-[280px] sm:w-[280px] lg:h-[300px] lg:w-[300px]"
                    decoding="async"
                    loading="eager"
                  />
                </div>
                <button type="button" onClick={downloadQr} className="btn-secondary btn-sm mt-2 w-full justify-center">
                  <Download className="h-3.5 w-3.5" /> Download QR
                </button>
              </div>
            ) : null}
            {upiLink ? <a href={upiLink} className="btn-secondary btn-sm mt-2 w-full justify-center"><Smartphone className="h-3.5 w-3.5" /> Pay using UPI App</a> : null}
            <p className="mt-1 text-[8.5px] leading-relaxed text-muted">Complete the transfer in your UPI app, then enter its transaction reference and upload proof here.</p>
            </div>
            <div className="rounded-lg border border-line p-2.5">
              <div className="flex items-center gap-2"><IndianRupee className="h-4 w-4 text-success" /><p className="text-[10.5px] font-semibold text-ink">Cash</p></div>
              <p className="mt-1 text-[8.5px] leading-relaxed text-muted">Hand over cash to the owner and record the payment here. The owner confirms receipt manually.</p>
            </div>
          </div>
          <div className="mt-2 rounded-lg bg-warning-soft p-2.5 text-[8.5px] leading-relaxed text-warning">Rentora does not move money or verify settlement automatically. Never share your UPI PIN, OTP or banking password.</div>
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
          <div><h2 className="font-display text-[13.5px] font-bold text-ink">Payment history</h2><p className="mt-0.5 text-[10px] text-muted">{payments.length} payment records</p></div>
          <Badge tone="neutral">INR</Badge>
        </div>
        {loading ? (
          <LoadingState variant="table" rows={5} />
        ) : payments.length ? (
          <>
            <div className="hidden md:block"><PaymentTable payments={payments} perspective="tenant" onReceipt={setReceipt} onView={setSelected} /></div>
            <div className="space-y-3 p-3 md:hidden">{payments.map((payment) => <PaymentCard key={payment.id} payment={payment} perspective="tenant" onView={setSelected} onReceipt={setReceipt} />)}</div>
          </>
        ) : <EmptyState icon={ReceiptText} title="No payment records yet" description="Submit your first rent payment after completing the transfer in your UPI app or paying cash." />}
      </div>

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Submit rent payment"
        description="Record a payment that you have already made. The owner will verify it manually."
        size="md"
      >
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <div className="rounded-xl bg-accent-soft/60 p-3">
            <p className="text-[10px] font-semibold text-ink">{property?.title}</p>
            <p className="mt-0.5 text-[9px] text-muted">Transfer the money in your UPI app or hand over cash before submitting this record. No payment is processed here.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Amount (₹)" type="number" required error={errors.amount?.message} {...register('amount')} />
            <Select label="Rent period" required error={errors.period?.message} options={periods} {...register('period')} />
            <Select label="Payment method" required error={errors.method?.message} options={['UPI', 'Cash', 'Other']} {...register('method')} />
            <Input label="Payment date" type="date" required error={errors.paymentDate?.message} {...register('paymentDate')} />
          </div>
          {method === 'UPI' ? <Input label="UPI transaction reference" required placeholder="e.g. UPI-427894512093" error={errors.transactionRef?.message} hint="Copy the reference from your UPI app." {...register('transactionRef')} /> : null}
          {method === 'Cash' ? <Input label="Cash reference / receipt note" placeholder="Optional — e.g. receipt number" {...register('transactionRef')} /> : null}
          <div>
            <p className="label">Payment screenshot</p>
            <ImageUploader value={proof} onChange={setProof} hint="Optional payment proof. JPG/PNG/WEBP, max 5 MB." />
          </div>
          <Textarea label="Note (optional)" rows={2} placeholder="Anything the owner should know about this payment." {...register('notes')} />
          <div className="rounded-lg bg-warning-soft p-3 text-[9px] leading-relaxed text-warning">
            Submitting this form does not verify that money was received. The owner must review the reference and confirm receipt.
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPayOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}><UploadCloud className="h-4 w-4" /> Submit for verification</Button>
          </div>
        </form>
      </Modal>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Payment details" description={selected?.period} size="md">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] uppercase tracking-wide text-muted">Amount</p><p className="mt-1 font-display text-2xl font-bold text-ink">{INR(selected.amount)}</p></div><StatusBadge status={selected.status} /></div>
            <div className="mt-4 space-y-2 rounded-xl border border-line p-3 text-[10.5px]">
              {[['Property', selected.property?.title], ['Period', selected.period], ['Due date', formatDate(selected.dueDate)], ['Payment date', formatDate(selected.paymentDate)], ['Method', selected.method || '—'], ['Reference', selected.transactionRef || '—'], ['Submitted', formatDateTime(selected.submittedAt)], ['Verified by', selected.verifiedBy || 'Awaiting owner review']].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0"><span className="text-muted">{label}</span><span className="max-w-[62%] break-all text-right font-medium text-ink">{value || '—'}</span></div>
              ))}
            </div>
            {selected.proofUrl ? <div className="mt-3"><p className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-muted">Submitted proof</p><AuthorizedImage src={selected.proofUrl} alt="Payment proof" className="max-h-[280px] w-full rounded-xl border border-line object-contain" /></div> : null}
            {selected.rejectionReason ? <div className="mt-3 rounded-lg bg-danger-soft p-3"><p className="text-[9.5px] font-semibold text-danger">Rejection reason</p><p className="mt-1 text-[10px] text-danger/90">{selected.rejectionReason}</p></div> : null}
            <div className="mt-4 flex gap-2">{selected.status === 'Paid' ? <Button size="sm" onClick={() => downloadReceipt(selected, selected.property, selected.owner, selected.tenant)}><Download className="h-3.5 w-3.5" /> Download receipt</Button> : null}<Button size="sm" variant="secondary" onClick={() => setSelected(null)}>Close</Button></div>
          </div>
        ) : null}
      </Drawer>

      <ReceiptPreview open={Boolean(receipt)} onClose={() => setReceipt(null)} payment={receipt} />
    </div>
  )
}
