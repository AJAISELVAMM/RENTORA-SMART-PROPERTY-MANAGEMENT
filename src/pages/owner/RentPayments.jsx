import { useMemo, useState } from 'react'
import {
  AlertCircle,
  Check,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  Wallet,
  X,
} from 'lucide-react'
import { approvePayment, getPaymentSummary, listPayments, rejectPayment } from '../../services/paymentService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import SearchBar from '../../components/common/SearchBar'
import PaymentTable from '../../components/payments/PaymentTable'
import PaymentCard from '../../components/payments/PaymentCard'
import ReceiptPreview from '../../components/payments/ReceiptPreview'
import Drawer from '../../components/common/Drawer'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import { StatusBadge } from '../../components/common/Badge'
import Textarea from '../../components/common/Textarea'
import Pagination from '../../components/common/Pagination'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { downloadReceipt } from '../../utils/export'

const statuses = ['all', 'Verification Pending', 'Paid', 'Pending', 'Rejected', 'Overdue']

export default function RentPayments() {
  usePageTitle('Rent & payments')
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [status, setStatus] = useState('all')
  const [method, setMethod] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selected, setSelected] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [approveTarget, setApproveTarget] = useState(null)
  const [busy, setBusy] = useState(false)

  const { data: payments = [], loading, reload } = useApi(() => listPayments({ ownerId: user.id, search: debounced }), [user.id, debounced])
  const { data: summary, reload: reloadSummary } = useApi(() => getPaymentSummary({ ownerId: user.id }), [user.id])

  const filtered = useMemo(() => {
    let items = [...payments]
    if (status !== 'all') items = items.filter((item) => item.status === status)
    if (method !== 'all') items = items.filter((item) => item.method === method)
    return items
  }, [payments, status, method])

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize)

  const refreshAll = () => {
    reload()
    reloadSummary()
  }

  const approve = async (payment) => {
    setBusy(true)
    const response = await approvePayment(payment.id, user.name)
    setBusy(false)
    if (response.success) {
      notify.success('Payment confirmed', 'The payment is marked as received. The tenant can download a receipt.')
      refreshAll()
      setSelected(response.data)
      setApproveTarget(null)
    } else notify.error('Could not confirm payment', response.message)
  }

  const reject = async () => {
    if (!rejectReason.trim()) {
      notify.error('Add a reason', 'The tenant needs a clear reason before resubmitting.')
      return
    }
    setBusy(true)
    const response = await rejectPayment(rejectTarget.id, rejectReason, user.name)
    setBusy(false)
    if (response.success) {
      notify.success('Payment rejected', 'The tenant can see your reason in their payment history.')
      setRejectTarget(null)
      setRejectReason('')
      setSelected(null)
      refreshAll()
    } else notify.error('Could not reject payment', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Rent & payments"
        subtitle="Review rent submissions, verify transaction details and confirm receipt manually. No bank connection is used."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Rent & payments' }]}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        <StatCard label="Monthly rent" value={INR(summary?.monthlyRent || 0, { compact: true })} icon={Wallet} tone="brand" hint="From occupied rentals" />
        <StatCard label="Collected" value={INR(summary?.collected || 0, { compact: true })} icon={Check} tone="green" hint="Owner-confirmed records" />
        <StatCard label="Pending" value={INR(summary?.pending || 0, { compact: true })} icon={Clock3} tone="amber" hint={`${summary?.verificationPending || 0} awaiting review`} />
        <StatCard label="Overdue" value={summary?.overdue || 0} icon={AlertCircle} tone="red" hint="Past-due rent records" />
        <StatCard label="Deposits" value={INR(summary?.securityDeposits || 0, { compact: true })} icon={FileCheck2} tone="indigo" hint="Active agreements" />
      </div>

      {summary?.verificationPending ? (
        <div className="mt-4 flex flex-col gap-2 rounded-xl border border-warning/20 bg-warning-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[10.5px] text-ink"><strong>{summary.verificationPending} submission{summary.verificationPending > 1 ? 's' : ''}</strong> need manual verification. Review the reference and proof before confirming receipt.</p>
          <button type="button" onClick={() => setStatus('Verification Pending')} className="shrink-0 text-[10px] font-semibold text-warning hover:underline">Show pending →</button>
        </div>
      ) : null}

      <div className="card mt-4">
        <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search period, tenant, property or reference…" className="flex-1" />
          <select aria-label="Payment status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }} className="input h-9 w-auto py-1.5 text-[11px]">
            {statuses.map((item) => <option key={item} value={item}>{item === 'all' ? 'All statuses' : item}</option>)}
          </select>
          <select aria-label="Payment method" value={method} onChange={(event) => setMethod(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
            <option value="all">All methods</option>
            <option value="UPI">UPI</option>
            <option value="Cash">Cash</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="card"><LoadingState variant="table" rows={6} /></div>
        ) : paginated.length ? (
          <>
            <div className="card hidden overflow-hidden md:block">
              <PaymentTable
                payments={paginated}
                perspective="owner"
                onView={setSelected}
                onApprove={approve}
                onReject={setRejectTarget}
                onReceipt={setReceipt}
              />
              <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="payments" />
            </div>
            <div className="space-y-3 md:hidden">
              {paginated.map((payment) => (
                <PaymentCard key={payment.id} payment={payment} perspective="owner" onView={setSelected} onApprove={approve} onReject={setRejectTarget} onReceipt={setReceipt} />
              ))}
              <div className="overflow-hidden rounded-xl border border-line bg-surface">
                <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="payments" />
              </div>
            </div>
          </>
        ) : (
          <div className="card"><EmptyState icon={Wallet} title="No payments found" description="Try a different status, method or search term. Rent submissions will appear here." /></div>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-line bg-surface p-3.5">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold text-ink"><FileCheck2 className="h-3.5 w-3.5 text-accent" /> How confirmation works</p>
        <p className="mt-1 text-[9.5px] leading-relaxed text-muted">
          The tenant records a UPI or cash payment and uploads proof. You review the reference and manually approve or reject it.
          An acknowledgement receipt is generated after confirmation.
        </p>
      </div>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Review payment" description={selected ? `${selected.period} · ${selected.tenant?.name}` : ''} size="md">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[9px] uppercase tracking-wide text-muted">Amount submitted</p><p className="mt-1 font-display text-2xl font-bold text-ink">{INR(selected.amount)}</p></div>
              <StatusBadge status={selected.status} />
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-line p-3 text-[10.5px]">
              {[
                ['Tenant', selected.tenant?.name],
                ['Property', selected.property?.title],
                ['Period', selected.period],
                ['Payment date', formatDate(selected.paymentDate)],
                ['Method', selected.method || '—'],
                ['Reference', selected.transactionRef || '—'],
                ['Submitted', formatDateTime(selected.submittedAt)],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <span className="text-muted">{label}</span><span className="max-w-[62%] break-all text-right font-medium text-ink">{value || '—'}</span>
                </div>
              ))}
            </div>

            {selected.proofUrl ? (
              <div className="mt-4">
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-wider text-muted">Submitted proof</p>
                <AuthorizedImage src={selected.proofUrl} alt="Payment proof" className="max-h-[300px] w-full rounded-xl border border-line object-contain" />
                <p className="mt-1.5 text-center text-[8.5px] text-muted">Uploaded payment proof. Verify against your bank or UPI statement before approving.</p>
              </div>
            ) : (
              <div className="mt-4 rounded-lg bg-surface2 px-3 py-4 text-center text-[10px] text-muted">No proof file was attached to this record.</div>
            )}

            {selected.rejectionReason ? (
              <div className="mt-3 rounded-lg border border-danger/20 bg-danger-soft p-3">
                <p className="text-[10px] font-semibold text-danger">Rejected</p>
                <p className="mt-1 text-[10px] leading-relaxed text-danger/90">{selected.rejectionReason}</p>
              </div>
            ) : null}

            <div className="mt-4 rounded-lg bg-warning-soft p-3 text-[9px] leading-relaxed text-warning">
              Confirm only after checking the reference, amount, date and proof against your records. Do not claim bank verification from this screen.
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              {selected.status === 'Verification Pending' ? (
                <>
                  <Button onClick={() => setApproveTarget(selected)}><Check className="h-4 w-4" /> Confirm received</Button>
                  <Button variant="danger" onClick={() => { setRejectTarget(selected); setRejectReason(''); }}><X className="h-4 w-4" /> Reject</Button>
                </>
              ) : null}
              {selected.status === 'Paid' ? (
                <Button onClick={() => downloadReceipt(selected, selected.property, selected.owner, selected.tenant)}><Download className="h-4 w-4" /> Download PDF receipt</Button>
              ) : null}
              <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Confirm actual credit?"
        description="Approve only after you have checked your bank account or UPI transaction history."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproveTarget(null)}>Cancel</Button>
            <Button onClick={() => approve(approveTarget)} loading={busy}>Have verified — approve</Button>
          </>
        }
      >
        <p className="rounded-lg bg-warning-soft p-3 text-[10px] leading-relaxed text-warning">
          Have you verified that this amount was actually credited to your account, and that the amount and transaction reference match?
        </p>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject this payment?"
        description="The tenant will see your reason and can resubmit with corrected details."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={reject} loading={busy}>Reject payment</Button>
          </>
        }
      >
        <Textarea label="Reason" required rows={4} value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} placeholder="e.g. The transaction reference does not match the amount received." />
      </Modal>

      <ReceiptPreview open={Boolean(receipt)} onClose={() => setReceipt(null)} payment={receipt} />
    </div>
  )
}
