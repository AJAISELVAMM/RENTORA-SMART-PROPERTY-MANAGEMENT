import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  BadgeIndianRupee,
  CalendarCheck,
  CalendarX2,
  Eye,
  MapPin,
  MessageSquare,
  Send,
  UserRound,
} from 'lucide-react'
import { cancelEnquiry, listEnquiries } from '../../services/enquiryService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import PurchaseOfferModal from '../../components/purchase/PurchaseOfferModal'
import RentalRequestModal from '../../components/rental/RentalRequestModal'
import { formatDate, formatDateTime, priceShort } from '../../utils/format'
import { notify } from '../../components/common/Toast'

export default function UserEnquiries() {
  usePageTitle('My enquiries')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('all')
  const [selectedId, setSelectedId] = useState(() => params.get('enquiry'))
  const [cancelId, setCancelId] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const [offerEnquiry, setOfferEnquiry] = useState(null)
  const [rentalVisit, setRentalVisit] = useState(null)
  const { data: enquiries = [], loading, reload } = useApi(() => listEnquiries({ userId: user.id }), [user.id])
  const selected = enquiries.find((item) => item.id === selectedId) || null

  useEffect(() => {
    const paramId = params.get('enquiry')
    if (paramId) setSelectedId(paramId)
  }, [params])

  const filtered = useMemo(() => {
    if (tab === 'active') return enquiries.filter((item) => !['Closed', 'Rejected', 'Approved'].includes(item.status))
    if (tab === 'visits') return enquiries.filter((item) => item.visitDate)
    if (tab === 'closed') return enquiries.filter((item) => ['Closed', 'Rejected', 'Approved'].includes(item.status))
    return enquiries
  }, [enquiries, tab])

  const cancel = async () => {
    setCancelling(true)
    const response = await cancelEnquiry(cancelId)
    setCancelling(false)
    if (response.success) {
      notify.success('Enquiry cancelled', response.message)
      setCancelId(null)
      setSelectedId(null)
      reload()
    } else notify.error('Could not cancel enquiry', response.message)
  }

  const cancellable = selected && !['Closed', 'Rejected', 'Approved'].includes(selected.status)

  return (
    <div>
      <PageHeader
        title="My enquiries"
        subtitle="Track your property conversations, owner updates and scheduled visits."
        breadcrumbs={[{ label: 'Tenant / Buyer', href: '/user/dashboard' }, { label: 'Enquiries' }]}
        actions={
          <>
            <Link to="/user/visits" className="btn-secondary btn-sm"><CalendarCheck className="h-3.5 w-3.5" /> My Visits</Link>
            <Link to="/user/discover" className="btn-primary btn-sm"><Send className="h-3.5 w-3.5" /> New enquiry</Link>
          </>
        }
      />

      <div className="card">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'all', label: 'All enquiries', count: enquiries.length },
              { value: 'active', label: 'Active', count: enquiries.filter((item) => !['Closed', 'Rejected', 'Approved'].includes(item.status)).length },
              { value: 'visits', label: 'Visits', count: enquiries.filter((item) => item.visitDate).length },
              { value: 'closed', label: 'Closed', count: enquiries.filter((item) => ['Closed', 'Rejected', 'Approved'].includes(item.status)).length },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        {loading ? (
          <LoadingState variant="cards" rows={3} />
        ) : filtered.length ? (
          <div className="divide-y divide-line">
            {filtered.map((enquiry) => (
              <div key={enquiry.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <img src={enquiry.property?.coverImage || '/images/apartment-2.jpg'} alt="" className="h-20 w-full rounded-xl object-cover sm:h-16 sm:w-24" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link to={enquiry.property ? `/user/properties/${enquiry.property.id}` : '/user/discover'} className="line-clamp-1 text-[12px] font-semibold text-ink hover:text-accent">{enquiry.property?.title || 'Property enquiry'}</Link>
                    <StatusBadge status={enquiry.status} />
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[9.5px] text-muted"><MapPin className="h-3 w-3" /> {enquiry.property?.location?.city} · {enquiry.property ? priceShort(enquiry.property) : ''}</p>
                  <p className="mt-1 line-clamp-1 text-[10px] text-muted">{enquiry.message}</p>
                  {enquiry.visitDate ? <p className="mt-1 flex items-center gap-1 text-[9px] font-medium text-accent"><CalendarCheck className="h-3 w-3" /> Visit {formatDate(enquiry.visitDate)}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="hidden text-[9px] text-muted sm:block">Sent {formatDate(enquiry.createdAt)}</span>
                  <Button variant="secondary" size="sm" onClick={() => setSelectedId(enquiry.id)}><Eye className="h-3.5 w-3.5" /> Details</Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={MessageSquare} title="No enquiries in this view" description="Explore approved properties and send your first enquiry. Your conversations will appear here." action={<Button onClick={() => (window.location.href = '/user/discover')}>Discover properties</Button>} />
        )}
      </div>

      <Drawer open={Boolean(selected)} onClose={() => setSelectedId(null)} title="Enquiry details" description={selected ? `Sent ${formatDate(selected.createdAt)}` : ''} size="lg">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3"><div><h3 className="font-display text-base font-bold text-ink">{selected.property?.title}</h3><p className="mt-1 flex items-center gap-1 text-[10px] text-muted"><MapPin className="h-3 w-3" /> {selected.property?.location?.city}</p></div><StatusBadge status={selected.status} /></div>
            <div className="mt-3 flex flex-wrap gap-1.5"><Badge tone="info">{selected.type}</Badge><Badge tone="neutral">Ref {selected.id}</Badge></div>

            <div className="mt-4 rounded-xl bg-surface2 p-3">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Your message</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink">{selected.message}</p>
            </div>

            {selected.type === 'Rental enquiry' && selected.totalMembers ? (
              <section className="mt-3 rounded-xl border border-accent/15 bg-accent-soft/40 p-3">
                <h4 className="text-[10px] font-semibold uppercase tracking-wider text-accent">Your rental details</h4>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                  {[['Adults', selected.adultCount], ['Children', selected.childCount], ['Total members', selected.totalMembers], ['Occupancy type', selected.occupancyType], ['Expected move-in', selected.expectedMoveInDate ? formatDate(selected.expectedMoveInDate) : 'Not specified']].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-surface px-2.5 py-2"><p className="text-muted">{label}</p><p className="mt-0.5 font-semibold text-ink">{value}</p></div>
                  ))}
                </div>
                {selected.additionalRequirements ? <p className="mt-2 rounded-lg bg-surface px-2.5 py-2 text-[10px] text-ink"><span className="text-muted">Additional requirements: </span>{selected.additionalRequirements}</p> : null}
              </section>
            ) : null}

            {selected.visitDate ? (
              <div className="mt-3 rounded-xl border border-accent/15 bg-accent-soft/60 p-3">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="h-4 w-4 text-accent" />
                  <div>
                    <p className="text-[10.5px] font-semibold text-ink">
                      {selected.status === 'Visit Accepted' ? 'Visit status: ACCEPTED' : 'Visit scheduled'}
                    </p>
                    <p className="mt-0.5 text-[9.5px] text-muted">{formatDateTime(selected.visitDate)}</p>
                  </div>
                </div>
                {selected.status === 'Visit Accepted' && selected.owner ? (
                  <p className="mt-2 border-t border-accent/15 pt-2 text-[10px] text-ink">
                    Owner contact: <span className="font-semibold">{selected.owner.name}</span>
                    {selected.owner.phone ? ` · ${selected.owner.phone}` : ''}
                    {selected.owner.email ? ` · ${selected.owner.email}` : ''}
                  </p>
                ) : null}
              </div>
            ) : selected.preferredDate ? (
              <div className="mt-3 rounded-xl border border-line p-3"><p className="text-[10px] font-semibold text-ink">Preferred visit date shared</p><p className="mt-0.5 text-[9.5px] text-muted">{formatDate(selected.preferredDate)}</p></div>
            ) : null}

            <div className="mt-4">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Owner updates</p>
              {selected.notes?.length ? (
                <div className="mt-2 space-y-2">
                  {selected.notes.map((note) => (
                    <div key={note.id} className="rounded-lg border border-line p-2.5"><p className="text-[10px] leading-relaxed text-ink">{note.text}</p><p className="mt-1 text-[8.5px] text-muted">{note.author} · {formatDateTime(note.at)}</p></div>
                  ))}
                </div>
              ) : <p className="mt-2 rounded-lg bg-surface2 px-3 py-3 text-center text-[10px] text-muted">No owner updates yet. The owner can respond from their enquiries workspace.</p>}
            </div>

            <div className="mt-4">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status history</p>
              <div className="mt-2 space-y-2">
                {selected.history?.map((event, index) => (
                  <div key={index} className="flex items-center gap-2 text-[9.5px] text-muted"><span className="h-1.5 w-1.5 rounded-full bg-accent" /> {event.status}<span className="text-[8.5px] text-muted/70">· {formatDateTime(event.at)}</span></div>
                ))}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              {selected.purchaseId ? (
                <Button size="sm" onClick={() => navigate(`/user/purchases?purchase=${selected.purchaseId}`)}>
                  <BadgeIndianRupee className="h-3.5 w-3.5" /> View Purchase Request
                </Button>
              ) : selected.status === 'Visit Accepted' && (selected.property?.purpose === 'Sale' || selected.type === 'Buyer enquiry') ? (
                <Button size="sm" onClick={() => setOfferEnquiry(selected)}>
                  <BadgeIndianRupee className="h-3.5 w-3.5" /> Proceed to Purchase
                </Button>
              ) : selected.status === 'Visit Accepted' && (selected.property?.purpose === 'Rent' || selected.type === 'Rental enquiry') ? (
                <Button size="sm" onClick={() => setRentalVisit({ id: selected.id, property_id: selected.property?.id, property: selected.property, owner: selected.owner })}>
                  <CalendarCheck className="h-3.5 w-3.5" /> Proceed with Rental
                </Button>
              ) : null}
              {selected.property ? <Button variant="secondary" size="sm" onClick={() => (window.location.href = `/user/properties/${selected.property.id}`)}><Eye className="h-3.5 w-3.5" /> View property</Button> : null}
              {cancellable ? <Button variant="danger" size="sm" onClick={() => setCancelId(selected.id)}><CalendarX2 className="h-3.5 w-3.5" /> Cancel enquiry</Button> : null}
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Cancelling an enquiry updates its status to closed and notifies the property owner.</p>
          </div>
        ) : null}
      </Drawer>

      <PurchaseOfferModal
        open={Boolean(offerEnquiry)}
        onClose={() => setOfferEnquiry(null)}
        enquiry={offerEnquiry}
        onSuccess={(created) => {
          reload()
          if (created?.id) navigate(`/user/purchases?purchase=${created.id}`)
        }}
      />

      <RentalRequestModal
        open={Boolean(rentalVisit)}
        onClose={() => setRentalVisit(null)}
        visit={rentalVisit}
        onSuccess={() => {
          reload()
          navigate('/user/rentals?tab=rentals')
        }}
      />

      <ConfirmDialog
        open={Boolean(cancelId)}
        onClose={() => setCancelId(null)}
        onConfirm={cancel}
        loading={cancelling}
        title="Cancel this enquiry?"
        description="The owner will see the enquiry as closed. You can send a new enquiry later if the property is still available."
        confirmLabel="Cancel enquiry"
      />
    </div>
  )
}
