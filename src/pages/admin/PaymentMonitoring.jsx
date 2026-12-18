import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  BadgeIndianRupee,
  Download,
  Eye,
  Landmark,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { listPayments } from '../../services/paymentService'
import { listReports } from '../../services/enquiryService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import SearchBar from '../../components/common/SearchBar'
import PaymentTable from '../../components/payments/PaymentTable'
import Drawer from '../../components/common/Drawer'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { exportCsv } from '../../utils/export'
import { notify } from '../../components/common/Toast'

const statusFilters = ['all', 'Paid', 'Verification Pending', 'Pending', 'Rejected', 'Overdue']

export default function PaymentMonitoring() {
  usePageTitle('Payment monitoring')
  const [mode, setMode] = useState('records')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [status, setStatus] = useState('all')
  const [method, setMethod] = useState('all')
  const [type, setType] = useState('all')
  const [selected, setSelected] = useState(null)
  const { data: payments = [], loading } = useApi(() => listPayments({ sort: 'newest' }), [])
  const { data: reports = [] } = useApi(() => listReports({}), [])
  const paymentReports = reports.filter((report) => report.kind === 'Payment dispute')

  const filtered = useMemo(() => {
    let items = [...payments]
    if (status !== 'all') items = items.filter((item) => item.status === status)
    if (method !== 'all') items = items.filter((item) => item.method === method)
    if (type !== 'all') items = items.filter((item) => item.type === type)
    if (debounced) {
      const q = debounced.toLowerCase()
      items = items.filter((item) =>
        [item.period, item.transactionRef, item.property?.title, item.tenant?.name, item.owner?.name, item.status, item.method]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
    }
    return items
  }, [payments, status, method, type, debounced])

  const stats = useMemo(() => ({
    totalRecords: payments.length,
    totalValue: payments.filter((item) => item.status === 'Paid').reduce((sum, item) => sum + item.amount, 0),
    pending: payments.filter((item) => item.status === 'Verification Pending').length,
    rejected: payments.filter((item) => item.status === 'Rejected').length,
    cash: payments.filter((item) => item.method === 'Cash').length,
    disputes: paymentReports.filter((report) => report.status !== 'Resolved').length,
  }), [payments, paymentReports])

  const exportPayments = () => {
    exportCsv('smart-property-payment-monitoring.csv', [
      { label: 'Period', key: 'period' },
      { label: 'Property', value: (row) => row.property?.title || '' },
      { label: 'Owner', value: (row) => row.owner?.name || '' },
      { label: 'Tenant / buyer', value: (row) => row.tenant?.name || row.buyer?.name || '' },
      { label: 'Amount', key: 'amount' },
      { label: 'Due date', key: 'dueDate' },
      { label: 'Payment date', key: 'paymentDate' },
      { label: 'Method', key: 'method' },
      { label: 'Reference', key: 'transactionRef' },
      { label: 'Status', key: 'status' },
    ], filtered)
    notify.success('CSV exported', 'Filtered payment metadata was exported. Bank credentials are never included.')
  }

  return (
    <div>
      <PageHeader
        title="Payment monitoring"
        subtitle="Oversee recorded rent and sale payment metadata. Owners manually confirm receipt; the platform does not access bank credentials."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Payments' }]}
        actions={<Button variant="secondary" onClick={exportPayments}><Download className="h-4 w-4" /> Export records</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Payment records" value={stats.totalRecords} icon={Wallet} tone="brand" hint="Demo transaction metadata" />
        <StatCard label="Owner-confirmed value" value={INR(stats.totalValue, { compact: true })} icon={BadgeIndianRupee} tone="green" hint="Marked paid in demo data" />
        <StatCard label="Awaiting verification" value={stats.pending} icon={TrendingUp} tone="amber" hint="Owner action required" />
        <StatCard label="Open disputes" value={stats.disputes} icon={ShieldAlert} tone="red" hint={`${stats.rejected} rejected records`} />
      </div>

      <div className="mt-4 rounded-xl border border-warning/20 bg-warning-soft p-3.5">
        <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-warning"><Landmark className="h-3.5 w-3.5" /> Payment monitoring scope</p>
        <p className="mt-1 text-[10px] leading-relaxed text-warning/90">
          These records are submitted by users and confirmed manually by owners. Admin can review metadata and uploaded proof,
          but cannot access bank credentials or automatically verify UPI or bank settlement.
        </p>
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex gap-1 border-b border-line px-4 pt-3">
          <button type="button" onClick={() => setMode('records')} className={`border-b-2 px-3 py-2.5 text-[11.5px] font-semibold ${mode === 'records' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}>
            Payment records <span className="ml-1 rounded-full bg-surface2 px-1.5 py-0.5 text-[9px]">{payments.length}</span>
          </button>
          <button type="button" onClick={() => setMode('reported')} className={`border-b-2 px-3 py-2.5 text-[11.5px] font-semibold ${mode === 'reported' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}>
            Reported transactions <span className="ml-1 rounded-full bg-danger-soft px-1.5 py-0.5 text-[9px] text-danger">{paymentReports.length}</span>
          </button>
        </div>
        {mode === 'records' ? (
          <>
            <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
              <SearchBar value={search} onChange={setSearch} placeholder="Search period, reference, tenant, owner or property…" className="flex-1" />
              <select aria-label="Payment status" value={status} onChange={(event) => setStatus(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                {statusFilters.map((item) => <option key={item} value={item}>{item === 'all' ? 'All statuses' : item}</option>)}
              </select>
              <select aria-label="Payment method" value={method} onChange={(event) => setMethod(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                <option value="all">All methods</option>
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Other">Other</option>
              </select>
              <select aria-label="Payment type" value={type} onChange={(event) => setType(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                <option value="all">All types</option>
                <option value="Rent">Rent</option>
                <option value="Sale booking">Sale booking</option>
              </select>
            </div>
            {loading ? (
              <LoadingState variant="table" rows={6} />
            ) : filtered.length ? (
              <PaymentTable payments={filtered} perspective="admin" onView={setSelected} />
            ) : (
              <EmptyState icon={Wallet} title="No payment records found" description="Try clearing the filters or searching a different reference." />
            )}
          </>
        ) : (
          <div>
            {paymentReports.length ? (
              <div className="divide-y divide-line">
                {paymentReports.map((report) => (
                  <div key={report.id} className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger"><AlertTriangle className="h-4 w-4" /></span>
                      <div>
                        <p className="text-[11.5px] font-semibold text-ink">{report.subject}</p>
                        <p className="mt-0.5 max-w-2xl text-[10px] leading-relaxed text-muted">{report.description}</p>
                        <p className="mt-1 text-[9px] text-muted">Reported by {report.reporterName} · {formatDate(report.createdAt)}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 pl-11 sm:pl-0">
                      <StatusBadge status={report.status} />
                      <Badge tone={report.priority === 'High' ? 'danger' : 'warning'}>{report.priority}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={ShieldAlert} title="No reported transactions" description="Payment disputes will appear here when users report a transaction discrepancy." />
            )}
          </div>
        )}
      </div>
      <p className="mt-3 text-[9.5px] leading-relaxed text-muted">
        Demo records only. No banking data is fetched or stored. Real payment reconciliation requires an authorised payment
        provider and server-side verification.
      </p>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Payment record" description={selected ? `${selected.period} · ${selected.type}` : ''} size="md">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] uppercase tracking-wide text-muted">Amount</p>
                <p className="mt-1 font-display text-2xl font-bold text-ink">{INR(selected.amount)}</p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            <div className="mt-4 space-y-2.5 rounded-xl border border-line p-3 text-[11px]">
              {[
                ['Property', selected.property?.title],
                ['Owner', selected.owner?.name],
                ['Tenant / buyer', selected.tenant?.name || selected.buyer?.name || '—'],
                ['Due date', formatDate(selected.dueDate)],
                ['Payment date', formatDate(selected.paymentDate)],
                ['Method', selected.method || '—'],
                ['Transaction reference', selected.transactionRef || '—'],
                ['Submitted', formatDateTime(selected.submittedAt)],
                ['Verified by', selected.verifiedBy || 'Pending owner review'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <span className="text-muted">{label}</span>
                  <span className="max-w-[65%] break-words text-right font-medium text-ink">{value || '—'}</span>
                </div>
              ))}
            </div>

            {selected.rejectionReason ? (
              <div className="mt-3 rounded-lg border border-danger/20 bg-danger-soft p-3">
                <p className="text-[10px] font-semibold text-danger">Owner rejection reason</p>
                <p className="mt-1 text-[10px] leading-relaxed text-danger/90">{selected.rejectionReason}</p>
              </div>
            ) : null}

            {selected.proofUrl ? (
              <div className="mt-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Uploaded proof</p>
                <AuthorizedImage src={selected.proofUrl} alt="Payment proof" className="mx-auto max-h-[260px] rounded-xl border border-line" />
              </div>
            ) : null}

            <div className="mt-4 rounded-lg bg-surface2 p-3">
              <p className="text-[9.5px] leading-relaxed text-muted">
                Admin view is read-only. Only the owner can confirm or reject a submission after reviewing the reference and
                proof. No automatic bank verification is performed.
              </p>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
