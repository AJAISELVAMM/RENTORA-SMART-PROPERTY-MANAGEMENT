import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  BadgeIndianRupee,
  CalendarCheck,
  CalendarClock,
  CalendarX2,
  Clock3,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserRound,
} from 'lucide-react'
import {
  acceptReschedule,
  acceptVisit,
  buyerRescheduleVisit,
  getBuyerVisits,
  getOwnerVisits,
  rejectReschedule,
  rejectVisit,
  rescheduleVisit,
} from '../../services/visitService'
import { addEnquiryNote } from '../../services/enquiryService'
import { formatPurchaseStatus, listPurchases } from '../../services/purchaseService'
import { listRentalRequests } from '../../services/rentalService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Drawer from '../../components/common/Drawer'
import Modal from '../../components/common/Modal'
import Textarea from '../../components/common/Textarea'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import PurchaseOfferModal from '../../components/purchase/PurchaseOfferModal'
import RentalRequestModal from '../../components/rental/RentalRequestModal'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { notify } from '../../components/common/Toast'

function visitPriceShort(prop) {
  if (!prop) return ''
  if (String(prop.purpose || '').toUpperCase() === 'RENT') {
    return `${INR(prop.monthly_rent || 0)}/mo`
  }
  return INR(prop.selling_price || 0)
}

function buyerStatusDisplay(visitStatus) {
  switch (visitStatus) {
    case 'PENDING':
      return 'Visit Pending'
    case 'ACCEPTED':
      return 'Accepted'
    case 'REJECTED':
      return 'Visit Rejected'
    case 'RESCHEDULE_REQUESTED':
      return 'Proposed Schedule'
    case 'RESCHEDULE_REJECTED':
      return 'Reschedule Rejected'
    default:
      return visitStatus || 'Visit Pending'
  }
}

export default function VisitsPage({ roleMode = 'buyer' }) {
  const isOwner = roleMode === 'owner'
  const { user } = useAuth()
  const isTenantUser = !isOwner && user?.role === 'tenant'
  usePageTitle(isOwner ? 'Visit Requests' : 'My Visits')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [tab, setTab] = useState('all')
  const [busyId, setBusyId] = useState('')
  const [offerEnquiry, setOfferEnquiry] = useState(null)
  const [rentalVisitTarget, setRentalVisitTarget] = useState(null)

  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [propDate, setPropDate] = useState('')
  const [propTime, setPropTime] = useState('11:00')
  const [ownerMsg, setOwnerMsg] = useState('')

  const [buyerReschedTarget, setBuyerReschedTarget] = useState(null)
  const [buyerNewDate, setBuyerNewDate] = useState('')
  const [buyerNewTime, setBuyerNewTime] = useState('11:00')
  const [buyerNewMsg, setBuyerNewMsg] = useState('')

  const [discussVisitId, setDiscussVisitId] = useState(null)
  const [note, setNote] = useState('')
  const [noteBusy, setNoteBusy] = useState(false)

  const { data: visits = [], loading, reload } = useApi(
    () => (isOwner ? getOwnerVisits() : getBuyerVisits()),
    [user.id, isOwner],
  )
  const { data: purchases = [], reload: reloadPurchases } = useApi(() => listPurchases(), [user.id])
  const { data: rentalRequests = [], reload: reloadRentalRequests } = useApi(
    () => listRentalRequests(),
    [user.id],
  )

  const purchaseByEnquiry = useMemo(() => {
    const map = {}
    for (const p of purchases) {
      if (p.enquiry_id) map[p.enquiry_id] = p
    }
    return map
  }, [purchases])

  const rentalReqByVisit = useMemo(() => {
    const map = {}
    for (const r of rentalRequests) {
      if (r.visit_request_id && !map[r.visit_request_id]) map[r.visit_request_id] = r
    }
    return map
  }, [rentalRequests])

  useEffect(() => {
    const visitParam = params.get('visit')
    if (visitParam && isOwner) {
      setDiscussVisitId(visitParam)
    }
  }, [params, isOwner])

  const counts = useMemo(
    () => ({
      all: visits.length,
      pending: visits.filter((v) => v.visit_status === 'PENDING').length,
      reschedule: visits.filter((v) => ['RESCHEDULE_REQUESTED', 'RESCHEDULE_REJECTED'].includes(v.visit_status)).length,
      accepted: visits.filter((v) => v.visit_status === 'ACCEPTED').length,
      rejected: visits.filter((v) => v.visit_status === 'REJECTED').length,
    }),
    [visits],
  )

  const filtered = useMemo(() => {
    if (tab === 'pending') return visits.filter((v) => v.visit_status === 'PENDING')
    if (tab === 'reschedule') return visits.filter((v) => ['RESCHEDULE_REQUESTED', 'RESCHEDULE_REJECTED'].includes(v.visit_status))
    if (tab === 'accepted') return visits.filter((v) => v.visit_status === 'ACCEPTED')
    if (tab === 'rejected') return visits.filter((v) => v.visit_status === 'REJECTED')
    return visits
  }, [visits, tab])

  const discussTarget = visits.find((v) => v.id === discussVisitId) || null

  const handleAccept = async (visit) => {
    setBusyId(`${visit.id}-accept`)
    const res = await acceptVisit(visit.id)
    setBusyId('')
    if (res.success) {
      notify.success('Visit accepted', 'The confirmed visit date and time have been shared with the buyer.')
      reload()
    } else {
      notify.error('Could not accept visit', res.message)
    }
  }

  const handleRejectSubmit = async (e) => {
    e.preventDefault()
    if (!rejectTarget) return
    setBusyId(`${rejectTarget.id}-reject`)
    const res = await rejectVisit(rejectTarget.id, { rejectionReason: rejectReason })
    setBusyId('')
    if (res.success) {
      setRejectTarget(null)
      setRejectReason('')
      notify.success('Visit declined', 'The buyer has been notified.')
      reload()
    } else {
      notify.error('Could not reject visit', res.message)
    }
  }

  const openRescheduleModal = (visit) => {
    const baseDate = visit.proposed_visit_date || visit.confirmed_visit_date || visit.requested_visit_date || new Date().toISOString().slice(0, 10)
    setPropDate(baseDate)
    setPropTime('11:00')
    setOwnerMsg(visit.owner_message || '')
    setRescheduleTarget(visit)
  }

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault()
    if (!rescheduleTarget || !propDate || !propTime) return
    setBusyId(`${rescheduleTarget.id}-reschedule`)
    const res = await rescheduleVisit(rescheduleTarget.id, {
      proposedVisitDate: propDate,
      proposedVisitTime: propTime,
      ownerMessage: ownerMsg,
    })
    setBusyId('')
    if (res.success) {
      setRescheduleTarget(null)
      notify.success('Proposed schedule sent', 'Visit status updated to Reschedule Requested until the buyer confirms.')
      reload()
    } else {
      notify.error('Could not reschedule visit', res.message)
    }
  }

  const handleBuyerReschedDecision = async (visit, accept) => {
    setBusyId(`${visit.id}-buyer-${accept ? 'accept' : 'reject'}`)
    const res = accept ? await acceptReschedule(visit.id) : await rejectReschedule(visit.id)
    setBusyId('')
    if (res.success) {
      notify.success(accept ? 'Visit confirmed' : 'Proposed schedule declined', res.message)
      reload()
    } else {
      notify.error('Action failed', res.message)
    }
  }

  const openBuyerRescheduleModal = (visit) => {
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 2)
    setBuyerNewDate(tomorrow.toISOString().slice(0, 10))
    setBuyerNewTime('11:00')
    setBuyerNewMsg('')
    setBuyerReschedTarget(visit)
  }

  const handleBuyerRescheduleSubmit = async (e) => {
    e.preventDefault()
    if (!buyerReschedTarget || !buyerNewDate || !buyerNewTime) return
    setBusyId(`${buyerReschedTarget.id}-buyer-resched`)
    const res = await buyerRescheduleVisit(buyerReschedTarget.id, {
      preferredVisitDate: buyerNewDate,
      preferredVisitTime: buyerNewTime,
      message: buyerNewMsg,
    })
    setBusyId('')
    if (res.success) {
      setBuyerReschedTarget(null)
      notify.success('New schedule requested', 'Visit status returned to PENDING for owner review.')
      reload()
    } else {
      notify.error('Could not request reschedule', res.message)
    }
  }

  const handleSendDiscussionNote = async () => {
    if (!discussTarget || !note.trim()) return
    setNoteBusy(true)
    const res = await addEnquiryNote(discussTarget.id, note.trim(), user.name)
    setNoteBusy(false)
    if (res.success) {
      setNote('')
      notify.success('Note sent', 'Your purchase discussion note was saved for the buyer.')
      reload()
    } else {
      notify.error('Could not save note', res.message)
    }
  }

  const mapToPurchaseModalEnquiry = (visit) => ({
    id: visit.id,
    property: visit.property_summary
      ? {
          id: visit.property_summary.id,
          title: visit.property_summary.title,
          sellingPrice: Number(visit.property_summary.selling_price || 0),
        }
      : null,
  })

  return (
    <div>
      <PageHeader
        title={isOwner ? 'Visit Requests' : 'My Visits'}
        subtitle={
          isOwner
            ? 'Review requested visit dates and times, accept or reject visits, propose new schedules, and start purchase or rental discussions.'
            : isTenantUser
              ? 'Track visit statuses, view owner contact details after acceptance, and proceed with rental.'
              : 'Track visit statuses, confirm rescheduled appointments, view owner contact details, and proceed to purchase.'
        }
        breadcrumbs={[
          { label: isOwner ? 'Owner' : isTenantUser ? 'Tenant' : 'Buyer', href: isOwner ? '/owner/dashboard' : '/user/dashboard' },
          { label: isOwner ? 'Visit Requests' : 'My Visits' },
        ]}
        actions={
          !isOwner ? (
            <Link to="/user/discover" className="btn-primary btn-sm">
              Discover properties
            </Link>
          ) : null
        }
      />

      <div className="card">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'all', label: 'All visits', count: counts.all },
              { value: 'pending', label: 'Pending', count: counts.pending },
              { value: 'reschedule', label: 'Reschedule', count: counts.reschedule },
              { value: 'accepted', label: 'Accepted', count: counts.accepted },
              { value: 'rejected', label: 'Rejected', count: counts.rejected },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {loading ? (
          <LoadingState variant="cards" rows={3} />
        ) : filtered.length ? (
          <div className="divide-y divide-line">
            {filtered.map((visit) => {
              const prop = visit.property_summary
              const linkedPurchase = purchaseByEnquiry[visit.id] || (visit.purchase_id ? { id: visit.purchase_id } : null)
              const linkedRentalReq = rentalReqByVisit[visit.id] || (visit.rental_request_id ? { id: visit.rental_request_id, status: visit.rental_request_status } : null)
              const purposeUpper = String(prop?.purpose || '').toUpperCase()
              const isSale = purposeUpper === 'SALE' || (purposeUpper === 'BOTH' && !isTenantUser)
              const isRentAvailable = (purposeUpper === 'RENT' || (purposeUpper === 'BOTH' && isTenantUser)) && String(prop?.status || 'AVAILABLE').toUpperCase() === 'AVAILABLE'
              const vStatus = visit.visit_status || 'PENDING'
              const isAccepted = vStatus === 'ACCEPTED'
              const isPending = vStatus === 'PENDING'
              const isReschedRequested = vStatus === 'RESCHEDULE_REQUESTED'
              const isReschedRejected = vStatus === 'RESCHEDULE_REJECTED'
              const isRejected = vStatus === 'REJECTED'

              return (
                <div key={visit.id} className="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                    <img
                      src={prop?.cover_image || '/images/apartment-2.jpg'}
                      alt={prop?.title || 'Property'}
                      className="h-24 w-full shrink-0 rounded-xl object-cover sm:h-20 sm:w-28"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={isOwner ? `/owner/properties/${visit.property_id}` : `/user/properties/${visit.property_id}`}
                          className="truncate text-[13px] font-semibold text-ink hover:text-accent"
                        >
                          {prop?.title || 'Property visit'}
                        </Link>
                        {isOwner ? (
                          <StatusBadge status={vStatus} />
                        ) : (
                          <StatusBadge status={buyerStatusDisplay(vStatus)} />
                        )}
                        {linkedPurchase ? (
                          <Badge tone="info">
                            {linkedPurchase.status ? formatPurchaseStatus(linkedPurchase.status) : 'Purchase Requested'}
                          </Badge>
                        ) : null}
                      </div>

                      <p className="flex flex-wrap items-center gap-2 text-[10.5px] text-muted">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" /> {prop?.address || `${prop?.city || 'India'}`}
                        </span>
                        <span>· {visitPriceShort(prop)}</span>
                        <span>· Requested on {formatDate(visit.created_at)}</span>
                      </p>

                      <div className="grid gap-2 sm:grid-cols-3 text-[10.5px]">
                        <div className="rounded-lg bg-surface2 px-3 py-2">
                          <p className="text-[9.5px] font-semibold uppercase text-muted">Requested Schedule</p>
                          <p className="mt-0.5 font-semibold text-ink">
                            {visit.requested_visit_date ? formatDate(visit.requested_visit_date) : '—'}
                            {visit.requested_visit_time ? ` · ${visit.requested_visit_time}` : ''}
                          </p>
                        </div>

                        {isAccepted && (visit.confirmed_visit_date || visit.visit_date) ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-emerald-900">
                            <p className="text-[9.5px] font-semibold uppercase">Confirmed Date & Time</p>
                            <p className="mt-0.5 font-semibold">
                              {formatDate(visit.confirmed_visit_date || visit.visit_date)} · {visit.confirmed_visit_time || '10:00 AM'}
                            </p>
                          </div>
                        ) : null}

                        {(isReschedRequested || isReschedRejected) && visit.proposed_visit_date ? (
                          <div className="rounded-lg border border-accent/25 bg-accent-soft/40 px-3 py-2">
                            <p className="text-[9.5px] font-semibold uppercase text-accent">Owner Proposed Schedule</p>
                            <p className="mt-0.5 font-semibold text-ink">
                              {formatDate(visit.proposed_visit_date)} · {visit.proposed_visit_time}
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {isOwner && visit.buyer_summary ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-surface2 px-3 py-2 text-[10.5px] text-ink">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <UserRound className="h-3 w-3 text-accent" /> {visit.buyer_summary.name}
                          </span>
                          {visit.buyer_summary.phone ? (
                            <a href={`tel:${visit.buyer_summary.phone}`} className="inline-flex items-center gap-1 text-muted hover:text-accent">
                              <Phone className="h-3 w-3" /> {visit.buyer_summary.phone}
                            </a>
                          ) : null}
                          {visit.buyer_summary.email ? (
                            <a href={`mailto:${visit.buyer_summary.email}`} className="inline-flex items-center gap-1 text-muted hover:text-accent">
                              <Mail className="h-3 w-3" /> {visit.buyer_summary.email}
                            </a>
                          ) : null}
                        </div>
                      ) : isAccepted && visit.owner_summary ? (
                        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-[10.5px] text-emerald-900">
                          <span className="font-semibold">Owner Contact: {visit.owner_summary.name}</span>
                          {visit.owner_summary.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" /> {visit.owner_summary.phone}
                            </span>
                          ) : null}
                          {visit.owner_summary.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3 w-3" /> {visit.owner_summary.email}
                            </span>
                          ) : null}
                        </div>
                      ) : null}

                      {visit.message ? (
                        <p className="text-[10.5px] text-muted">
                          <span className="font-semibold text-ink">Buyer note:</span> {visit.message}
                        </p>
                      ) : null}
                      {visit.owner_message ? (
                        <p className="text-[10.5px] text-ink">
                          <span className="font-semibold text-accent">Owner message:</span> {visit.owner_message}
                        </p>
                      ) : null}
                      {isRejected && visit.rejection_reason ? (
                        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[10.5px] text-rose-800">
                          <span className="font-semibold">Rejection reason:</span> {visit.rejection_reason}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {isOwner ? (
                      <>
                        {(isPending || isReschedRejected) ? (
                          <Button
                            size="sm"
                            onClick={() => handleAccept(visit)}
                            loading={busyId === `${visit.id}-accept`}
                          >
                            <CalendarCheck className="h-3.5 w-3.5" /> Accept
                          </Button>
                        ) : null}
                        {!isRejected ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openRescheduleModal(visit)}
                          >
                            <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                          </Button>
                        ) : null}
                        {!isRejected ? (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              setRejectTarget(visit)
                              setRejectReason('')
                            }}
                          >
                            <CalendarX2 className="h-3.5 w-3.5" /> Reject
                          </Button>
                        ) : null}
                        {isAccepted && isSale ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              if (linkedPurchase) {
                                navigate(`/owner/purchases?purchase=${linkedPurchase.id}`)
                              } else {
                                setDiscussVisitId(visit.id)
                              }
                            }}
                          >
                            <MessageSquare className="h-3.5 w-3.5" /> Discuss Purchase
                          </Button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {isPending ? <Badge tone="warning">Visit Pending</Badge> : null}
                        {isRejected ? <Badge tone="danger">Visit Rejected</Badge> : null}

                        {isReschedRequested ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => handleBuyerReschedDecision(visit, true)}
                              loading={busyId === `${visit.id}-buyer-accept`}
                            >
                              <CalendarCheck className="h-3.5 w-3.5" /> Accept New Schedule
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleBuyerReschedDecision(visit, false)}
                              loading={busyId === `${visit.id}-buyer-reject`}
                            >
                              <CalendarX2 className="h-3.5 w-3.5" /> Reject New Schedule
                            </Button>
                          </>
                        ) : null}

                        {isReschedRejected ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openBuyerRescheduleModal(visit)}
                          >
                            <CalendarClock className="h-3.5 w-3.5" /> Reschedule
                          </Button>
                        ) : null}

                        {linkedPurchase ? (
                          <Button
                            size="sm"
                            onClick={() => navigate(`/user/purchases?purchase=${linkedPurchase.id}`)}
                          >
                            View Purchase Request <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        ) : isAccepted && isSale ? (
                          <Button size="sm" onClick={() => setOfferEnquiry(mapToPurchaseModalEnquiry(visit))}>
                            <BadgeIndianRupee className="h-3.5 w-3.5" /> Proceed to Purchase
                          </Button>
                        ) : linkedRentalReq ? (
                          <Button
                            size="sm"
                            onClick={() => navigate('/user/rentals?tab=rentals')}
                          >
                            View Rental Request <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        ) : isAccepted && isRentAvailable ? (
                          <Button size="sm" onClick={() => setRentalVisitTarget(visit)}>
                            <CalendarCheck className="h-3.5 w-3.5" /> Proceed with Rental
                          </Button>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <EmptyState
            icon={CalendarCheck}
            title="No property visits yet"
            description={
              isOwner
                ? 'When buyers or tenants request a property visit, they will appear here for Accept, Reject, or Reschedule.'
                : 'Schedule a visit on any approved property from Discover Properties to get started.'
            }
            action={
              !isOwner ? (
                <Button onClick={() => navigate('/user/discover')}>Discover properties</Button>
              ) : null
            }
          />
        )}
      </div>

      <PurchaseOfferModal
        open={Boolean(offerEnquiry)}
        onClose={() => setOfferEnquiry(null)}
        enquiry={offerEnquiry}
        onSuccess={(created) => {
          reload()
          reloadPurchases()
          if (created?.id) navigate(`/user/purchases?purchase=${created.id}`)
        }}
      />

      <RentalRequestModal
        open={Boolean(rentalVisitTarget)}
        onClose={() => setRentalVisitTarget(null)}
        visit={rentalVisitTarget}
        onSuccess={() => {
          reload()
          reloadRentalRequests()
          navigate('/user/rentals?tab=rentals')
        }}
      />

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject visit request"
        description={rejectTarget?.property_summary?.title || ''}
        size="sm"
      >
        <form onSubmit={handleRejectSubmit} className="space-y-4">
          <Textarea
            label="Rejection reason (optional)"
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Share a brief reason (e.g., property under maintenance this week)..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={Boolean(rejectTarget && busyId === `${rejectTarget.id}-reject`)}>
              Reject visit
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Propose new visit schedule"
        description="The buyer must accept the new date and time before the visit becomes ACCEPTED."
        size="sm"
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <CalendarClock className="h-3.5 w-3.5 text-accent" /> Proposed Visit Date *
            </label>
            <input
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              className="input"
              value={propDate}
              onChange={(e) => setPropDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Clock3 className="h-3.5 w-3.5 text-accent" /> Proposed Visit Time *
            </label>
            <input
              type="time"
              required
              className="input"
              value={propTime}
              onChange={(e) => setPropTime(e.target.value)}
            />
          </div>
          <Textarea
            label="Message for buyer (optional)"
            rows={3}
            value={ownerMsg}
            onChange={(e) => setOwnerMsg(e.target.value)}
            placeholder="Let the buyer know why this time works better..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
            <Button type="submit" loading={Boolean(rescheduleTarget && busyId === `${rescheduleTarget.id}-reschedule`)}>
              Send Proposed Schedule
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(buyerReschedTarget)}
        onClose={() => setBuyerReschedTarget(null)}
        title="Request another visit schedule"
        description="Propose a new date and time for owner confirmation."
        size="sm"
      >
        <form onSubmit={handleBuyerRescheduleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-ink">Preferred Visit Date *</label>
            <input
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              className="input"
              value={buyerNewDate}
              onChange={(e) => setBuyerNewDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[11px] font-semibold text-ink">Preferred Visit Time *</label>
            <input
              type="time"
              required
              className="input"
              value={buyerNewTime}
              onChange={(e) => setBuyerNewTime(e.target.value)}
            />
          </div>
          <Textarea
            label="Additional message (optional)"
            rows={2}
            value={buyerNewMsg}
            onChange={(e) => setBuyerNewMsg(e.target.value)}
            placeholder="Preferred timing notes..."
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setBuyerReschedTarget(null)}>Cancel</Button>
            <Button type="submit" loading={Boolean(buyerReschedTarget && busyId === `${buyerReschedTarget.id}-buyer-resched`)}>
              Submit New Schedule
            </Button>
          </div>
        </form>
      </Modal>

      <Drawer
        open={Boolean(discussTarget)}
        onClose={() => setDiscussVisitId(null)}
        title="Discuss purchase with buyer"
        description={discussTarget?.property_summary?.title || ''}
        size="md"
      >
        {discussTarget ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-surface2 p-3 text-[11px]">
              <p className="font-semibold text-ink">Buyer: {discussTarget.buyer_summary?.name}</p>
              <p className="mt-1 text-muted">
                {discussTarget.buyer_summary?.email} {discussTarget.buyer_summary?.phone ? `· ${discussTarget.buyer_summary.phone}` : ''}
              </p>
              <p className="mt-1 font-medium text-accent">
                Confirmed visit: {discussTarget.confirmed_visit_date ? formatDate(discussTarget.confirmed_visit_date) : formatDateTime(discussTarget.visit_date)}
                {discussTarget.confirmed_visit_time ? ` · ${discussTarget.confirmed_visit_time}` : ''}
              </p>
            </div>

            <div className="rounded-xl border border-accent/20 bg-accent-soft/40 p-3 text-[11px] text-ink">
              The buyer can now submit a formal Purchase Offer from their My Visits dashboard using the Proceed to Purchase button. Share pricing terms or next steps below.
            </div>

            <div>
              <Textarea
                label="Message / next steps for buyer"
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Share expected offer range, available documents, or inspection feedback..."
              />
              <Button
                className="mt-2 w-full"
                onClick={handleSendDiscussionNote}
                loading={noteBusy}
                disabled={!note.trim()}
              >
                <Send className="h-3.5 w-3.5" /> Send note to buyer
              </Button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
