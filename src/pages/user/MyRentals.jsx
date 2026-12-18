import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  Building2,
  CalendarCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileSignature,
  History,
  Home,
  Info,
  Mail,
  MapPin,
  PenLine,
  Phone,
  ReceiptText,
  RefreshCcw,
  ShieldCheck,
  Smartphone,
  UploadCloud,
  UserRound,
  Wallet,
  X,
} from 'lucide-react'
import {
  getRentalPaymentContext,
  listMyRentals,
  listRentalRequests,
  tenantAcceptRentalTerms,
  tenantRejectRentalTerms,
} from '../../services/rentalService'
import {
  downloadAgreementFile,
  listAgreements,
  recordSignature,
  requestAgreementRenewal,
  tenantDecision,
} from '../../services/agreementService'
import {
  downloadPaymentReceiptPdf,
  listPayments,
  submitPayment,
} from '../../services/paymentService'
import { fetchAuthorizedBlobUrl } from '../../services/http'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import Textarea from '../../components/common/Textarea'
import ImageUploader from '../../components/common/ImageUploader'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import AgreementCard from '../../components/agreement/AgreementCard'
import AgreementPreview from '../../components/agreement/AgreementPreview'
import AgreementTimeline from '../../components/agreement/AgreementTimeline'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import SignaturePad from '../../components/agreement/SignaturePad'
import ReceiptPreview from '../../components/payments/ReceiptPreview'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { downloadAgreement } from '../../utils/export'
import { notify } from '../../components/common/Toast'

const VALID_TABS = new Set(['rentals', 'agreements', 'pay-rent', 'history'])

export default function MyRentals() {
  usePageTitle('My Rentals')
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const initialTab = VALID_TABS.has(params.get('tab')) ? params.get('tab') : 'rentals'
  const [tab, setTab] = useState(initialTab)
  const [busyId, setBusyId] = useState('')

  // Rental request decision modals
  const [rejectTermsTarget, setRejectTermsTarget] = useState(null)
  const [rejectTermsReason, setRejectTermsReason] = useState('')

  // Agreement renewal & contact owner modals
  const [renewalTarget, setRenewalTarget] = useState(null)
  const [renewalForm, setRenewalForm] = useState({
    requestedRent: '',
    securityDeposit: '',
    rentalDurationMonths: '11',
    proposedStartDate: '',
    rentDueDay: '5',
    additionalMessage: '',
  })
  const [contactOwnerTarget, setContactOwnerTarget] = useState(null)

  // Agreement drawer/modals
  const [selectedAgreementId, setSelectedAgreementId] = useState(null)
  const [acceptOpen, setAcceptOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [agReasonMode, setAgReasonMode] = useState('')
  const [agReason, setAgReason] = useState('')

  // Multi-property Pay Rent state
  const [selectedRentalId, setSelectedRentalId] = useState('')
  const [payContext, setPayContext] = useState(null)
  const [payContextLoading, setPayContextLoading] = useState(false)
  const [qrBlobUrl, setQrBlobUrl] = useState('')
  const [selectedBillingPeriod, setSelectedBillingPeriod] = useState('')
  const [payAmount, setPayAmount] = useState('')
  const [utrNumber, setUtrNumber] = useState('')
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [proof, setProof] = useState(null)
  const [payError, setPayError] = useState('')
  const [paySubmitting, setPaySubmitting] = useState(false)

  // Payment history filters & receipt
  const [histProperty, setHistProperty] = useState('all')
  const [histMonth, setHistMonth] = useState('')
  const [histStatus, setHistStatus] = useState('all')
  const [selectedPayment, setSelectedPayment] = useState(null)
  const [receipt, setReceipt] = useState(null)

  const { data: rentals = [], loading: rentalsLoading, reload: reloadRentals } = useApi(
    () => listMyRentals(),
    [user.id],
  )
  const { data: rentalRequests = [], reload: reloadRequests } = useApi(
    () => listRentalRequests(),
    [user.id],
  )
  const { data: agreements = [], loading: agLoading, reload: reloadAgreements } = useApi(
    () => listAgreements({ tenantId: user.id }),
    [user.id],
  )
  const { data: payments = [], loading: payLoading, reload: reloadPayments } = useApi(
    () => listPayments({ tenantId: user.id }),
    [user.id],
  )

  const activeRentals = useMemo(
    () => rentals.filter((r) => r.contract_status === 'ACTIVE'),
    [rentals],
  )
  const pastRentals = useMemo(
    () => rentals.filter((r) => ['EXPIRED', 'COMPLETED', 'TERMINATED'].includes(String(r.contract_status || '').toUpperCase())),
    [rentals],
  )
  const rentPayments = useMemo(
    () => payments.filter((p) => p.type === 'Rent'),
    [payments],
  )
  const selectedAgreement = agreements.find((a) => a.id === selectedAgreementId) || null

  const openRenewalModal = (ag, rentalRow = null) => {
    const endIso = ag?.endDate || ag?.end_date || rentalRow?.end_date || new Date().toISOString().slice(0, 10)
    const nextDay = new Date(`${endIso}T00:00:00`)
    nextDay.setDate(nextDay.getDate() + 1)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const startIso = (nextDay > today ? nextDay : today).toISOString().slice(0, 10)
    setRenewalForm({
      requestedRent: String(Math.round(ag?.monthlyRent || rentalRow?.monthly_rent || 0)),
      securityDeposit: String(Math.round(ag?.securityDeposit || rentalRow?.security_deposit || 0)),
      rentalDurationMonths: String(ag?.rentalDurationMonths || rentalRow?.rental_duration_months || 11),
      proposedStartDate: startIso,
      rentDueDay: String(ag?.rentDueDay || rentalRow?.rent_due_day || 5),
      additionalMessage: '',
    })
    setRenewalTarget({
      agreementId: ag?.id,
      agreementNumber: ag?.agreementNumber || ag?.agreement_number || '',
      propertyTitle: ag?.property?.title || rentalRow?.property_summary?.title || 'Rental Property',
      endDate: endIso,
    })
  }

  useEffect(() => {
    const qTab = params.get('tab')
    if (qTab && VALID_TABS.has(qTab) && qTab !== tab) {
      setTab(qTab)
    }
    const qAgreementId = params.get('agreementId')
    if (qAgreementId) {
      setSelectedAgreementId(qAgreementId)
    }
    const qRentalId = params.get('rentalId')
    if (qRentalId && activeRentals.some((r) => r.id === qRentalId)) {
      setSelectedRentalId(qRentalId)
    }
    const qRenewAgId = params.get('renewAgreementId')
    if (qRenewAgId && agreements.length) {
      const ag = agreements.find((a) => a.id === qRenewAgId)
      if (ag) openRenewalModal(ag)
    }
    const qContactAgId = params.get('contactOwner')
    if (qContactAgId && agreements.length) {
      const ag = agreements.find((a) => a.id === qContactAgId)
      if (ag) setContactOwnerTarget({ owner: ag.owner, property: ag.property })
    }
  }, [params, agreements.length, activeRentals.length])

  useEffect(() => {
    const qRentalId = params.get('rentalId')
    if (qRentalId && activeRentals.some((r) => r.id === qRentalId)) {
      if (selectedRentalId !== qRentalId) setSelectedRentalId(qRentalId)
      return
    }
    if (activeRentals.length && (!selectedRentalId || !activeRentals.some((r) => r.id === selectedRentalId))) {
      setSelectedRentalId(activeRentals[0].id)
    } else if (!activeRentals.length) {
      setSelectedRentalId('')
    }
  }, [activeRentals, selectedRentalId])

  // Load selected property's payment context & Owner's UPI QR
  useEffect(() => {
    let active = true
    let revokedUrl = ''

    const loadContext = async () => {
      if (!selectedRentalId) {
        setPayContext(null)
        setQrBlobUrl('')
        return
      }
      setPayContextLoading(true)
      setPayError('')
      setPayContext(null)
      setQrBlobUrl('')

      const res = await getRentalPaymentContext(selectedRentalId)
      if (!active) return
      setPayContextLoading(false)
      if (!res.success || !res.data) {
        setPayError(res.message || 'Could not load payment details for the selected property.')
        return
      }

      const ctx = res.data
      setPayContext(ctx)
      const bills = ctx.billing_records || []
      const qPeriod = params.get('period')
      const matchedPeriodBill = qPeriod ? bills.find((b) => b.billing_period === qPeriod) : null
      const defaultBill = matchedPeriodBill || ctx.current_bill || bills[0] || null
      if (defaultBill) {
        setSelectedBillingPeriod(defaultBill.billing_period)
        setPayAmount(defaultBill.outstanding_amount > 0 ? String(defaultBill.outstanding_amount) : String(ctx.monthly_rent || ''))
      } else {
        setSelectedBillingPeriod(new Date().toISOString().slice(0, 7))
        setPayAmount(String(ctx.monthly_rent || ''))
      }

      if (ctx.owner?.has_qr) {
        if (ctx.owner.qr_signed_url) {
          setQrBlobUrl(ctx.owner.qr_signed_url)
        } else if (ctx.owner.qr_url) {
          try {
            const url = await fetchAuthorizedBlobUrl(ctx.owner.qr_url)
            if (!active) {
              if (url.startsWith('blob:')) URL.revokeObjectURL(url)
              return
            }
            revokedUrl = url
            setQrBlobUrl(url)
          } catch {
            if (active) setQrBlobUrl('')
          }
        }
      }
    }

    loadContext()

    return () => {
      active = false
      if (revokedUrl && revokedUrl.startsWith('blob:')) {
        URL.revokeObjectURL(revokedUrl)
      }
    }
  }, [selectedRentalId])

  const selectedBill = useMemo(() => {
    const bills = payContext?.billing_records || []
    return bills.find((b) => b.billing_period === selectedBillingPeriod) || payContext?.current_bill || null
  }, [payContext, selectedBillingPeriod])

  useEffect(() => {
    if (selectedBill) {
      setPayAmount(selectedBill.outstanding_amount > 0 ? String(selectedBill.outstanding_amount) : String(selectedBill.rent_amount || payContext?.monthly_rent || ''))
    }
  }, [selectedBillingPeriod])

  const switchTab = (nextTab) => {
    setTab(nextTab)
    const next = new URLSearchParams(params)
    next.set('tab', nextTab)
    setParams(next, { replace: true })
    if (nextTab === 'history') reloadPayments()
    else if (nextTab === 'agreements') reloadAgreements()
    else if (nextTab === 'rentals' || nextTab === 'pay-rent') reloadRentals()
  }

  const refreshAll = async () => {
    reloadRentals()
    reloadRequests()
    reloadAgreements()
    reloadPayments()
    await refreshUser?.()
  }

  const handleAcceptUpdatedTerms = async (req) => {
    setBusyId(`accept-terms-${req.id}`)
    const res = await tenantAcceptRentalTerms(req.id)
    setBusyId('')
    if (res.success) {
      notify.success('Terms accepted', 'Rental agreement generated and ready for your signature.')
      refreshAll()
      if (res.data?.rental_agreement_id) {
        setSelectedAgreementId(res.data.rental_agreement_id)
        switchTab('agreements')
      }
    } else {
      notify.error('Could not accept terms', res.message)
    }
  }

  const handleRejectUpdatedTerms = async (e) => {
    e.preventDefault()
    if (!rejectTermsTarget || !rejectTermsReason.trim()) return
    setBusyId(`reject-terms-${rejectTermsTarget.id}`)
    const res = await tenantRejectRentalTerms(rejectTermsTarget.id, rejectTermsReason)
    setBusyId('')
    if (res.success) {
      notify.success('Updated terms rejected', 'The owner has been notified.')
      setRejectTermsTarget(null)
      setRejectTermsReason('')
      reloadRequests()
    } else {
      notify.error('Could not reject terms', res.message)
    }
  }

  const handleSubmitRenewalRequest = async (e) => {
    e.preventDefault()
    if (!renewalTarget?.agreementId) return
    setBusyId(`renew-req-${renewalTarget.agreementId}`)
    const res = await requestAgreementRenewal(renewalTarget.agreementId, renewalForm)
    setBusyId('')
    if (res.success) {
      notify.success('Renewal request sent', 'The owner has been notified to review your renewal request.')
      setRenewalTarget(null)
      refreshAll()
    } else {
      notify.error('Could not submit renewal request', res.message)
    }
  }

  const handleDownloadAgreement = async (item) => {
    const res = await downloadAgreementFile(item.id, `${item.agreementNumber || item.id}.pdf`)
    if (!res.success) {
      downloadAgreement(item, item.property, item.owner, item.tenant)
    }
  }

  const handleAgreementDecision = async (decision) => {
    if (!selectedAgreement) return
    if (decision !== 'accept' && !agReason.trim()) {
      notify.error('Reason required', 'Please enter your notes before submitting.')
      return
    }
    setBusyId(`ag-dec-${selectedAgreement.id}`)
    const res = await tenantDecision(selectedAgreement.id, decision, agReason)
    setBusyId('')
    if (res.success) {
      notify.success('Agreement updated', res.message)
      setAcceptOpen(false)
      setAgReasonMode('')
      setAgReason('')
      reloadAgreements()
    } else {
      notify.error('Action failed', res.message)
    }
  }

  const handleSignAgreement = async (sig) => {
    if (!sig?.dataUrl || !selectedAgreement) return
    setBusyId(`sign-${selectedAgreement.id}`)
    const res = await recordSignature(selectedAgreement.id, 'tenant', 'Electronic signature image', sig.dataUrl, selectedAgreement.version)
    setBusyId('')
    setSignOpen(false)
    if (res.success) {
      notify.success('Signature saved', res.data?.status === 'Active' ? 'Both parties signed. Your rental is now ACTIVE!' : 'Waiting for owner signature.')
      refreshAll()
    } else {
      notify.error('Could not record signature', res.message)
    }
  }

  const handleCopyUpi = async () => {
    if (!payContext?.owner?.upi_id) return
    try {
      await navigator.clipboard.writeText(payContext.owner.upi_id)
      notify.success('UPI ID copied')
    } catch {
      notify.info('UPI ID', payContext.owner.upi_id)
    }
  }

  const handleSubmitRentPayment = async (e) => {
    e.preventDefault()
    setPayError('')
    if (!payContext?.tenancy_id) {
      setPayError('Select an active rented property first.')
      return
    }
    if (!utrNumber.trim()) {
      setPayError('Please enter your UPI UTR / transaction reference number.')
      return
    }
    const amt = Number(payAmount)
    if (!amt || Number.isNaN(amt) || amt <= 0) {
      setPayError('Enter a valid payment amount.')
      return
    }
    if (!proof?.file && !proof?.dataUrl) {
      setPayError('Please upload your payment proof screenshot (JPG, JPEG, or PNG).')
      return
    }
    if (proof?.file) {
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png']
      if (!allowedTypes.includes(String(proof.file.type || '').toLowerCase())) {
        setPayError('Only JPG, JPEG, and PNG payment proof files are allowed.')
        return
      }
      if (proof.file.size > 5 * 1024 * 1024) {
        setPayError('Payment proof screenshot must be 5 MB or smaller.')
        return
      }
    }

    setPaySubmitting(true)
    const res = await submitPayment(user.id, {
      rentalContractId: payContext.tenancy_id,
      agreementId: payContext.agreement_id,
      propertyId: payContext.property?.id,
      billingPeriod: selectedBillingPeriod,
      amount: amt,
      method: 'UPI',
      transactionRef: utrNumber.trim(),
      paymentDate,
      dueDate: selectedBill?.due_date || paymentDate,
      proofFile: proof?.file || null,
    })
    setPaySubmitting(false)

    if (res.success) {
      notify.success('Payment submitted', 'Status: PENDING_VERIFICATION. Awaiting owner verification.')
      setUtrNumber('')
      setProof(null)
      reloadPayments()
      reloadRentals()
      const refreshedCtx = await getRentalPaymentContext(selectedRentalId)
      if (refreshedCtx.success) setPayContext(refreshedCtx.data)
    } else {
      setPayError(res.message || 'Could not submit rent payment.')
    }
  }

  const propertyHistoryOptions = useMemo(() => {
    const map = new Map()
    rentPayments.forEach((p) => {
      if (p.property?.id) map.set(p.property.id, p.property.title)
    })
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }))
  }, [rentPayments])

  const filteredHistory = useMemo(() => {
    return rentPayments.filter((p) => {
      if (histProperty !== 'all' && p.propertyId !== histProperty) return false
      if (histMonth && p.billingPeriod !== histMonth && !String(p.paymentDate || '').startsWith(histMonth)) return false
      if (histStatus !== 'all') {
        if (histStatus === 'VERIFIED' && p.status !== 'Paid') return false
        if (histStatus === 'PENDING_VERIFICATION' && p.status !== 'Verification Pending') return false
        if (histStatus === 'REJECTED' && p.status !== 'Rejected') return false
      }
      return true
    })
  }, [rentPayments, histProperty, histMonth, histStatus])

  const upiDeepLink = payContext?.owner?.upi_id
    ? `upi://pay?pa=${encodeURIComponent(payContext.owner.upi_id)}&pn=${encodeURIComponent(payContext.owner.display_name || payContext.owner.name || 'Owner')}&am=${encodeURIComponent(String(payAmount || payContext.monthly_rent || ''))}&cu=INR&tn=${encodeURIComponent(`Rent ${selectedBill?.billing_month_label || selectedBillingPeriod}`)}`
    : ''

  return (
    <div>
      <PageHeader
        title="My Rentals"
        subtitle="View all your rented properties, review and sign agreements, pay rent per property, and download verified receipts."
        breadcrumbs={[{ label: 'Tenant', href: '/user/dashboard' }, { label: 'My Rentals' }]}
        actions={
          <Link to="/user/visits" className="btn-secondary btn-sm">
            <CalendarCheck className="h-3.5 w-3.5" /> My Visits
          </Link>
        }
      />

      <div className="card">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'rentals', label: 'Active Rentals', count: activeRentals.length },
              { value: 'agreements', label: 'My Agreements', count: agreements.length },
              { value: 'pay-rent', label: 'Pay Rent', count: activeRentals.length },
              { value: 'history', label: 'Payment History', count: rentPayments.length },
            ]}
            value={tab}
            onChange={switchTab}
          />
        </div>

        {/* TAB 1: ACTIVE RENTALS */}
        {tab === 'rentals' ? (
          <div className="p-4 space-y-6">
            {rentalsLoading ? (
              <LoadingState variant="cards" rows={2} />
            ) : activeRentals.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {activeRentals.map((r) => {
                  const prop = r.property_summary
                  const owner = r.owner_summary
                  const ag = r.agreement_summary
                  const fullAg = agreements.find((a) => a.id === ag?.id) || null
                  const agStatusUpper = String(ag?.agreement_status || 'ACTIVE').toUpperCase()
                  const canRequestRenewal = ag?.id && ['ACTIVE', 'EXPIRING_SOON', 'EXPIRED'].includes(agStatusUpper) && !fullAg?.activeRenewalRequestId
                  return (
                    <article key={r.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
                      <div className="relative h-44">
                        <img
                          src={prop?.cover_image || '/images/apartment-2.jpg'}
                          alt={prop?.title || 'Rented property'}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={r.contract_status} />
                            {ag?.agreement_status ? <StatusBadge status={ag.agreement_status} /> : null}
                            {ag?.agreement_number ? (
                              <span className="rounded bg-white/20 px-2 py-0.5 text-[9.5px] font-medium backdrop-blur-sm">
                                {ag.agreement_number}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1.5 font-display text-lg font-bold">{prop?.title || 'Rented Property'}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-200">
                            <MapPin className="h-3 w-3 shrink-0" /> {prop?.address || prop?.city || '—'}
                          </p>
                        </div>
                      </div>

                      <div className="p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-[10.5px]">
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Monthly Rent</p>
                            <p className="mt-0.5 text-[12.5px] font-bold text-ink">{INR(r.monthly_rent)}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Rent Billing Status</p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <StatusBadge status={r.next_billing_status || (r.outstanding_amount > 0 ? 'PENDING' : 'PAID')} />
                              {r.next_billing_month ? <span className="text-[9.5px] text-muted">{r.next_billing_month}</span> : null}
                            </div>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Next Due Date</p>
                            <p className="mt-0.5 font-semibold text-ink">{r.next_due_date ? formatDate(r.next_due_date) : `${r.rent_due_day}th monthly`}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Security Deposit</p>
                            <p className="mt-0.5 text-[12.5px] font-bold text-ink">{INR(r.security_deposit)}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Agreement Period</p>
                            <p className="mt-0.5 font-semibold text-ink">{formatDate(r.start_date)} – {formatDate(r.end_date)}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Agreement Expiry Date</p>
                            <p className="mt-0.5 font-semibold text-ink">{formatDate(ag?.end_date || r.end_date)}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line/70 px-3 py-2 text-[10.5px]">
                          <div>
                            <p className="font-semibold text-ink">Owner: {owner?.name || 'Property Owner'}</p>
                            <p className="text-[9.5px] text-muted">
                              {owner?.phone ? `${owner.phone}` : ''}
                              {owner?.phone && owner?.email ? ' · ' : ''}
                              {owner?.email || ''}
                            </p>
                          </div>
                          {r.outstanding_amount > 0 ? (
                            <Badge tone="warning">Due: {INR(r.outstanding_amount)}</Badge>
                          ) : (
                            <Badge tone="success">Up to date</Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                          <Button size="sm" onClick={() => { setSelectedRentalId(r.id); switchTab('pay-rent') }}>
                            <CreditCard className="h-3.5 w-3.5" /> Pay Rent
                          </Button>
                          {ag?.id ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => { setSelectedAgreementId(ag.id); switchTab('agreements') }}
                            >
                              <FileSignature className="h-3.5 w-3.5" /> View Agreement
                            </Button>
                          ) : null}
                          {canRequestRenewal ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openRenewalModal(fullAg || ag, r)}
                            >
                              <RefreshCcw className="h-3.5 w-3.5" /> Request Renewal
                            </Button>
                          ) : fullAg?.activeRenewalRequestId ? (
                            <Badge tone="info">Renewal {fullAg.activeRenewalRequestStatus}</Badge>
                          ) : null}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setContactOwnerTarget({ owner, property: prop })}
                          >
                            <Phone className="h-3.5 w-3.5" /> Contact Owner
                          </Button>
                          {ag?.id ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => downloadAgreementFile(ag.id, `${ag.agreement_number || ag.id}.pdf`)}
                            >
                              <Download className="h-3.5 w-3.5" /> Download
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => { setHistProperty(r.property_id); switchTab('history') }}
                          >
                            <History className="h-3.5 w-3.5" /> History
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => navigate(`/user/properties/${r.property_id}`)}>
                            <ExternalLink className="h-3.5 w-3.5" /> Property
                          </Button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                icon={Home}
                title="No active rentals yet"
                description="Schedule a visit on any rental property. Once the owner accepts your visit, click Proceed with Rental from My Visits."
                action={<Button onClick={() => navigate('/user/visits')}>Open My Visits</Button>}
              />
            )}

            {/* Past & Expired Rentals section */}
            {pastRentals.length ? (
              <div className="border-t border-line pt-5">
                <h2 className="mb-3 font-display text-[14px] font-bold text-ink">Past & Expired Rentals ({pastRentals.length})</h2>
                <div className="grid gap-3 md:grid-cols-2">
                  {pastRentals.map((r) => {
                    const ag = r.agreement_summary
                    const fullAg = agreements.find((a) => a.id === ag?.id) || null
                    const canRenewExpired = ag?.id && String(ag.agreement_status || '').toUpperCase() === 'EXPIRED' && !fullAg?.activeRenewalRequestId
                    return (
                      <div key={r.id} className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[13px] font-bold text-ink">{r.property_summary?.title || 'Rental Property'}</p>
                            <p className="text-[10px] text-muted">
                              {formatDate(r.start_date)} – {formatDate(r.end_date)} · {INR(r.monthly_rent)}/mo
                            </p>
                          </div>
                          <StatusBadge status={ag?.agreement_status || r.contract_status} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {ag?.id ? (
                            <Button size="sm" variant="secondary" onClick={() => { setSelectedAgreementId(ag.id); switchTab('agreements') }}>
                              <FileSignature className="h-3.5 w-3.5" /> View Agreement
                            </Button>
                          ) : null}
                          {canRenewExpired ? (
                            <Button size="sm" onClick={() => openRenewalModal(fullAg || ag, r)}>
                              <RefreshCcw className="h-3.5 w-3.5" /> Request Renewal
                            </Button>
                          ) : null}
                          <Button size="sm" variant="ghost" onClick={() => { setHistProperty(r.property_id); switchTab('history') }}>
                            <History className="h-3.5 w-3.5" /> Payment History
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {/* Rental Requests & Updated Terms section */}
            {rentalRequests.length ? (
              <div className="border-t border-line pt-5">
                <h2 className="mb-3 font-display text-[14px] font-bold text-ink">My Rental & Renewal Requests ({rentalRequests.length})</h2>
                <div className="space-y-3">
                  {rentalRequests.map((req) => (
                    <div key={req.id} className="flex flex-col gap-3 rounded-xl border border-line p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-3">
                        <img
                          src={req.property_summary?.cover_image || '/images/apartment-2.jpg'}
                          alt={req.property_summary?.title || 'Property'}
                          className="h-16 w-20 shrink-0 rounded-xl object-cover"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[12.5px] font-bold text-ink">{req.property_summary?.title}</p>
                            {req.request_type === 'RENEWAL' ? <Badge tone="info">Renewal Request</Badge> : null}
                            <StatusBadge status={req.status} />
                          </div>
                          {req.previous_agreement_number ? (
                            <p className="text-[10px] text-muted">Renewing agreement: <strong className="text-ink">{req.previous_agreement_number}</strong></p>
                          ) : null}
                          <p className="text-[10.5px] text-muted">
                            Rent: <strong className="text-ink">{INR(req.requested_rent)}/mo</strong> · Deposit: <strong className="text-ink">{INR(req.security_deposit)}</strong> · Duration: {req.rental_duration_months} months · Move-in: {formatDate(req.expected_move_in_date)}
                          </p>
                          {req.owner_notes ? (
                            <p className="text-[10px] text-accent">Owner note: {req.owner_notes}</p>
                          ) : null}
                          {req.rejection_reason ? (
                            <p className="text-[10px] text-danger">Reason: {req.rejection_reason}</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        {req.status === 'TERMS_UPDATED' ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleAcceptUpdatedTerms(req)}
                              loading={busyId === `accept-terms-${req.id}`}
                            >
                              <Check className="h-3.5 w-3.5" /> Accept Updated Terms
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => { setRejectTermsTarget(req); setRejectTermsReason('') }}
                            >
                              <X className="h-3.5 w-3.5" /> Reject Updated Terms
                            </Button>
                          </>
                        ) : null}
                        {req.rental_agreement_id ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => { setSelectedAgreementId(req.rental_agreement_id); switchTab('agreements') }}
                          >
                            <FileSignature className="h-3.5 w-3.5" /> Review Agreement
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

        {/* TAB 2: MY AGREEMENTS */}
        {tab === 'agreements' ? (
          <div className="p-4">
            {agLoading ? (
              <LoadingState variant="cards" rows={2} />
            ) : agreements.length ? (
              <div className="space-y-3">
                {agreements.map((ag) => (
                  <AgreementCard
                    key={ag.id}
                    agreement={ag}
                    perspective="tenant"
                    onView={() => setSelectedAgreementId(ag.id)}
                    onDownload={handleDownloadAgreement}
                    actions={
                      <>
                        {ag.tenantSignature?.status !== 'Signed' && !['Rejected', 'Terminated', 'Expired', 'Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(ag.status) ? (
                          <Button
                            size="sm"
                            onClick={() => { setSelectedAgreementId(ag.id); setSignOpen(true) }}
                          >
                            <PenLine className="h-3.5 w-3.5" /> Sign
                          </Button>
                        ) : null}
                        {['Active', 'Expiring Soon', 'Expired'].includes(ag.status) && !ag.activeRenewalRequestId ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openRenewalModal(ag)}
                          >
                            <RefreshCcw className="h-3.5 w-3.5" /> Request Renewal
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
                title="No rental agreements yet"
                description="Once you and the property owner agree on rental terms, your rental agreement will appear here for review and signing."
              />
            )}
          </div>
        ) : null}

        {/* TAB 3: PAY RENT (MULTI-PROPERTY) */}
        {tab === 'pay-rent' ? (
          <div className="p-4 space-y-5">
            {!activeRentals.length ? (
              <EmptyState
                icon={CreditCard}
                title="No active rental properties to pay rent for"
                description="Complete signing a rental agreement to activate your tenancy before paying rent."
                action={<Button onClick={() => switchTab('agreements')}>Check My Agreements</Button>}
              />
            ) : (
              <>
                <div className="rounded-xl border border-line bg-surface2/60 p-4 space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-accent">Select Property to Pay Rent</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Choose which rented property you are paying rent for. Owner UPI details and rent balance update dynamically.
                      </p>
                    </div>
                    <select
                      aria-label="Select property to pay rent"
                      className="input h-10 w-full sm:w-80 font-semibold"
                      value={selectedRentalId}
                      onChange={(e) => setSelectedRentalId(e.target.value)}
                    >
                      {activeRentals.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.property_summary?.title || 'Property'} — {INR(r.monthly_rent)}/month
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeRentals.length > 1 ? (
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {activeRentals.map((r) => {
                        const isSel = r.id === selectedRentalId
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setSelectedRentalId(r.id)}
                            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                              isSel
                                ? 'border-accent bg-accent-soft/50 ring-1 ring-accent'
                                : 'border-line bg-surface hover:border-accent/40'
                            }`}
                          >
                            <img
                              src={r.property_summary?.cover_image || '/images/apartment-2.jpg'}
                              alt=""
                              className="h-12 w-14 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[12px] font-bold text-ink">{r.property_summary?.title}</p>
                              <p className="mt-0.5 text-[10.5px] font-semibold text-accent">{INR(r.monthly_rent)}/month</p>
                              <p className="truncate text-[9.5px] text-muted">Owner: {r.owner_summary?.name}</p>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>

                {payContextLoading ? (
                  <LoadingState message="Loading selected property payment details…" />
                ) : payContext ? (
                  <div className="grid gap-5 xl:grid-cols-[1.05fr_1.15fr]">
                    {/* Left: Selected Property + Selected Owner UPI QR + Rent Summary */}
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Property Details</p>
                        <div className="flex items-start gap-3">
                          <img
                            src={payContext.property?.cover_image || '/images/apartment-2.jpg'}
                            alt={payContext.property?.title || 'Property'}
                            className="h-16 w-20 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0">
                            <h3 className="text-[14px] font-bold text-ink">{payContext.property?.title}</h3>
                            <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-muted">
                              <MapPin className="h-3 w-3 shrink-0" /> {payContext.property?.address || payContext.property?.city}
                            </p>
                            {payContext.agreement_number ? (
                              <p className="mt-1 text-[9.5px] text-muted">Agreement: {payContext.agreement_number}</p>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Rent Details</p>
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 text-[10.5px]">
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Monthly Rent</p>
                            <p className="mt-0.5 text-[13px] font-bold text-ink">{INR(payContext.monthly_rent)}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Billing Month</p>
                            <p className="mt-0.5 font-semibold text-ink">{selectedBill?.billing_month_label || selectedBillingPeriod}</p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Rent Due Date</p>
                            <p className="mt-0.5 font-semibold text-ink">
                              {selectedBill?.due_date ? formatDate(selectedBill.due_date) : `${payContext.rent_due_day}th monthly`}
                            </p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Outstanding Amount</p>
                            <p className="mt-0.5 text-[13px] font-bold text-ink">
                              {INR(selectedBill?.outstanding_amount ?? payContext.total_outstanding ?? 0)}
                            </p>
                          </div>
                          <div className="rounded-lg bg-surface2 p-2.5">
                            <p className="text-[9px] text-muted">Late Fee</p>
                            <p className="mt-0.5 font-semibold text-ink">{INR(selectedBill?.late_fee || 0)}</p>
                          </div>
                          <div className="rounded-lg border border-accent/25 bg-accent-soft/50 p-2.5">
                            <p className="text-[9px] font-semibold text-accent">Total Payable</p>
                            <p className="mt-0.5 text-[13px] font-bold text-ink">
                              {INR(selectedBill?.outstanding_amount ?? payContext.monthly_rent)}
                            </p>
                          </div>
                        </div>
                        {selectedBill?.has_pending_verification ? (
                          <div className="rounded-lg border border-warning/25 bg-warning-soft p-2.5 text-[10px] text-warning">
                            A payment for <strong>{selectedBill.billing_month_label}</strong> is currently awaiting owner verification.
                          </div>
                        ) : selectedBill?.billing_status === 'PAID' ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[10px] text-emerald-800">
                            Rent for <strong>{selectedBill.billing_month_label}</strong> is verified and paid in full.
                          </div>
                        ) : null}
                      </div>

                      <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Owner UPI Payment Details</p>
                        <div className="rounded-lg bg-surface2 px-3 py-2 text-[11px]">
                          <p className="text-[9.5px] text-muted">Owner Name</p>
                          <p className="font-semibold text-ink">{payContext.owner?.name}</p>
                        </div>

                        {!payContext.owner?.upi_configured ? (
                          <div className="rounded-xl border border-warning/25 bg-warning-soft p-3.5 text-[11px] font-medium text-warning">
                            Owner has not configured UPI payment details yet.
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface2 px-3 py-2">
                              <div className="min-w-0">
                                <p className="text-[9.5px] text-muted">Owner UPI ID</p>
                                <code className="block truncate text-[12px] font-semibold text-ink">
                                  {payContext.owner.upi_id || 'UPI ID not provided — scan QR below'}
                                </code>
                              </div>
                              {payContext.owner.upi_id ? (
                                <Button size="sm" variant="secondary" onClick={handleCopyUpi}>
                                  <Copy className="h-3.5 w-3.5" /> Copy
                                </Button>
                              ) : null}
                            </div>

                            {payContext.owner.has_qr && qrBlobUrl ? (
                              <div className="flex flex-col items-center rounded-xl border border-line bg-white p-3">
                                <img
                                  src={qrBlobUrl}
                                  alt={`Owner UPI QR for ${payContext.owner.name}`}
                                  className="h-56 w-56 object-contain"
                                />
                                <p className="mt-2 text-[10px] text-slate-600">
                                  Scan with GPay, PhonePe, Paytm, or any UPI app
                                </p>
                              </div>
                            ) : (
                              <p className="rounded-lg bg-surface2 p-3 text-center text-[10.5px] text-muted">
                                {payContext.owner.has_qr
                                  ? 'Owner UPI QR image could not be loaded right now. Use the Owner UPI ID above or ask the owner to re-upload the QR.'
                                  : 'Owner has not configured UPI QR image yet. Use the Owner UPI ID above.'}
                              </p>
                            )}

                            {upiDeepLink ? (
                              <a href={upiDeepLink} className="btn-secondary btn-sm w-full justify-center">
                                <Smartphone className="h-3.5 w-3.5" /> Pay using UPI App
                              </a>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Right: Payment Submission Form */}
                    <form onSubmit={handleSubmitRentPayment} className="rounded-2xl border border-line bg-surface p-5 space-y-4 h-fit">
                      <div>
                        <h3 className="font-display text-[15px] font-bold text-ink">Submit Rent Payment Proof</h3>
                        <p className="mt-0.5 text-[10.5px] text-muted">
                          Complete your transfer in your UPI app for <strong>{payContext.property?.title}</strong>, then enter the UTR and upload your payment screenshot.
                        </p>
                      </div>

                      {payError ? (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700" role="alert">
                          {payError}
                        </div>
                      ) : null}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="pay-billing-month" className="mb-1 block text-[11px] font-semibold text-ink">
                            Billing Month *
                          </label>
                          <select
                            id="pay-billing-month"
                            className="input"
                            value={selectedBillingPeriod}
                            onChange={(e) => setSelectedBillingPeriod(e.target.value)}
                            required
                          >
                            {(payContext.billing_records || []).map((b) => (
                              <option key={b.billing_period} value={b.billing_period}>
                                {b.billing_month_label} ({b.billing_status})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label htmlFor="pay-amount" className="mb-1 block text-[11px] font-semibold text-ink">
                            Payment Amount (INR) *
                          </label>
                          <input
                            id="pay-amount"
                            type="number"
                            min="1"
                            step="0.01"
                            required
                            className="input"
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                          />
                        </div>

                        <div>
                          <label htmlFor="pay-utr" className="mb-1 block text-[11px] font-semibold text-ink">
                            UTR / Transaction Reference Number *
                          </label>
                          <input
                            id="pay-utr"
                            type="text"
                            required
                            className="input"
                            value={utrNumber}
                            onChange={(e) => setUtrNumber(e.target.value)}
                            placeholder="e.g. 432198765432"
                          />
                        </div>

                        <div>
                          <label htmlFor="pay-date" className="mb-1 block text-[11px] font-semibold text-ink">
                            Payment Date *
                          </label>
                          <input
                            id="pay-date"
                            type="date"
                            required
                            className="input"
                            value={paymentDate}
                            onChange={(e) => setPaymentDate(e.target.value)}
                          />
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[11px] font-semibold text-ink">Payment Proof Screenshot (JPG, JPEG, PNG) *</p>
                        <ImageUploader
                          value={proof}
                          onChange={setProof}
                          preserveOriginal
                          accept="image/jpeg,image/png"
                          hint="Upload screenshot from your UPI app. JPG, JPEG or PNG up to 5 MB."
                        />
                      </div>

                      <div className="rounded-lg bg-warning-soft p-3 text-[9.5px] leading-relaxed text-warning">
                        Submitted payments start with status <strong>PENDING_VERIFICATION</strong>. Your rent balance is updated only after the Owner verifies actual receipt.
                      </div>

                      <Button
                        type="submit"
                        className="w-full"
                        loading={paySubmitting}
                        disabled={Boolean(selectedBill?.has_pending_verification || selectedBill?.billing_status === 'PAID')}
                      >
                        <UploadCloud className="h-4 w-4" /> Submit Rent Payment
                      </Button>
                    </form>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {/* TAB 4: PAYMENT HISTORY */}
        {tab === 'history' ? (
          <div className="p-4 space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <select
                aria-label="Filter by property"
                className="input h-9 py-1 text-[11px]"
                value={histProperty}
                onChange={(e) => setHistProperty(e.target.value)}
              >
                <option value="all">All properties</option>
                {propertyHistoryOptions.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <input
                aria-label="Filter by month"
                type="month"
                className="input h-9 py-1 text-[11px]"
                value={histMonth}
                onChange={(e) => setHistMonth(e.target.value)}
              />
              <select
                aria-label="Filter by status"
                className="input h-9 py-1 text-[11px]"
                value={histStatus}
                onChange={(e) => setHistStatus(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="VERIFIED">Verified</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>

            {payLoading ? (
              <LoadingState variant="table" rows={4} />
            ) : filteredHistory.length ? (
              <div className="table-shell rounded-xl border border-line">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Property</th>
                      <th>Owner</th>
                      <th>Billing Month</th>
                      <th>Amount</th>
                      <th>Payment Date</th>
                      <th>UTR Number</th>
                      <th>Status</th>
                      <th className="text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((p) => (
                      <tr key={p.id}>
                        <td className="font-medium text-ink">{p.property?.title || '—'}</td>
                        <td className="text-ink">{p.owner?.name || '—'}</td>
                        <td className="text-ink">{p.period}</td>
                        <td className="font-semibold text-ink">{INR(p.amount)}</td>
                        <td className="whitespace-nowrap text-muted">{formatDate(p.paymentDate)}</td>
                        <td><code className="text-[10.5px] text-ink">{p.transactionRef || '—'}</code></td>
                        <td><StatusBadge status={p.status === 'Paid' ? 'Verified' : p.status} /></td>
                        <td>
                          <div className="flex justify-end gap-1">
                            <Button size="sm" variant="secondary" onClick={() => setSelectedPayment(p)}>
                              View
                            </Button>
                            {p.status === 'Paid' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => downloadPaymentReceiptPdf(p.id, `rent-receipt-${p.receiptNumber || p.id.slice(0, 8)}.pdf`)}
                              >
                                <Download className="h-3.5 w-3.5" /> Receipt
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
              <EmptyState
                icon={ReceiptText}
                title="No payment records found"
                description="Submit rent payments from the Pay Rent tab to see your payment history and receipts here."
              />
            )}
          </div>
        ) : null}
      </div>

      {/* Reject Updated Terms Modal */}
      <Modal
        open={Boolean(rejectTermsTarget)}
        onClose={() => setRejectTermsTarget(null)}
        title="Reject updated rental terms"
        size="sm"
      >
        <form onSubmit={handleRejectUpdatedTerms} className="space-y-4">
          <Textarea
            label="Reason *"
            required
            rows={3}
            value={rejectTermsReason}
            onChange={(e) => setRejectTermsReason(e.target.value)}
            placeholder="Let the owner know why you cannot accept the updated terms..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectTermsTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={Boolean(rejectTermsTarget && busyId === `reject-terms-${rejectTermsTarget.id}`)}>
              Reject Terms
            </Button>
          </div>
        </form>
      </Modal>

      {/* Agreement Review & Sign Drawer */}
      <Drawer
        open={Boolean(selectedAgreement)}
        onClose={() => setSelectedAgreementId(null)}
        title="Rental Agreement"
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
              {['Pending Tenant Review', 'Changes Requested'].includes(selectedAgreement.status) && !selectedAgreement.tenantAccepted ? (
                <>
                  <Button onClick={() => setAcceptOpen(true)}><CheckCircle2 className="h-4 w-4" /> Accept Terms</Button>
                  <Button variant="secondary" onClick={() => setAgReasonMode('changes')}><RefreshCcw className="h-4 w-4" /> Request Changes</Button>
                  <Button variant="danger" onClick={() => setAgReasonMode('reject')}><X className="h-4 w-4" /> Reject</Button>
                </>
              ) : null}
              {selectedAgreement.tenantSignature?.status !== 'Signed' && !['Rejected', 'Terminated', 'Expired', 'Expiring Soon', 'Renewal Requested', 'Renewal Pending'].includes(selectedAgreement.status) ? (
                <Button onClick={() => setSignOpen(true)}>
                  <PenLine className="h-4 w-4" /> Sign Agreement
                </Button>
              ) : null}
              {['Active', 'Expiring Soon', 'Expired'].includes(selectedAgreement.status) && !selectedAgreement.activeRenewalRequestId ? (
                <Button variant="secondary" onClick={() => openRenewalModal(selectedAgreement)}>
                  <RefreshCcw className="h-4 w-4" /> Request Renewal
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => handleDownloadAgreement(selectedAgreement)}>
                <Download className="h-4 w-4" /> Download Agreement PDF
              </Button>
            </div>

            <div className="border-t border-line pt-4">
              <h3 className="text-[11px] font-bold text-ink">Agreement history</h3>
              <div className="mt-2"><AgreementTimeline history={selectedAgreement.history} /></div>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={acceptOpen}
        onClose={() => setAcceptOpen(false)}
        onConfirm={() => handleAgreementDecision('accept')}
        loading={Boolean(selectedAgreement && busyId === `ag-dec-${selectedAgreement.id}`)}
        title="Accept agreement terms?"
        description="Acceptance is tracked separately from electronic signing."
        confirmLabel="Accept Terms"
      />

      <Modal
        open={Boolean(agReasonMode)}
        onClose={() => setAgReasonMode('')}
        title={agReasonMode === 'reject' ? 'Reject agreement' : 'Request changes'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAgReasonMode('')}>Cancel</Button>
            <Button variant={agReasonMode === 'reject' ? 'danger' : 'primary'} onClick={() => handleAgreementDecision(agReasonMode)}>
              Submit
            </Button>
          </>
        }
      >
        <Textarea label="Notes *" required rows={3} value={agReason} onChange={(e) => setAgReason(e.target.value)} />
      </Modal>

      <SignaturePad
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onSave={handleSignAgreement}
        title="Tenant signature"
        partyName={selectedAgreement?.tenant?.name || user.name}
      />

      {/* Payment Details Drawer */}
      <Drawer
        open={Boolean(selectedPayment)}
        onClose={() => setSelectedPayment(null)}
        title="Payment details"
        description={selectedPayment?.period}
        size="md"
      >
        {selectedPayment ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[9.5px] uppercase text-muted">Amount</p>
                <p className="mt-0.5 font-display text-2xl font-bold text-ink">{INR(selectedPayment.amount)}</p>
              </div>
              <StatusBadge status={selectedPayment.status === 'Paid' ? 'Verified' : selectedPayment.status} />
            </div>
            <div className="space-y-2 rounded-xl border border-line p-3 text-[10.5px]">
              {[
                ['Property', selectedPayment.property?.title],
                ['Owner', selectedPayment.owner?.name],
                ['Billing Month', selectedPayment.period],
                ['Payment Date', formatDate(selectedPayment.paymentDate)],
                ['UTR Number', selectedPayment.transactionRef || '—'],
                ['Receipt Number', selectedPayment.receiptNumber || 'Pending verification'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0 last:pb-0">
                  <span className="text-muted">{k}</span>
                  <span className="text-right font-medium text-ink">{v || '—'}</span>
                </div>
              ))}
            </div>
            {selectedPayment.proofUrl ? (
              <div>
                <p className="mb-1.5 text-[9.5px] font-semibold uppercase text-muted">Payment Proof</p>
                <AuthorizedImage src={selectedPayment.proofUrl} alt="Payment proof" className="max-h-[280px] w-full rounded-xl border border-line object-contain" />
              </div>
            ) : null}
            {selectedPayment.rejectionReason ? (
              <div className="rounded-lg bg-danger-soft p-3 text-[10.5px] text-danger">
                <strong>Rejection reason:</strong> {selectedPayment.rejectionReason}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {selectedPayment.status === 'Paid' ? (
                <Button onClick={() => setReceipt(selectedPayment)}>
                  <ReceiptText className="h-4 w-4" /> View & Download Receipt
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => setSelectedPayment(null)}>Close</Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ReceiptPreview open={Boolean(receipt)} onClose={() => setReceipt(null)} payment={receipt} />

      {/* Request Agreement Renewal Modal */}
      <Modal
        open={Boolean(renewalTarget)}
        onClose={() => setRenewalTarget(null)}
        title="Request Agreement Renewal"
        description={renewalTarget ? `${renewalTarget.propertyTitle} (${renewalTarget.agreementNumber}) · Current expiry: ${formatDate(renewalTarget.endDate)}` : ''}
        size="md"
      >
        <form onSubmit={handleSubmitRenewalRequest} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Proposed Monthly Rent (INR) *</label>
              <input type="number" min="1" required className="input" value={renewalForm.requestedRent} onChange={(e) => setRenewalForm((f) => ({ ...f, requestedRent: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Security Deposit (INR) *</label>
              <input type="number" min="0" required className="input" value={renewalForm.securityDeposit} onChange={(e) => setRenewalForm((f) => ({ ...f, securityDeposit: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Duration (Months) *</label>
              <input type="number" min="1" max="120" required className="input" value={renewalForm.rentalDurationMonths} onChange={(e) => setRenewalForm((f) => ({ ...f, rentalDurationMonths: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Renewal Start Date *</label>
              <input type="date" required className="input" value={renewalForm.proposedStartDate} onChange={(e) => setRenewalForm((f) => ({ ...f, proposedStartDate: e.target.value }))} />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-ink">Rent Due Day (1-28)</label>
              <input type="number" min="1" max="28" required className="input" value={renewalForm.rentDueDay} onChange={(e) => setRenewalForm((f) => ({ ...f, rentDueDay: e.target.value }))} />
            </div>
          </div>
          <Textarea
            label="Message for Owner"
            rows={3}
            value={renewalForm.additionalMessage}
            onChange={(e) => setRenewalForm((f) => ({ ...f, additionalMessage: e.target.value }))}
            placeholder="Let the owner know you would like to renew your rental agreement..."
          />
          <p className="rounded-lg bg-surface2 p-2.5 text-[10px] text-muted">
            The owner will review your renewal request, may accept or propose updated terms, and both parties must sign the new agreement before activation.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRenewalTarget(null)}>Cancel</Button>
            <Button type="submit" loading={Boolean(renewalTarget && busyId === `renew-req-${renewalTarget.agreementId}`)}>
              Send Renewal Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Contact Owner Modal */}
      <Modal
        open={Boolean(contactOwnerTarget)}
        onClose={() => setContactOwnerTarget(null)}
        title="Contact Property Owner"
        description={contactOwnerTarget?.property?.title || ''}
        size="sm"
      >
        {contactOwnerTarget ? (
          <div className="space-y-3 text-[11px]">
            <div className="rounded-xl border border-line bg-surface2 p-3 space-y-1.5">
              <p className="font-bold text-ink">{contactOwnerTarget.owner?.name || 'Property Owner'}</p>
              {contactOwnerTarget.owner?.email ? (
                <p className="flex items-center gap-1.5 text-muted">
                  <Mail className="h-3.5 w-3.5" />
                  <a href={`mailto:${contactOwnerTarget.owner.email}`} className="text-accent hover:underline">{contactOwnerTarget.owner.email}</a>
                </p>
              ) : null}
              {contactOwnerTarget.owner?.phone ? (
                <p className="flex items-center gap-1.5 text-muted">
                  <Phone className="h-3.5 w-3.5" />
                  <a href={`tel:${contactOwnerTarget.owner.phone}`} className="text-accent hover:underline">{contactOwnerTarget.owner.phone}</a>
                </p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setContactOwnerTarget(null)}>Close</Button>
              <Button onClick={() => { setContactOwnerTarget(null); navigate('/user/enquiries') }}>Open Enquiries</Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
