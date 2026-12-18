import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BadgeIndianRupee,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Handshake,
  IndianRupee,
  MapPin,
  MessageSquare,
  Scale,
  XCircle,
} from 'lucide-react'
import {
  confirmPurchaseTerms,
  decideOffer,
  formatPurchaseStatus,
  getPurchase,
  listPurchases,
  submitNegotiation,
  submitPurchaseTerms,
} from '../../services/purchaseService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import PurchaseStepper from '../../components/purchase/PurchaseStepper'
import PurchaseDocumentsAndPayments from '../../components/purchase/PurchaseDocumentsAndPayments'
import { formatDate, formatDateTime, INR as formatINR } from '../../utils/format'
import { notify } from '../../components/common/Toast'

const SECTION_META = {
  purchases: {
    buyerTitle: 'Purchase Requests',
    ownerTitle: 'Purchase Offers',
    subtitle: 'Manage purchase offers, counter-offers, negotiation history and mutual purchase terms.',
    stages: ['PURCHASE_REQUESTED', 'OFFER_UNDER_REVIEW', 'NEGOTIATION', 'OFFER_ACCEPTED', 'TERMS_CONFIRMED'],
  },
  agreements: {
    buyerTitle: 'My Agreements',
    ownerTitle: 'Sale Agreements',
    subtitle: 'Generate, review, revise and download versioned property Sale Agreement PDFs.',
    stages: ['TERMS_CONFIRMED', 'AGREEMENT_DRAFT', 'PENDING_BUYER_REVIEW', 'PENDING_BUYER_SIGNATURE', 'PENDING_OWNER_SIGNATURE', 'SIGNED'],
  },
  signatures: {
    buyerTitle: 'E-Signatures',
    ownerTitle: 'E-Signatures',
    subtitle: 'Capture sequential Buyer and Owner signature acknowledgments with SHA-256 document verification.',
    stages: ['PENDING_BUYER_REVIEW', 'PENDING_BUYER_SIGNATURE', 'PENDING_OWNER_SIGNATURE', 'SIGNED'],
  },
  payments: {
    buyerTitle: 'Payments',
    ownerTitle: 'Payment Verification',
    subtitle: 'Submit advance and balance payment UTR proofs, verify receipts and track home loan milestones.',
    stages: ['SIGNED', 'ADVANCE_PENDING', 'PENDING_VERIFICATION', 'ADVANCE_VERIFIED', 'BALANCE_PENDING', 'PAYMENT_REJECTED', 'PAYMENT_COMPLETED'],
  },
  registration: {
    buyerTitle: 'Registration Tracking',
    ownerTitle: 'Registration Management',
    subtitle: 'Track Sub-Registrar appointments, sale deed registration proof and mutual possession handover.',
    stages: ['PAYMENT_COMPLETED', 'REGISTRATION_PENDING', 'REGISTRATION_SCHEDULED', 'REGISTRATION_IN_PROGRESS', 'REGISTERED', 'POSSESSION_PENDING'],
  },
  history: {
    buyerTitle: 'Purchase History',
    ownerTitle: 'Sales History',
    subtitle: 'Complete audit log of completed property sales, sold assets and closed purchase transactions.',
    stages: ['TRANSACTION_COMPLETED', 'OFFER_REJECTED', 'AGREEMENT_REJECTED', 'TRANSACTION_CANCELLED'],
  },
}

export default function PurchaseWorkspace({ roleMode = 'buyer', section = 'purchases' }) {
  const isOwner = roleMode === 'owner'
  const meta = SECTION_META[section] || SECTION_META.purchases
  const title = isOwner ? meta.ownerTitle : meta.buyerTitle
  usePageTitle(title)
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [scopeTab, setScopeTab] = useState('all')
  const [selectedId, setSelectedId] = useState(() => params.get('purchase') || '')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState('')

  // Negotiation controls
  const [negPrice, setNegPrice] = useState('')
  const [negMsg, setNegMsg] = useState('')

  // Terms confirmation form
  const [termsForm, setTermsForm] = useState({
    finalPrice: '',
    advanceAmount: '',
    paymentMethod: 'FULL_PAYMENT',
    paymentSchedule: '20% advance on signing; 80% balance prior to Sub-Registrar registration',
    expectedRegistrationDate: '',
    expectedPossessionDate: '',
    additionalTerms: '',
  })

  const { data: purchases = [], loading, reload } = useApi(() => listPurchases(), [user.id, section])

  const filteredList = useMemo(() => {
    if (scopeTab === 'stage') {
      return purchases.filter((item) => meta.stages.includes(item.status))
    }
    if (section === 'history') {
      return purchases.filter((item) => meta.stages.includes(item.status) || item.property_summary?.status === 'SOLD')
    }
    return purchases
  }, [purchases, scopeTab, section, meta.stages])

  useEffect(() => {
    const paramId = params.get('purchase')
    if (paramId) {
      setSelectedId(paramId)
    } else if (filteredList.length && (!selectedId || !filteredList.some((p) => p.id === selectedId))) {
      setSelectedId(filteredList[0].id)
    }
  }, [params, filteredList, selectedId])

  const loadDetail = async (id) => {
    if (!id) {
      setDetail(null)
      return
    }
    setDetailLoading(true)
    const res = await getPurchase(id)
    setDetailLoading(false)
    if (res.success && res.data) {
      setDetail(res.data)
      const activeTerms = res.data.active_terms
      const baseFinal = activeTerms?.final_price || res.data.current_agreed_price || res.data.offered_price
      const defaultAdvance = activeTerms?.advance_amount ?? Math.round(baseFinal * 0.2)
      const regDefault = new Date()
      regDefault.setDate(regDefault.getDate() + 30)
      const posDefault = new Date()
      posDefault.setDate(posDefault.getDate() + 45)
      setTermsForm({
        finalPrice: String(Math.round(baseFinal || 0)),
        advanceAmount: String(Math.round(defaultAdvance || 0)),
        paymentMethod: activeTerms?.payment_method || res.data.payment_method || 'FULL_PAYMENT',
        paymentSchedule: activeTerms?.payment_schedule || '20% advance after agreement signing; 80% balance prior to registration',
        expectedRegistrationDate: activeTerms?.expected_registration_date || regDefault.toISOString().slice(0, 10),
        expectedPossessionDate: activeTerms?.expected_possession_date || posDefault.toISOString().slice(0, 10),
        additionalTerms: activeTerms?.additional_terms || '',
      })
      setNegPrice(String(Math.round(res.data.current_agreed_price || res.data.offered_price || 0)))
    }
  }

  useEffect(() => {
    loadDetail(selectedId)
  }, [selectedId])

  const refreshAll = async () => {
    await reload()
    if (selectedId) await loadDetail(selectedId)
  }

  const selectPurchase = (id) => {
    setSelectedId(id)
    setParams({ purchase: id })
  }

  const handleOfferDecision = async (action) => {
    if (!detail) return
    if (action === 'negotiate' && (!negPrice || Number(negPrice) <= 0)) {
      notify.error('Price required', 'Enter a valid proposed counter price.')
      return
    }
    setBusy(`offer-${action}`)
    const res = await decideOffer(detail.id, {
      action,
      counterPrice: action === 'negotiate' ? Number(negPrice) : undefined,
      message: negMsg.trim() || undefined,
    })
    setBusy('')
    if (res.success) {
      setNegMsg('')
      notify.success('Offer updated', res.message)
      refreshAll()
    } else {
      notify.error('Could not update offer', res.message)
    }
  }

  const handleNegotiate = async ({ acceptCurrent = false }) => {
    if (!detail) return
    if (!acceptCurrent && (!negPrice || Number(negPrice) <= 0)) {
      notify.error('Valid price required', 'Enter a valid revised price greater than zero.')
      return
    }
    setBusy(acceptCurrent ? 'neg-accept' : 'neg-counter')
    const res = await submitNegotiation(detail.id, {
      proposedPrice: Number(negPrice || detail.current_agreed_price || detail.offered_price),
      message: negMsg.trim() || (acceptCurrent ? 'Accepted current offered price' : undefined),
      acceptCurrent,
    })
    setBusy('')
    if (res.success) {
      setNegMsg('')
      notify.success('Negotiation updated', res.message)
      refreshAll()
    } else {
      notify.error('Negotiation update failed', res.message)
    }
  }

  const remainingTermsBalance = Math.max(
    0,
    (Number(termsForm.finalPrice) || 0) - (Number(termsForm.advanceAmount) || 0),
  )

  const handleSubmitTerms = async (e) => {
    e.preventDefault()
    if (!detail) return
    const finalNum = Number(termsForm.finalPrice)
    const advNum = Number(termsForm.advanceAmount)
    if (!finalNum || finalNum <= 0) {
      notify.error('Invalid final price', 'Final property price must be greater than zero.')
      return
    }
    if (Number.isNaN(advNum) || advNum < 0 || advNum > finalNum) {
      notify.error('Invalid advance', 'Advance amount cannot be negative or exceed the final purchase price.')
      return
    }
    if (!termsForm.paymentSchedule.trim() || !termsForm.expectedRegistrationDate || !termsForm.expectedPossessionDate) {
      notify.error('Missing fields', 'Payment schedule, registration date and possession date are required.')
      return
    }
    setBusy('submit-terms')
    const res = await submitPurchaseTerms(detail.id, {
      finalPrice: finalNum,
      advanceAmount: advNum,
      paymentMethod: termsForm.paymentMethod,
      paymentSchedule: termsForm.paymentSchedule.trim(),
      expectedRegistrationDate: termsForm.expectedRegistrationDate,
      expectedPossessionDate: termsForm.expectedPossessionDate,
      additionalTerms: termsForm.additionalTerms.trim() || undefined,
    })
    setBusy('')
    if (res.success) {
      notify.success('Terms saved', res.message)
      refreshAll()
    } else {
      notify.error('Could not save terms', res.message)
    }
  }

  const handleConfirmTerms = async (termsId) => {
    if (!detail) return
    setBusy('confirm-terms')
    const res = await confirmPurchaseTerms(detail.id, termsId)
    setBusy('')
    if (res.success) {
      notify.success('Terms confirmed', res.message)
      refreshAll()
    } else {
      notify.error('Confirmation failed', res.message)
    }
  }

  const stageMatchesCount = purchases.filter((p) => meta.stages.includes(p.status)).length

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={meta.subtitle}
        breadcrumbs={[
          { label: isOwner ? 'Owner' : 'Buyer', href: isOwner ? '/owner/dashboard' : '/user/dashboard' },
          { label: title },
        ]}
        actions={
          <Link
            to={isOwner ? '/owner/visits' : '/user/visits'}
            className="btn-secondary btn-sm"
          >
            {isOwner ? 'Visit Requests' : 'My Visits'}
          </Link>
        }
      />

      <div className="mb-4 card px-4 pt-3">
        <Tabs
          tabs={[
            { value: 'all', label: section === 'history' ? 'Completed & Closed' : 'All Transactions', count: section === 'history' ? stageMatchesCount : purchases.length },
            ...(section !== 'history' ? [{ value: 'stage', label: 'Current Stage Only', count: stageMatchesCount }] : []),
          ]}
          value={scopeTab}
          onChange={setScopeTab}
        />
      </div>

      {loading ? (
        <LoadingState variant="cards" rows={3} />
      ) : !filteredList.length ? (
        <div className="card">
          <EmptyState
            icon={BadgeIndianRupee}
            title={`No records in ${title}`}
            description={
              isOwner
                ? 'When buyers book a visit and submit a purchase offer after visit acceptance, the transaction appears here.'
                : 'Schedule a property visit, get owner acceptance, and click Proceed to Purchase to start a transaction.'
            }
            action={
              <Link to={isOwner ? '/owner/visits' : '/user/visits'} className="btn-primary btn-sm">
                Go to {isOwner ? 'Visit Requests' : 'My Visits'} <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
          {/* Left selector column */}
          <div className="space-y-2.5">
            {filteredList.map((item) => {
              const active = item.id === selectedId
              const isSold = item.property_summary?.status === 'SOLD' || item.status === 'TRANSACTION_COMPLETED'
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectPurchase(item.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-accent bg-accent-soft/40 shadow-sm'
                      : 'border-line bg-surface hover:border-accent/30'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={item.property_summary?.cover_image || '/images/apartment-2.jpg'}
                      alt=""
                      className="h-14 w-16 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="truncate text-[12px] font-bold text-ink">{item.property_summary?.title || 'Property Purchase'}</p>
                        {isSold ? <Badge tone="danger">SOLD</Badge> : null}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                        <MapPin className="h-3 w-3" /> {item.property_summary?.city || 'India'}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-accent">
                          {formatINR(item.current_agreed_price || item.offered_price)}
                        </span>
                        <StatusBadge status={formatPurchaseStatus(item.status)} />
                      </div>
                      <p className="mt-1 text-[9.5px] text-muted">
                        {isOwner ? `Buyer: ${item.buyer_summary?.name || 'Buyer'}` : `Owner: ${item.owner_summary?.name || 'Owner'}`}
                      </p>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Right detail panel */}
          <div className="space-y-4">
            {detailLoading || !detail ? (
              <div className="card p-6">
                <LoadingState variant="cards" rows={2} />
              </div>
            ) : (
              <>
                <div className="card p-4 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-lg font-bold text-ink">{detail.property_summary?.title}</h3>
                        {(detail.property_summary?.status === 'SOLD' || detail.status === 'TRANSACTION_COMPLETED') ? (
                          <Badge tone="danger">SOLD</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {detail.property_summary?.locality ? `${detail.property_summary.locality}, ` : ''}
                        {detail.property_summary?.city}, {detail.property_summary?.state} · Ref #{detail.id}
                      </p>
                    </div>
                    <div className="text-right text-[11px]">
                      <p className="text-muted">Agreed / Offered Price</p>
                      <p className="font-display text-base font-bold text-ink">
                        {formatINR(detail.current_agreed_price || detail.offered_price)}
                      </p>
                    </div>
                  </div>

                  <PurchaseStepper status={detail.status} />

                  <div className="grid gap-2.5 sm:grid-cols-3 text-[11px]">
                    <div className="rounded-xl bg-surface2 p-3">
                      <p className="text-muted">Initial Offer & Method</p>
                      <p className="mt-0.5 font-semibold text-ink">
                        {formatINR(detail.offered_price)} · {detail.payment_method === 'HOME_LOAN' ? 'Home Loan' : 'Full Payment'}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted">Target Date: {formatDate(detail.expected_purchase_date)}</p>
                    </div>
                    <div className="rounded-xl bg-surface2 p-3">
                      <p className="text-muted">Buyer</p>
                      <p className="mt-0.5 font-semibold text-ink">{detail.buyer_summary?.name}</p>
                      <p className="mt-0.5 text-[10px] text-muted">{detail.buyer_summary?.phone || detail.buyer_summary?.email}</p>
                    </div>
                    <div className="rounded-xl bg-surface2 p-3">
                      <p className="text-muted">Owner</p>
                      <p className="mt-0.5 font-semibold text-ink">{detail.owner_summary?.name}</p>
                      <p className="mt-0.5 text-[10px] text-muted">{detail.owner_summary?.phone || detail.owner_summary?.email}</p>
                    </div>
                  </div>
                </div>

                {/* STEP 3 & 4: OFFER REVIEW, NEGOTIATION & TERMS */}
                {(section === 'purchases' || section === 'agreements' || section === 'history') ? (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {/* Offer & Price Negotiation */}
                    <section className="card p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-line pb-2.5">
                        <div className="flex items-center gap-2">
                          <Handshake className="h-4 w-4 text-accent" />
                          <h4 className="font-display text-sm font-bold text-ink">Offer & Price Negotiation</h4>
                        </div>
                        <Badge tone="neutral">{detail.negotiations?.length || 0} entries</Badge>
                      </div>

                      {detail.buyer_message ? (
                        <div className="rounded-lg bg-surface2 p-2.5 text-[11px]">
                          <p className="text-[9.5px] font-semibold uppercase text-muted">Buyer initial message</p>
                          <p className="mt-0.5 text-ink">{detail.buyer_message}</p>
                        </div>
                      ) : null}

                      {/* Immutable negotiation log */}
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {detail.negotiations?.map((entry) => (
                          <div key={entry.id} className="rounded-xl border border-line bg-surface2/50 p-2.5 text-[10.5px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink">
                                {entry.proposer_name} ({entry.proposer_role})
                              </span>
                              <span className="font-bold text-accent">{formatINR(entry.proposed_price)}</span>
                            </div>
                            {entry.message ? <p className="mt-1 text-ink">{entry.message}</p> : null}
                            <p className="mt-1 flex items-center gap-1 text-[9.5px] text-muted">
                              <Clock3 className="h-2.5 w-2.5" /> {formatDateTime(entry.created_at)} · {formatPurchaseStatus(entry.decision)}
                            </p>
                          </div>
                        ))}
                      </div>

                      {/* Owner Initial Offer Review */}
                      {isOwner && ['PURCHASE_REQUESTED', 'OFFER_UNDER_REVIEW'].includes(detail.status) ? (
                        <div className="space-y-2.5 border-t border-line pt-3">
                          <p className="text-[11px] font-semibold text-ink">Review Buyer Offer</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <input
                              type="number"
                              min="1"
                              className="input text-[11px]"
                              value={negPrice}
                              onChange={(e) => setNegPrice(e.target.value)}
                              placeholder="Counter offer price (INR)"
                            />
                            <input
                              type="text"
                              className="input text-[11px]"
                              value={negMsg}
                              onChange={(e) => setNegMsg(e.target.value)}
                              placeholder="Optional note / reason"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" onClick={() => handleOfferDecision('accept')} loading={busy === 'offer-accept'}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Accept Offer
                            </Button>
                            <Button size="sm" variant="secondary" onClick={() => handleOfferDecision('negotiate')} loading={busy === 'offer-negotiate'}>
                              <MessageSquare className="h-3.5 w-3.5" /> Request Price Negotiation
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleOfferDecision('reject')} loading={busy === 'offer-reject'}>
                              <XCircle className="h-3.5 w-3.5" /> Reject Offer
                            </Button>
                          </div>
                        </div>
                      ) : null}

                      {/* Multi-round Negotiation (Buyer & Owner) */}
                      {detail.status === 'NEGOTIATION' ? (
                        <div className="space-y-2.5 border-t border-line pt-3">
                          <p className="text-[11px] font-semibold text-ink">Submit Counter-Offer or Agree to Final Price</p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <input
                              type="number"
                              min="1"
                              className="input text-[11px]"
                              value={negPrice}
                              onChange={(e) => setNegPrice(e.target.value)}
                              placeholder="Revised price (INR)"
                            />
                            <input
                              type="text"
                              className="input text-[11px]"
                              value={negMsg}
                              onChange={(e) => setNegMsg(e.target.value)}
                              placeholder="Message for counterparty"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="secondary" onClick={() => handleNegotiate({ acceptCurrent: false })} loading={busy === 'neg-counter'}>
                              <IndianRupee className="h-3.5 w-3.5" /> Submit Revised Price
                            </Button>
                            <Button size="sm" onClick={() => handleNegotiate({ acceptCurrent: true })} loading={busy === 'neg-accept'}>
                              <CheckCircle2 className="h-3.5 w-3.5" /> Agree to {formatINR(detail.current_agreed_price)}
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </section>

                    {/* STEP 4: Purchase Terms Confirmation */}
                    <section className="card p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-line pb-2.5">
                        <div className="flex items-center gap-2">
                          <Scale className="h-4 w-4 text-accent" />
                          <h4 className="font-display text-sm font-bold text-ink">Purchase Terms Confirmation</h4>
                        </div>
                        {detail.active_terms ? (
                          <Badge tone={detail.active_terms.buyer_confirmed && detail.active_terms.owner_confirmed ? 'success' : 'warning'}>
                            v{detail.active_terms.version}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Pending</Badge>
                        )}
                      </div>

                      {detail.active_terms ? (
                        <div className="rounded-xl border border-line bg-surface2/60 p-3 text-[11px] space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <p><span className="text-muted">Final Price:</span> <span className="font-bold text-ink">{formatINR(detail.active_terms.final_price)}</span></p>
                            <p><span className="text-muted">Advance Amount:</span> <span className="font-bold text-ink">{formatINR(detail.active_terms.advance_amount)}</span></p>
                            <p><span className="text-muted">Remaining Balance:</span> <span className="font-bold text-accent">{formatINR(detail.active_terms.remaining_balance)}</span></p>
                            <p><span className="text-muted">Method:</span> <span className="font-semibold text-ink">{detail.active_terms.payment_method}</span></p>
                            <p><span className="text-muted">Registration Target:</span> {formatDate(detail.active_terms.expected_registration_date)}</p>
                            <p><span className="text-muted">Possession Target:</span> {formatDate(detail.active_terms.expected_possession_date)}</p>
                          </div>
                          <p><span className="text-muted">Schedule:</span> {detail.active_terms.payment_schedule}</p>
                          {detail.active_terms.additional_terms ? <p><span className="text-muted">Additional Terms:</span> {detail.active_terms.additional_terms}</p> : null}

                          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
                            <Badge tone={detail.active_terms.buyer_confirmed ? 'success' : 'warning'}>
                              Buyer: {detail.active_terms.buyer_confirmed ? 'Confirmed' : 'Pending'}
                            </Badge>
                            <Badge tone={detail.active_terms.owner_confirmed ? 'success' : 'warning'}>
                              Owner: {detail.active_terms.owner_confirmed ? 'Confirmed' : 'Pending'}
                            </Badge>
                            {['OFFER_ACCEPTED', 'TERMS_CONFIRMED'].includes(detail.status) &&
                            ((isOwner && !detail.active_terms.owner_confirmed) || (!isOwner && !detail.active_terms.buyer_confirmed)) ? (
                              <Button
                                size="sm"
                                onClick={() => handleConfirmTerms(detail.active_terms.id)}
                                loading={busy === 'confirm-terms'}
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" /> Confirm Final Terms
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted">
                          {['OFFER_ACCEPTED', 'TERMS_CONFIRMED'].includes(detail.status)
                            ? 'Both parties have agreed on the offer price. Propose and mutually confirm the formal payment & closing terms below.'
                            : 'Terms confirmation opens once the purchase offer price is accepted or agreed.'}
                        </p>
                      )}

                      {['OFFER_ACCEPTED', 'TERMS_CONFIRMED'].includes(detail.status) ? (
                        <form onSubmit={handleSubmitTerms} className="space-y-2.5 border-t border-line pt-3">
                          <p className="text-[11px] font-semibold text-ink">
                            {detail.active_terms ? 'Propose Revised Terms (Creates New Version)' : 'Confirm Final Terms'}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Final Property Price (INR)</label>
                              <input
                                type="number"
                                min="1"
                                className="input text-[11px]"
                                value={termsForm.finalPrice}
                                onChange={(e) => setTermsForm((f) => ({ ...f, finalPrice: e.target.value }))}
                                required
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Advance Amount (INR)</label>
                              <input
                                type="number"
                                min="0"
                                className="input text-[11px]"
                                value={termsForm.advanceAmount}
                                onChange={(e) => setTermsForm((f) => ({ ...f, advanceAmount: e.target.value }))}
                                required
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Remaining Balance (Auto)</label>
                              <input
                                type="text"
                                readOnly
                                className="input bg-surface2 text-[11px] font-semibold text-ink"
                                value={formatINR(remainingTermsBalance)}
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Payment Method</label>
                              <select
                                className="input text-[11px]"
                                value={termsForm.paymentMethod}
                                onChange={(e) => setTermsForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                              >
                                <option value="FULL_PAYMENT">Full Payment</option>
                                <option value="HOME_LOAN">Home Loan</option>
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Expected Registration Date</label>
                              <input
                                type="date"
                                className="input text-[11px]"
                                value={termsForm.expectedRegistrationDate}
                                onChange={(e) => setTermsForm((f) => ({ ...f, expectedRegistrationDate: e.target.value }))}
                                required
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-semibold text-muted">Expected Possession Date</label>
                              <input
                                type="date"
                                className="input text-[11px]"
                                value={termsForm.expectedPossessionDate}
                                onChange={(e) => setTermsForm((f) => ({ ...f, expectedPossessionDate: e.target.value }))}
                                required
                              />
                            </div>
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-semibold text-muted">Payment Schedule *</label>
                            <input
                              type="text"
                              className="input text-[11px]"
                              value={termsForm.paymentSchedule}
                              onChange={(e) => setTermsForm((f) => ({ ...f, paymentSchedule: e.target.value }))}
                              required
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[10px] font-semibold text-muted">Additional Terms & Conditions</label>
                            <textarea
                              rows={2}
                              className="input text-[11px]"
                              value={termsForm.additionalTerms}
                              onChange={(e) => setTermsForm((f) => ({ ...f, additionalTerms: e.target.value }))}
                              placeholder="Fixtures, parking slot transfer, encumbrance clearance..."
                            />
                          </div>
                          <Button type="submit" size="sm" loading={busy === 'submit-terms'}>
                            Save Terms & Confirm My Side
                          </Button>
                        </form>
                      ) : null}
                    </section>
                  </div>
                ) : null}

                {/* STEP 5–10 SECTIONS */}
                <PurchaseDocumentsAndPayments
                  purchase={detail}
                  isOwner={isOwner}
                  focusSection={section}
                  onReload={refreshAll}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
