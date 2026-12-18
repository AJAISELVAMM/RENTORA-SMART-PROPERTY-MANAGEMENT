import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSignature,
  FileText,
  History,
  IndianRupee,
  Mail,
  MapPin,
  PenLine,
  Phone,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import {
  acceptRentalRequest,
  listRentalRequests,
  listTenanciesForOwner,
  modifyRentalRequestTerms,
  rejectRentalRequest,
  terminateRental,
} from '../../services/rentalService'
import {
  activateAgreement,
  downloadAgreementFile,
  initiateAgreementRenewal,
  listAgreements,
  recordSignature,
  reviseAgreement,
} from '../../services/agreementService'
import {
  approvePayment,
  downloadPaymentReceiptPdf,
  getOwnerPaymentProfile,
  listPayments,
  rejectPayment,
} from '../../services/paymentService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import StatCard from '../../components/common/StatCard'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import Textarea from '../../components/common/Textarea'
import SearchBar from '../../components/common/SearchBar'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import AgreementCard from '../../components/agreement/AgreementCard'
import AgreementPreview from '../../components/agreement/AgreementPreview'
import AgreementTimeline from '../../components/agreement/AgreementTimeline'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import SignaturePad from '../../components/agreement/SignaturePad'
import ReceiptPreview from '../../components/payments/ReceiptPreview'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { downloadAgreement } from '../../utils/export'
import { notify } from '../../components/common/Toast'

const VALID_TABS = new Set(['requests', 'tenants', 'agreements', 'payments', 'history'])

function formatRequestStatus(status) {
  const map = {
    PENDING: 'Pending',
    OWNER_ACCEPTED: 'Owner Accepted',
    OWNER_REJECTED: 'Owner Rejected',
    TERMS_UPDATED: 'Terms Updated',
    TENANT_ACCEPTED: 'Tenant Accepted',
    TENANT_REJECTED: 'Tenant Rejected',
    AGREEMENT_PENDING: 'Agreement Pending',
    ACTIVE: 'Active',
  }
  return map[String(status || '').toUpperCase()] || status || 'Pending'
}

export default function OwnerRentalManagement() {
  usePageTitle('Rental Management')
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const initialTab = VALID_TABS.has(params.get('tab')) ? params.get('tab') : 'requests'
  const [tab, setTab] = useState(initialTab)
  const [busyId, setBusyId] = useState('')

  // Request modals
  const [rejectReqTarget, setRejectReqTarget] = useState(null)
  const [rejectReqReason, setRejectReqReason] = useState('')
  const [modifyTarget, setModifyTarget] = useState(null)
  const [modifyForm, setModifyForm] = useState({
    requestedRent: '',
    securityDeposit: '',
    rentalDurationMonths: '11',
    expectedMoveInDate: '',
    rentDueDay: '5',
    ownerNotes: '',
  })

  // Tenancy actions
  const [selectedTenancy, setSelectedTenancy] = useState(null)
  const [terminateTarget, setTerminateTarget] = useState(null)
  const [renewTarget, setRenewTarget] = useState(null)
  const [renewForm, setRenewForm] = useState({
    requestedRent: '',
    securityDeposit: '',
    rentalDurationMonths: '11',
    proposedStartDate: '',
    rentDueDay: '5',
    ownerNotes: '',
  })

  // Agreement drawer/modals
  const [agreementFilter, setAgreementFilter] = useState('All')
  const [selectedAgreementId, setSelectedAgreementId] = useState(null)
  const [signOpen, setSignOpen] = useState(false)
  const [reviseOpen, setReviseOpen] = useState(false)
  const [revisedTerms, setRevisedTerms] = useState('')

  // Payment verification & history
  const [selectedPayment, setSelectedPayment] = useState(null)
  const [approveTarget, setApproveTarget] = useState(null)
  const [rejectPayTarget, setRejectPayTarget] = useState(null)
  const [rejectPayReason, setRejectPayReason] = useState('')
  const [receipt, setReceipt] = useState(null)

  // History filters
  const [histSearch, setHistSearch] = useState('')
  const [histProperty, setHistProperty] = useState('all')
  const [histTenant, setHistTenant] = useState('all')
  const [histMonth, setHistMonth] = useState('')
  const [histStatus, setHistStatus] = useState('all')

  const { data: requests = [], loading: reqLoading, reload: reloadRequests } = useApi(
    () => listRentalRequests(),
    [user.id],
  )
  const { data: tenancies = [], loading: tenanciesLoading, reload: reloadTenancies } = useApi(
    () => listTenanciesForOwner(user.id),
    [user.id],
  )
  const { data: agreements = [], loading: agLoading, reload: reloadAgreements } = useApi(
    () => listAgreements({ ownerId: user.id }),
    [user.id],
  )
  const { data: payments = [], loading: payLoading, reload: reloadPayments } = useApi(
    () => listPayments({ ownerId: user.id }),
    [user.id],
  )
  const { data: ownerUpi } = useApi(() => getOwnerPaymentProfile(user.id), [user.id])

  const openInitiateRenewal = (agOrTenancy) => {
    const agId = agOrTenancy?.agreementSummary?.id || agOrTenancy?.id
    if (!agId) {
      notify.error('No agreement found', 'A rental agreement is required to initiate renewal.')
      return
    }
    const endIso = agOrTenancy?.endDate || agOrTenancy?.agreementSummary?.end_date || new Date().toISOString().slice(0, 10)
    const nextDay = new Date(`${endIso}T00:00:00`)
    nextDay.setDate(nextDay.getDate() + 1)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const startIso = (nextDay > today ? nextDay : today).toISOString().slice(0, 10)
    setRenewForm({
      requestedRent: String(Math.round(agOrTenancy.monthlyRent || 0)),
      securityDeposit: String(Math.round(agOrTenancy.securityDeposit || 0)),
      rentalDurationMonths: String(agOrTenancy.rentalDurationMonths || 11),
      proposedStartDate: startIso,
      rentDueDay: String(agOrTenancy.rentDueDay || 5),
      ownerNotes: '',
    })
    setRenewTarget({
      agreementId: agId,
      agreementNumber: agOrTenancy.agreementNumber || agOrTenancy.agreementSummary?.agreement_number || '',
      propertyTitle: agOrTenancy.property?.title || 'Rental Property',
      tenantName: agOrTenancy.tenant?.name || 'Tenant',
      endDate: endIso,
    })
  }

  useEffect(() => {
    const qTab = params.get('tab')
    if (qTab && VALID_TABS.has(qTab) && qTab !== tab) {
      setTab(qTab)
    }
    const qAgId = params.get('agreementId')
    if (qAgId) {
      setSelectedAgreementId(qAgId)
    }
    const qRenewAgId = params.get('renewAgreementId')
    if (qRenewAgId && agreements.length) {
      const ag = agreements.find((a) => a.id === qRenewAgId)
      if (ag) openInitiateRenewal(ag)
    }
    const qTenancyId = params.get('tenancyId')
    if (qTenancyId && tenancies.length) {
      const t = tenancies.find((item) => item.rentalContractId === qTenancyId || item.id === qTenancyId)
      if (t) setSelectedTenancy(t)
    }
  }, [params, agreements.length, tenancies.length])

  const switchTab = (nextTab) => {
    setTab(nextTab)
    const next = new URLSearchParams(params)
    next.set('tab', nextTab)
    setParams(next, { replace: true })
    if (nextTab === 'requests') reloadRequests()
    else if (nextTab === 'tenants') reloadTenancies()
    else if (nextTab === 'agreements') reloadAgreements()
    else if (nextTab === 'payments' || nextTab === 'history') reloadPayments()
  }

  const refreshAll = () => {
    reloadRequests()
    reloadTenancies()
    reloadAgreements()
    reloadPayments()
  }

  const rentPayments = useMemo(
    () => payments.filter((p) => p.type === 'Rent'),
    [payments],
  )
  const pendingVerificationPayments = useMemo(
    () => rentPayments.filter((p) => p.status === 'Verification Pending'),
    [rentPayments],
  )
  const activeTenancies = useMemo(
    () => tenancies.filter((t) => ['ACTIVE', 'PENDING_AGREEMENT', 'PENDING_ACTIVATION'].includes(String(t.contractStatus || '').toUpperCase())),
    [tenancies],
  )
  const expiredOrPastTenancies = useMemo(
    () => tenancies.filter((t) => ['EXPIRED', 'COMPLETED', 'TERMINATED'].includes(String(t.contractStatus || '').toUpperCase())),
    [tenancies],
  )
  const selectedAgreement = agreements.find((a) => a.id === selectedAgreementId) || null

  useEffect(() => {
    if (selectedAgreement) {
      setRevisedTerms(selectedAgreement.terms?.join('\n') || '')
    }
  }, [selectedAgreement])

  // Request actions
  const handleAcceptRequest = async (req) => {
    setBusyId(`accept-${req.id}`)
    const res = await acceptRentalRequest(req.id)
    setBusyId('')
    if (res.success) {
      notify.success('Rental request accepted', 'Agreement generated and sent for signatures.')
      refreshAll()
      if (res.data?.rental_agreement_id) {
        setSelectedAgreementId(res.data.rental_agreement_id)
        switchTab('agreements')
      }
    } else {
      notify.error('Could not accept request', res.message)
    }
  }

  const openModifyModal = (req) => {
    setModifyForm({
      requestedRent: String(Math.round(req.requested_rent || 0)),
      securityDeposit: String(Math.round(req.security_deposit || 0)),
      rentalDurationMonths: String(req.rental_duration_months || 11),
      expectedMoveInDate: req.expected_move_in_date || new Date().toISOString().slice(0, 10),
      rentDueDay: String(req.rent_due_day || 5),
      ownerNotes: req.owner_notes || '',
    })
    setModifyTarget(req)
  }

  const handleModifySubmit = async (e) => {
    e.preventDefault()
    if (!modifyTarget) return
    setBusyId(`modify-${modifyTarget.id}`)
    const res = await modifyRentalRequestTerms(modifyTarget.id, modifyForm)
    setBusyId('')
    if (res.success) {
      notify.success('Updated terms sent', 'The tenant must accept or reject the updated rental terms.')
      setModifyTarget(null)
      reloadRequests()
    } else {
      notify.error('Could not update terms', res.message)
    }
  }

  const handleRejectRequestSubmit = async (e) => {
    e.preventDefault()
    if (!rejectReqTarget || !rejectReqReason.trim()) return
    setBusyId(`reject-${rejectReqTarget.id}`)
    const res = await rejectRentalRequest(rejectReqTarget.id, rejectReqReason)
    setBusyId('')
    if (res.success) {
      notify.success('Rental request rejected', 'The tenant has been notified.')
      setRejectReqTarget(null)
      setRejectReqReason('')
      reloadRequests()
    } else {
      notify.error('Could not reject request', res.message)
    }
  }

  // Tenancy actions
  const handleTerminateTenancy = async () => {
    if (!terminateTarget) return
    setBusyId(`term-${terminateTarget.rentalContractId}`)
    const res = await terminateRental(terminateTarget.rentalContractId)
    setBusyId('')
    if (res.success) {
      notify.success('Tenancy terminated', 'The property is marked available again.')
      setTerminateTarget(null)
      setSelectedTenancy(null)
      refreshAll()
    } else {
      notify.error('Could not terminate tenancy', res.message)
    }
  }

  const handleRenewSubmit = async (e) => {
    e.preventDefault()
    if (!renewTarget?.agreementId) return
    setBusyId(`renew-${renewTarget.agreementId}`)
    const res = await initiateAgreementRenewal(renewTarget.agreementId, renewForm)
    setBusyId('')
    if (res.success) {
      notify.success('Renewal proposal sent', 'The tenant must review and accept the terms, then both parties sign the new agreement.')
      setRenewTarget(null)
      refreshAll()
    } else {
      notify.error('Could not initiate renewal', res.message)
    }
  }

  // Agreement actions
  const handleDownloadAgreement = async (item) => {
    const res = await downloadAgreementFile(item.id, `${item.agreementNumber || item.id}.pdf`)
    if (!res.success) {
      downloadAgreement(item, item.property, item.owner, item.tenant)
    }
  }

  const handleSignAgreement = async (sig) => {
    if (!sig?.dataUrl || !selectedAgreement) return
    setBusyId(`sign-${selectedAgreement.id}`)
    const res = await recordSignature(selectedAgreement.id, 'owner', 'Electronic signature image', sig.dataUrl, selectedAgreement.version)
    setBusyId('')
    setSignOpen(false)
    if (res.success) {
      notify.success('Owner signature saved', res.data?.status === 'Active' ? 'Both parties signed. Tenancy is now ACTIVE!' : 'Waiting for tenant signature.')
      refreshAll()
    } else {
      notify.error('Could not record signature', res.message)
    }
  }

  const handleActivateAgreement = async (ag) => {
    setBusyId(`activate-${ag.id}`)
    const res = await activateAgreement(ag.id)
    setBusyId('')
    if (res.success) {
      notify.success('Agreement activated', 'The tenancy and rent billing schedule are now active.')
      refreshAll()
    } else {
      notify.error('Could not activate agreement', res.message)
    }
  }

  const handleReviseAgreement = async () => {
    if (!selectedAgreement) return
    setBusyId(`revise-${selectedAgreement.id}`)
    const clauses = revisedTerms.split('\n').map((l) => l.trim()).filter(Boolean)
    const res = await reviseAgreement(selectedAgreement.id, { clauses })
    setBusyId('')
    setReviseOpen(false)
    if (res.success) {
      notify.success('Agreement revised', 'Updated terms sent for tenant review.')
      refreshAll()
    } else {
      notify.error('Could not revise agreement', res.message)
    }
  }

  // Payment verification actions
  const handleVerifyPayment = async (payment) => {
    if (!payment) return
    setBusyId(`approve-${payment.id}`)
    const res = await approvePayment(payment.id)
    setBusyId('')
    if (res.success) {
      notify.success('Payment verified', 'Billing balance updated and downloadable receipt generated.')
      setApproveTarget(null)
      setSelectedPayment(res.data)
      refreshAll()
    } else {
      notify.error('Could not verify payment', res.message)
    }
  }

  const handleRejectPayment = async (e) => {
    e.preventDefault()
    if (!rejectPayTarget || !rejectPayReason.trim()) {
      notify.error('Reason required', 'Please enter a rejection reason for the tenant.')
      return
    }
    setBusyId(`reject-pay-${rejectPayTarget.id}`)
    const res = await rejectPayment(rejectPayTarget.id, rejectPayReason)
    setBusyId('')
    if (res.success) {
      notify.success('Payment rejected', 'The tenant can view the reason and submit a corrected payment.')
      setRejectPayTarget(null)
      setRejectPayReason('')
      setSelectedPayment(null)
      refreshAll()
    } else {
      notify.error('Could not reject payment', res.message)
    }
  }

  // Filtered lists
  const agreementStatuses = [
    'All',
    'Active',
    'Expiring Soon',
    'Renewal Requested',
    'Renewal Pending',
    'Pending Tenant Signature',
    'Pending Owner Signature',
    'Signed',
    'Expired',
    'Terminated',
  ]
  const filteredAgreements = useMemo(() => {
    if (agreementFilter === 'All') return agreements
    return agreements.filter((a) => a.status === agreementFilter)
  }, [agreements, agreementFilter])

  const propertyOptions = useMemo(() => {
    const map = new Map()
    rentPayments.forEach((p) => {
      if (p.property?.id) map.set(p.property.id, p.property.title)
    })
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [rentPayments])

  const tenantOptions = useMemo(() => {
    const map = new Map()
    rentPayments.forEach((p) => {
      if (p.tenant?.id) map.set(p.tenant.id, p.tenant.name)
    })
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [rentPayments])

  const filteredHistory = useMemo(() => {
    return rentPayments.filter((p) => {
      if (histProperty !== 'all' && p.propertyId !== histProperty) return false
      if (histTenant !== 'all' && p.tenantId !== histTenant) return false
      if (histMonth && p.billingPeriod !== histMonth && !String(p.paymentDate || '').startsWith(histMonth)) return false
      if (histStatus !== 'all') {
        if (histStatus === 'VERIFIED' && p.status !== 'Paid') return false
        if (histStatus === 'PENDING_VERIFICATION' && p.status !== 'Verification Pending') return false
        if (histStatus === 'REJECTED' && p.status !== 'Rejected') return false
      }
      if (histSearch.trim()) {
        const q = histSearch.toLowerCase()
        const hay = [p.property?.title, p.tenant?.name, p.period, p.transactionRef, p.receiptNumber].join(' ').toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [rentPayments, histProperty, histTenant, histMonth, histStatus, histSearch])

  return (
    <div>
      <PageHeader
        title="Rental Management"
        subtitle="Manage rental requests, active tenants, rental agreements, rent payment verification, and payment history in one place."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Rental Management' }]}
        actions={
          <Link to="/owner/settings?tab=payments" className="btn-secondary btn-sm">
            <Smartphone className="h-3.5 w-3.5" /> UPI Payment Settings
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Pending Requests" value={requests.filter((r) => ['PENDING', 'TERMS_UPDATED', 'TENANT_ACCEPTED'].includes(r.status)).length} icon={Clock3} tone="amber" hint={`${requests.length} total requests`} />
        <StatCard label="Active Tenants" value={tenancies.filter((t) => t.contractStatus === 'ACTIVE').length} icon={Users} tone="brand" hint="Currently occupied" />
        <StatCard label="Pending Verification" value={pendingVerificationPayments.length} icon={CreditCard} tone="indigo" hint="Rent proofs to review" />
        <StatCard label="Verified Collected" value={INR(rentPayments.filter((p) => p.status === 'Paid').reduce((s, p) => s + p.amount, 0), { compact: true })} icon={CheckCircle2} tone="green" hint="Owner-verified rent" />
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'requests', label: 'Rental Requests', count: requests.length },
              { value: 'tenants', label: 'Active Tenants', count: activeTenancies.length },
              { value: 'agreements', label: 'Rental Agreements', count: agreements.length },
              { value: 'payments', label: 'Rent Payments', count: pendingVerificationPayments.length },
              { value: 'history', label: 'Payment History', count: rentPayments.length },
            ]}
            value={tab}
            onChange={switchTab}
          />
        </div>

        {/* TAB 1: RENTAL REQUESTS */}
        {tab === 'requests' ? (
          <div className="p-4">
            {reqLoading ? (
              <LoadingState variant="cards" rows={3} />
            ) : requests.length ? (
              <div className="space-y-3">
                {requests.map((req) => {
                  const prop = req.property_summary
                  const tenant = req.tenant_summary
                  const canOwnerDecide = ['PENDING', 'TENANT_ACCEPTED'].includes(req.status)
                  const canModify = ['PENDING', 'TERMS_UPDATED', 'TENANT_REJECTED'].includes(req.status)
                  const canReject = ['PENDING', 'TERMS_UPDATED', 'TENANT_ACCEPTED', 'TENANT_REJECTED'].includes(req.status)
                  return (
                    <div key={req.id} className="rounded-xl border border-line bg-surface p-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                          <img
                            src={prop?.cover_image || '/images/apartment-2.jpg'}
                            alt={prop?.title || 'Property'}
                            className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-20 sm:w-28"
                          />
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[13.5px] font-bold text-ink">{prop?.title || 'Rental Property'}</h3>
                              {req.request_type === 'RENEWAL' ? <Badge tone="info">Renewal Request</Badge> : null}
                              <StatusBadge status={req.status} />
                              <Badge tone="neutral">{formatRequestStatus(req.status)}</Badge>
                            </div>
                            {req.previous_agreement_number ? (
                              <p className="text-[10px] text-muted">Renewing agreement: <strong className="text-ink">{req.previous_agreement_number}</strong></p>
                            ) : null}
                            <p className="flex items-center gap-1 text-[10.5px] text-muted">
                              <MapPin className="h-3 w-3 shrink-0" /> {prop?.address || prop?.city || '—'}
                              <span>· Requested {formatDate(req.created_at)}</span>
                            </p>

                            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface2 px-3 py-2 text-[10.5px] text-ink">
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <UserRound className="h-3 w-3 text-accent" /> {tenant?.name || 'Tenant'}
                              </span>
                              {tenant?.email ? (
                                <a href={`mailto:${tenant.email}`} className="inline-flex items-center gap-1 text-muted hover:text-accent">
                                  <Mail className="h-3 w-3" /> {tenant.email}
                                </a>
                              ) : null}
                              {tenant?.phone ? (
                                <a href={`tel:${tenant.phone}`} className="inline-flex items-center gap-1 text-muted hover:text-accent">
                                  <Phone className="h-3 w-3" /> {tenant.phone}
                                </a>
                              ) : null}
                            </div>

                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-[10.5px]">
                              <div className="rounded-lg border border-line/70 px-2.5 py-1.5">
                                <p className="text-[9px] uppercase text-muted">Monthly Rent</p>
                                <p className="mt-0.5 font-bold text-ink">{INR(req.requested_rent)}</p>
                              </div>
                              <div className="rounded-lg border border-line/70 px-2.5 py-1.5">
                                <p className="text-[9px] uppercase text-muted">Security Deposit</p>
                                <p className="mt-0.5 font-bold text-ink">{INR(req.security_deposit)}</p>
                              </div>
                              <div className="rounded-lg border border-line/70 px-2.5 py-1.5">
                                <p className="text-[9px] uppercase text-muted">Duration</p>
                                <p className="mt-0.5 font-semibold text-ink">{req.rental_duration_months} months</p>
                              </div>
                              <div className="rounded-lg border border-line/70 px-2.5 py-1.5">
                                <p className="text-[9px] uppercase text-muted">Expected Move-in</p>
                                <p className="mt-0.5 font-semibold text-ink">{formatDate(req.expected_move_in_date)}</p>
                              </div>
                            </div>

                            {req.additional_message ? (
                              <p className="text-[10.5px] text-muted">
                                <span className="font-semibold text-ink">Tenant message:</span> {req.additional_message}
                              </p>
                            ) : null}
                            {req.owner_notes ? (
                              <p className="text-[10.5px] text-ink">
                                <span className="font-semibold text-accent">Your notes:</span> {req.owner_notes}
                              </p>
                            ) : null}
                            {req.rejection_reason ? (
                              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10.5px] text-rose-800">
                                <span className="font-semibold">Rejection reason:</span> {req.rejection_reason}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          {canOwnerDecide ? (
                            <Button
                              size="sm"
                              onClick={() => handleAcceptRequest(req)}
                              loading={busyId === `accept-${req.id}`}
                            >
                              <Check className="h-3.5 w-3.5" /> Accept & Generate Agreement
                            </Button>
                          ) : null}
                          {canModify ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openModifyModal(req)}
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Modify Terms
                            </Button>
                          ) : null}
                          {canReject ? (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setRejectReqTarget(req)
                                setRejectReqReason('')
                              }}
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </Button>
                          ) : null}
                          {req.rental_agreement_id ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setSelectedAgreementId(req.rental_agreement_id)
                                switchTab('agreements')
                              }}
                            >
                              <FileSignature className="h-3.5 w-3.5" /> View Agreement
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                icon={FileText}
                title="No rental requests yet"
                description="When a tenant visits an available rental property and clicks Proceed with Rental, their request will appear here."
              />
            )}
          </div>
        ) : null}

        {/* TAB 2: ACTIVE TENANTS */}
        {tab === 'tenants' ? (
          <div className="p-4">
            {tenanciesLoading ? (
              <LoadingState variant="cards" rows={3} />
            ) : activeTenancies.length ? (
              <div className="grid gap-4 md:grid-cols-2">
                {activeTenancies.map((t) => (
                  <div key={t.rentalContractId || t.id} className="rounded-xl border border-line bg-surface p-4">
                    <div className="flex items-start gap-3">
                      <img
                        src={t.property?.coverImage || '/images/apartment-2.jpg'}
                        alt={t.property?.title || 'Property'}
                        className="h-16 w-20 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[13px] font-bold text-ink">{t.property?.title}</h3>
                          <StatusBadge status={t.contractStatus} />
                          {t.agreementSummary?.agreement_status ? <StatusBadge status={t.agreementSummary.agreement_status} /> : null}
                        </div>
                        <p className="mt-0.5 text-[10px] text-muted">{t.property?.location?.address || t.property?.location?.city}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[10.5px] text-ink">
                          <span className="inline-flex items-center gap-1 font-semibold"><UserRound className="h-3 w-3 text-accent" /> {t.tenant?.name}</span>
                          {t.tenant?.phone ? <span className="text-muted">· {t.tenant.phone}</span> : null}
                          {t.tenant?.email ? <span className="text-muted">· {t.tenant.email}</span> : null}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 text-[10px]">
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Monthly Rent</p>
                        <p className="mt-0.5 font-bold text-ink">{INR(t.monthlyRent)}</p>
                      </div>
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Billing Status</p>
                        <div className="mt-0.5 flex items-center gap-1">
                          <StatusBadge status={t.nextBillingStatus || (t.outstandingAmount > 0 ? 'PENDING' : 'PAID')} />
                        </div>
                      </div>
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Next Due Date</p>
                        <p className="mt-0.5 font-semibold text-ink">{t.nextDueDate ? formatDate(t.nextDueDate) : `${t.rentDueDay || 5}th`}</p>
                      </div>
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Deposit</p>
                        <p className="mt-0.5 font-bold text-ink">{INR(t.securityDeposit)}</p>
                      </div>
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Agreement Expiry</p>
                        <p className="mt-0.5 font-semibold text-ink">{formatDate(t.agreementSummary?.end_date || t.endDate)}</p>
                      </div>
                      <div className="rounded-lg bg-surface2 p-2">
                        <p className="text-muted">Outstanding</p>
                        <p className="mt-0.5 font-bold text-ink">{INR(t.outstandingAmount || 0)}</p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                      <Button size="sm" variant="secondary" onClick={() => setSelectedTenancy(t)}>
                        <Eye className="h-3.5 w-3.5" /> Details
                      </Button>
                      {t.agreementSummary?.id ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setSelectedAgreementId(t.agreementSummary.id)
                            switchTab('agreements')
                          }}
                        >
                          <FileSignature className="h-3.5 w-3.5" /> Agreement
                        </Button>
                      ) : null}
                      {t.agreementSummary?.id && !t.activeRenewalRequestId ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openInitiateRenewal(t)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" /> Initiate Renewal
                        </Button>
                      ) : null}
                      <Button size="sm" variant="danger" onClick={() => setTerminateTarget(t)}>
                        <X className="h-3.5 w-3.5" /> Terminate
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title="No active tenants yet"
                description="Tenancies become active once both you and the tenant sign the rental agreement."
              />
            )}
            {expiredOrPastTenancies.length ? (
              <div className="mt-6 border-t border-line pt-4">
                <h3 className="mb-3 font-display text-[13.5px] font-bold text-ink">Expired & Past Tenancies ({expiredOrPastTenancies.length})</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {expiredOrPastTenancies.map((t) => (
                    <div key={t.rentalContractId || t.id} className="rounded-xl border border-line bg-surface p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-bold text-ink">{t.property?.title}</p>
                          <p className="text-[10px] text-muted">{t.tenant?.name} · {formatDate(t.startDate)} – {formatDate(t.endDate)}</p>
                        </div>
                        <StatusBadge status={t.agreementSummary?.agreement_status || t.contractStatus} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {t.agreementSummary?.id ? (
                          <Button size="sm" variant="secondary" onClick={() => { setSelectedAgreementId(t.agreementSummary.id); switchTab('agreements') }}>
                            <FileSignature className="h-3.5 w-3.5" /> View Agreement
                          </Button>
                        ) : null}
                        {t.agreementSummary?.id && String(t.agreementSummary?.agreement_status || '').toUpperCase() === 'EXPIRED' && !t.activeRenewalRequestId ? (
                          <Button size="sm" onClick={() => openInitiateRenewal(t)}>
                            <RefreshCw className="h-3.5 w-3.5" /> Initiate Renewal
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TAB 3: RENTAL AGREEMENTS */}
        {tab === 'agreements' ? (
          <div className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {agreementStatuses.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setAgreementFilter(st)}
                    className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-medium transition ${
                      agreementFilter === st ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <Badge tone="success">Active: {agreements.filter((a) => a.status === 'Active').length}</Badge>
                <Badge tone="warning">Expiring Soon: {agreements.filter((a) => ['Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(a.status)).length}</Badge>
                <Badge tone="neutral">Expired: {agreements.filter((a) => a.status === 'Expired').length}</Badge>
              </div>
            </div>

            {agLoading ? (
              <LoadingState variant="cards" rows={3} />
            ) : filteredAgreements.length ? (
              <div className="space-y-3">
                {filteredAgreements.map((ag) => (
                  <AgreementCard
                    key={ag.id}
                    agreement={ag}
                    perspective="owner"
                    onView={() => setSelectedAgreementId(ag.id)}
                    onDownload={handleDownloadAgreement}
                    actions={
                      <>
                        {ag.ownerSignature?.status !== 'Signed' && !['Rejected', 'Terminated', 'Expired', 'Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(ag.status) ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setSelectedAgreementId(ag.id)
                              setSignOpen(true)
                            }}
                          >
                            <PenLine className="h-3.5 w-3.5" /> Sign
                          </Button>
                        ) : null}
                        {['Active', 'Expiring Soon', 'Expired'].includes(ag.status) && !ag.activeRenewalRequestId ? (
                          <Button size="sm" variant="secondary" onClick={() => openInitiateRenewal(ag)}>
                            <RefreshCw className="h-3.5 w-3.5" /> Initiate Renewal
                          </Button>
                        ) : null}
                        {ag.activeRenewalRequestId ? (
                          <Button size="sm" variant="secondary" onClick={() => switchTab('requests')}>
                            Review Renewal
                          </Button>
                        ) : null}
                      </>
                    }
                  />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={FileSignature}
                title="No rental agreements found"
                description="Accept a rental request from the Rental Requests tab to generate a rental agreement."
              />
            )}
          </div>
        ) : null}

        {/* TAB 4: RENT PAYMENTS (VERIFICATION) */}
        {tab === 'payments' ? (
          <div className="p-4 space-y-4">
            {ownerUpi && !ownerUpi.upiId && !ownerUpi.hasQr ? (
              <div className="flex flex-col gap-2 rounded-xl border border-warning/25 bg-warning-soft p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  <p className="text-[10.5px] text-ink">
                    You have not configured your UPI ID or UPI QR code yet. Tenants need your UPI details to pay rent.
                  </p>
                </div>
                <Link to="/owner/settings?tab=payments" className="btn-primary btn-sm shrink-0">
                  Configure UPI Settings
                </Link>
              </div>
            ) : ownerUpi?.upiId ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface2 px-4 py-2.5 text-[10.5px]">
                <span>
                  Configured UPI ID: <code className="font-semibold text-ink">{ownerUpi.upiId}</code>
                  {ownerUpi.hasQr ? ' · UPI QR active' : ' · No QR image uploaded'}
                </span>
                <Link to="/owner/settings?tab=payments" className="font-semibold text-accent hover:underline">
                  Manage UPI QR →
                </Link>
              </div>
            ) : null}

            {payLoading ? (
              <LoadingState variant="cards" rows={3} />
            ) : rentPayments.length ? (
              <div className="space-y-3">
                {rentPayments.map((pay) => (
                  <div key={pay.id} className="rounded-xl border border-line bg-surface p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13px] font-bold text-ink">{pay.property?.title || 'Property'}</p>
                          <StatusBadge status={pay.status} />
                          <Badge tone="neutral">{pay.period}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-muted">
                          <span>Tenant: <strong className="text-ink">{pay.tenant?.name || '—'}</strong></span>
                          <span>Monthly Rent: <strong className="text-ink">{pay.monthlyRent != null ? INR(pay.monthlyRent) : '—'}</strong></span>
                          <span>Paid Amount: <strong className="text-ink">{INR(pay.amount)}</strong></span>
                          <span>UTR: <code className="text-ink">{pay.transactionRef || '—'}</code></span>
                          <span>Submitted: {formatDateTime(pay.submittedAt)}</span>
                        </div>
                        {pay.rejectionReason ? (
                          <p className="text-[10px] text-danger">Rejection reason: {pay.rejectionReason}</p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setSelectedPayment(pay)}>
                          <Eye className="h-3.5 w-3.5" /> View Proof
                        </Button>
                        {pay.status === 'Verification Pending' ? (
                          <>
                            <Button size="sm" onClick={() => setApproveTarget(pay)}>
                              <Check className="h-3.5 w-3.5" /> Verify Payment
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setRejectPayTarget(pay)
                                setRejectPayReason('')
                              }}
                            >
                              <X className="h-3.5 w-3.5" /> Reject Payment
                            </Button>
                          </>
                        ) : null}
                        {pay.status === 'Paid' ? (
                          <Button size="sm" variant="ghost" onClick={() => setReceipt(pay)}>
                            <Download className="h-3.5 w-3.5" /> Receipt
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Wallet}
                title="No rent payments submitted yet"
                description="When tenants submit rent payments and upload UPI screenshots, they will appear here for verification."
              />
            )}
          </div>
        ) : null}

        {/* TAB 5: PAYMENT HISTORY */}
        {tab === 'history' ? (
          <div className="p-4 space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <SearchBar value={histSearch} onChange={setHistSearch} placeholder="Search UTR, receipt, tenant…" />
              <select aria-label="Filter by property" className="input h-9 py-1 text-[11px]" value={histProperty} onChange={(e) => setHistProperty(e.target.value)}>
                <option value="all">All properties</option>
                {propertyOptions.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <select aria-label="Filter by tenant" className="input h-9 py-1 text-[11px]" value={histTenant} onChange={(e) => setHistTenant(e.target.value)}>
                <option value="all">All tenants</option>
                {tenantOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <input
                aria-label="Filter by month"
                type="month"
                className="input h-9 py-1 text-[11px]"
                value={histMonth}
                onChange={(e) => setHistMonth(e.target.value)}
              />
              <select aria-label="Filter by status" className="input h-9 py-1 text-[11px]" value={histStatus} onChange={(e) => setHistStatus(e.target.value)}>
                <option value="all">All statuses</option>
                <option value="VERIFIED">Verified</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>

            {filteredHistory.length ? (
              <div className="table-shell rounded-xl border border-line">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Property</th>
                      <th>Tenant</th>
                      <th>Billing Month</th>
                      <th>Amount</th>
                      <th>Payment Date</th>
                      <th>UTR Number</th>
                      <th>Status</th>
                      <th className="text-right">Receipt / Proof</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((p) => (
                      <tr key={p.id}>
                        <td className="font-medium text-ink">{p.property?.title || '—'}</td>
                        <td className="text-ink">{p.tenant?.name || '—'}</td>
                        <td className="text-ink">{p.period}</td>
                        <td className="font-semibold text-ink">{INR(p.amount)}</td>
                        <td className="whitespace-nowrap text-muted">{formatDate(p.paymentDate)}</td>
                        <td><code className="text-[10.5px] text-ink">{p.transactionRef || '—'}</code></td>
                        <td><StatusBadge status={p.status === 'Paid' ? 'Verified' : p.status} /></td>
                        <td>
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="secondary" onClick={() => setSelectedPayment(p)}>
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {p.status === 'Paid' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => downloadPaymentReceiptPdf(p.id, `receipt-${p.receiptNumber || p.id.slice(0, 8)}.pdf`)}
                              >
                                <Download className="h-3.5 w-3.5" /> PDF
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon={History} title="No matching payment history" description="Adjust filters or check back after tenants submit payments." />
            )}
          </div>
        ) : null}
      </div>

      {/* Modify Rental Terms Modal */}
      <Modal
        open={Boolean(modifyTarget)}
        onClose={() => setModifyTarget(null)}
        title="Modify rental terms"
        description="Updated terms will be sent to the tenant for acceptance before generating the agreement."
        size="md"
      >
        <form onSubmit={handleModifySubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Monthly Rent (INR) *</label>
              <input type="number" min="1" required className="input" value={modifyForm.requestedRent} onChange={(e) => setModifyForm((f) => ({ ...f, requestedRent: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Security Deposit (INR) *</label>
              <input type="number" min="0" required className="input" value={modifyForm.securityDeposit} onChange={(e) => setModifyForm((f) => ({ ...f, securityDeposit: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Rental Duration (Months) *</label>
              <input type="number" min="1" max="120" required className="input" value={modifyForm.rentalDurationMonths} onChange={(e) => setModifyForm((f) => ({ ...f, rentalDurationMonths: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Move-in Date *</label>
              <input type="date" required className="input" value={modifyForm.expectedMoveInDate} onChange={(e) => setModifyForm((f) => ({ ...f, expectedMoveInDate: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Rent Due Day (1-28)</label>
              <input type="number" min="1" max="28" required className="input" value={modifyForm.rentDueDay} onChange={(e) => setModifyForm((f) => ({ ...f, rentDueDay: e.target.value }))} />
            </div>
          </div>
          <Textarea
            label="Message / notes for tenant"
            rows={3}
            value={modifyForm.ownerNotes}
            onChange={(e) => setModifyForm((f) => ({ ...f, ownerNotes: e.target.value }))}
            placeholder="Explain any adjustments to rent, deposit, or move-in date..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setModifyTarget(null)}>Cancel</Button>
            <Button type="submit" loading={Boolean(modifyTarget && busyId === `modify-${modifyTarget.id}`)}>
              Send Updated Terms
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reject Request Modal */}
      <Modal
        open={Boolean(rejectReqTarget)}
        onClose={() => setRejectReqTarget(null)}
        title="Reject rental request"
        description={rejectReqTarget?.property_summary?.title || ''}
        size="sm"
      >
        <form onSubmit={handleRejectRequestSubmit} className="space-y-4">
          <Textarea
            label="Rejection reason *"
            required
            rows={3}
            value={rejectReqReason}
            onChange={(e) => setRejectReqReason(e.target.value)}
            placeholder="Explain why this rental request cannot be accepted..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectReqTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={Boolean(rejectReqTarget && busyId === `reject-${rejectReqTarget.id}`)}>
              Reject Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Agreement Drawer */}
      <Drawer
        open={Boolean(selectedAgreement)}
        onClose={() => setSelectedAgreementId(null)}
        title="Rental agreement"
        description={selectedAgreement?.agreementNumber}
        size="xl"
      >
        {selectedAgreement ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface2 p-3">
              <AgreementStatus agreement={selectedAgreement} showSignatures />
            </div>

            <AgreementPreview agreement={selectedAgreement} onDownload={handleDownloadAgreement} compact />

            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => handleDownloadAgreement(selectedAgreement)}>
                <Download className="h-4 w-4" /> Download Agreement PDF
              </Button>
              {selectedAgreement.ownerSignature?.status !== 'Signed' && !['Rejected', 'Terminated', 'Expired', 'Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(selectedAgreement.status) ? (
                <Button onClick={() => setSignOpen(true)}>
                  <PenLine className="h-4 w-4" /> Sign Agreement
                </Button>
              ) : null}
              {['Active', 'Expiring Soon', 'Expired'].includes(selectedAgreement.status) && !selectedAgreement.activeRenewalRequestId ? (
                <Button variant="secondary" onClick={() => openInitiateRenewal(selectedAgreement)}>
                  <RefreshCw className="h-4 w-4" /> Initiate Renewal
                </Button>
              ) : null}
              {selectedAgreement.status === 'Signed' ? (
                <Button onClick={() => handleActivateAgreement(selectedAgreement)} loading={busyId === `activate-${selectedAgreement.id}`}>
                  <CheckCircle2 className="h-4 w-4" /> Activate Rental
                </Button>
              ) : null}
              {selectedAgreement.status === 'Changes Requested' ? (
                <Button variant="secondary" onClick={() => setReviseOpen(true)}>
                  <RefreshCw className="h-4 w-4" /> Revise & Resend
                </Button>
              ) : null}
            </div>

            <div className="border-t border-line pt-4">
              <h3 className="text-[11px] font-bold text-ink">Agreement history</h3>
              <div className="mt-2"><AgreementTimeline history={selectedAgreement.history} /></div>
            </div>
          </div>
        ) : null}
      </Drawer>

      <SignaturePad
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onSave={handleSignAgreement}
        title="Owner signature"
        partyName={selectedAgreement?.owner?.name || user.name}
      />

      <Modal
        open={reviseOpen}
        onClose={() => setReviseOpen(false)}
        title="Revise rental agreement"
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviseOpen(false)}>Cancel</Button>
            <Button onClick={handleReviseAgreement} loading={Boolean(selectedAgreement && busyId === `revise-${selectedAgreement.id}`)}>
              Send Revised Agreement
            </Button>
          </>
        }
      >
        <Textarea label="Agreement clauses (one per line)" rows={7} value={revisedTerms} onChange={(e) => setRevisedTerms(e.target.value)} />
      </Modal>

      {/* Tenancy Details Drawer */}
      <Drawer
        open={Boolean(selectedTenancy)}
        onClose={() => setSelectedTenancy(null)}
        title="Tenancy details"
        description={selectedTenancy?.property?.title}
        size="md"
      >
        {selectedTenancy ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line p-3 text-[11px] space-y-2">
              <p className="font-semibold text-ink">Tenant: {selectedTenancy.tenant?.name}</p>
              <p className="text-muted">{selectedTenancy.tenant?.email} · {selectedTenancy.tenant?.phone}</p>
              <p className="text-muted">Rent: <strong className="text-ink">{INR(selectedTenancy.monthlyRent)}</strong> · Deposit: <strong className="text-ink">{INR(selectedTenancy.securityDeposit)}</strong></p>
              <p className="text-muted">Period: {formatDate(selectedTenancy.startDate)} – {formatDate(selectedTenancy.endDate)}</p>
              <p className="text-muted">Next due: {formatDate(selectedTenancy.nextDueDate)} · Outstanding: <strong className="text-ink">{INR(selectedTenancy.outstandingAmount || 0)}</strong></p>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(terminateTarget)}
        onClose={() => setTerminateTarget(null)}
        onConfirm={handleTerminateTenancy}
        loading={Boolean(terminateTarget && busyId === `term-${terminateTarget.rentalContractId}`)}
        title="Terminate this tenancy?"
        description="The rental contract and agreement will be marked TERMINATED and the property will return to AVAILABLE status."
        confirmLabel="Terminate Tenancy"
      />

      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title="Initiate Agreement Renewal"
        description={renewTarget ? `${renewTarget.propertyTitle} · ${renewTarget.tenantName} (Current expiry: ${formatDate(renewTarget.endDate)})` : ''}
        size="md"
      >
        <form onSubmit={handleRenewSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Monthly Rent (INR) *</label>
              <input type="number" min="1" required className="input" value={renewForm.requestedRent} onChange={(e) => setRenewForm((f) => ({ ...f, requestedRent: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Security Deposit (INR) *</label>
              <input type="number" min="0" required className="input" value={renewForm.securityDeposit} onChange={(e) => setRenewForm((f) => ({ ...f, securityDeposit: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Duration (Months) *</label>
              <input type="number" min="1" max="120" required className="input" value={renewForm.rentalDurationMonths} onChange={(e) => setRenewForm((f) => ({ ...f, rentalDurationMonths: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Renewal Start Date *</label>
              <input type="date" required className="input" value={renewForm.proposedStartDate} onChange={(e) => setRenewForm((f) => ({ ...f, proposedStartDate: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Rent Due Day (1-28)</label>
              <input type="number" min="1" max="28" required className="input" value={renewForm.rentDueDay} onChange={(e) => setRenewForm((f) => ({ ...f, rentDueDay: e.target.value }))} />
            </div>
          </div>
          <Textarea
            label="Notes for Tenant"
            rows={3}
            value={renewForm.ownerNotes}
            onChange={(e) => setRenewForm((f) => ({ ...f, ownerNotes: e.target.value }))}
            placeholder="Describe proposed renewal terms..."
          />
          <p className="rounded-lg bg-surface2 p-2.5 text-[10px] text-muted">
            The tenant must accept these renewal terms, after which a new agreement is generated for both parties to sign.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRenewTarget(null)}>Cancel</Button>
            <Button type="submit" loading={Boolean(renewTarget && busyId === `renew-${renewTarget.agreementId}`)}>Send Renewal Proposal</Button>
          </div>
        </form>
      </Modal>

      {/* Payment Verification Drawer */}
      <Drawer
        open={Boolean(selectedPayment)}
        onClose={() => setSelectedPayment(null)}
        title="Payment verification"
        description={selectedPayment ? `${selectedPayment.period} · ${selectedPayment.tenant?.name || ''}` : ''}
        size="md"
      >
        {selectedPayment ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] uppercase text-muted">Amount Submitted</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-ink">{INR(selectedPayment.amount)}</p>
              </div>
              <StatusBadge status={selectedPayment.status === 'Paid' ? 'Verified' : selectedPayment.status} />
            </div>

            <div className="space-y-2 rounded-xl border border-line p-3 text-[10.5px]">
              {[
                ['Property', selectedPayment.property?.title],
                ['Tenant', selectedPayment.tenant?.name],
                ['Billing Month', selectedPayment.period],
                ['Monthly Rent', selectedPayment.monthlyRent != null ? INR(selectedPayment.monthlyRent) : '—'],
                ['UTR / Reference', selectedPayment.transactionRef || '—'],
                ['Payment Date', formatDate(selectedPayment.paymentDate)],
                ['Submitted At', formatDateTime(selectedPayment.submittedAt)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0 last:pb-0">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-medium text-ink">{v || '—'}</span>
                </div>
              ))}
            </div>

            {selectedPayment.proofUrl ? (
              <div>
                <p className="mb-1.5 text-[9.5px] font-semibold uppercase text-muted">Payment Proof Screenshot</p>
                <AuthorizedImage src={selectedPayment.proofUrl} alt="Payment proof" className="max-h-[320px] w-full rounded-xl border border-line object-contain" />
              </div>
            ) : (
              <p className="rounded-lg bg-surface2 p-3 text-center text-[10.5px] text-muted">No screenshot uploaded.</p>
            )}

            {selectedPayment.rejectionReason ? (
              <div className="rounded-lg bg-danger-soft p-3 text-[10.5px] text-danger">
                <strong>Rejection reason:</strong> {selectedPayment.rejectionReason}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              {selectedPayment.status === 'Verification Pending' ? (
                <>
                  <Button onClick={() => setApproveTarget(selectedPayment)}>
                    <Check className="h-4 w-4" /> Verify Payment
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => {
                      setRejectPayTarget(selectedPayment)
                      setRejectPayReason('')
                    }}
                  >
                    <X className="h-4 w-4" /> Reject Payment
                  </Button>
                </>
              ) : null}
              {selectedPayment.status === 'Paid' ? (
                <Button onClick={() => downloadPaymentReceiptPdf(selectedPayment.id, `receipt-${selectedPayment.receiptNumber || selectedPayment.id.slice(0, 8)}.pdf`)}>
                  <Download className="h-4 w-4" /> Download Receipt PDF
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setSelectedPayment(null)}>Close</Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(approveTarget)}
        onClose={() => setApproveTarget(null)}
        title="Verify rent payment?"
        description="Confirm only after verifying the UTR reference and amount in your UPI / bank statement."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setApproveTarget(null)}>Cancel</Button>
            <Button onClick={() => handleVerifyPayment(approveTarget)} loading={Boolean(approveTarget && busyId === `approve-${approveTarget.id}`)}>
              Verify Payment
            </Button>
          </>
        }
      >
        <p className="rounded-lg bg-warning-soft p-3 text-[10.5px] text-warning">
          Verifying marks this payment as <strong>VERIFIED</strong>, updates the rent billing balance, and generates a downloadable receipt for the tenant.
        </p>
      </Modal>

      <Modal
        open={Boolean(rejectPayTarget)}
        onClose={() => setRejectPayTarget(null)}
        title="Reject rent payment"
        description="Provide a clear reason so the tenant can fix and resubmit."
        size="sm"
      >
        <form onSubmit={handleRejectPayment} className="space-y-4">
          <Textarea
            label="Rejection reason *"
            required
            rows={3}
            value={rejectPayReason}
            onChange={(e) => setRejectPayReason(e.target.value)}
            placeholder="e.g. UTR reference not found or amount mismatch..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={Boolean(rejectPayTarget && busyId === `reject-pay-${rejectPayTarget.id}`)}>
              Reject Payment
            </Button>
          </div>
        </form>
      </Modal>

      <ReceiptPreview open={Boolean(receipt)} onClose={() => setReceipt(null)} payment={receipt} />
    </div>
  )
}
