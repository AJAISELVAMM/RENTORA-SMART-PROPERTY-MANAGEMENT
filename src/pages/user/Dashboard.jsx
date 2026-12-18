import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  CalendarDays,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Compass,
  CreditCard,
  FileText,
  Heart,
  Home,
  MapPin,
  MessageSquare,
  Sparkles,
  Wallet,
  Wrench,
} from 'lucide-react'
import { getBuyerDashboard, getTenantDashboard } from '../../services/analyticsService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import PropertyCard from '../../components/property/PropertyCard'
import { formatDate, INR, priceLabel } from '../../utils/format'

function RecentSearchChips({ isBuyer }) {
  const searches = isBuyer
    ? ['Villa in Coimbatore', '2 BHK Chennai under ₹80L', 'Ooty weekend home']
    : ['Rentals in Velachery', '2 BHK near metro']
  return (
    <div className="flex flex-wrap gap-1.5">
      {searches.map((search) => (
        <Link key={search} to={`/user/discover?q=${encodeURIComponent(search.split(' ')[0])}`} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[9.5px] text-muted transition hover:border-accent/30 hover:text-ink">
          <Compass className="h-2.5 w-2.5" /> {search}
        </Link>
      ))}
    </div>
  )
}

export default function UserDashboard() {
  usePageTitle('My dashboard')
  const { user } = useAuth()
  const navigate = useNavigate()
  const hasTenancy = Boolean(user?.activePropertyId)
  const isBuyer = user?.role === 'buyer' && !hasTenancy
  const { data, loading, error, reload } = useApi(
    () => (isBuyer ? getBuyerDashboard(user.id) : getTenantDashboard(user.id)),
    [user.id, isBuyer],
  )

  if (loading) return <LoadingState message="Loading your dashboard…" />
  if (error || !data) return <ErrorState message={error} onRetry={reload} />

  if (isBuyer) {
    return <BuyerView data={data} user={user} navigate={navigate} />
  }

  const { property, agreement, payments, pendingPayment, maintenance, openMaintenance, notifications, recentRentals = [], stats } = data
  const cover = property?.images?.find((image) => image.isCover)?.url || property?.images?.[0]?.url || '/images/apartment-2.jpg'

  return (
    <div>
      <PageHeader
        title={`Hello, ${user.name.split(' ')[0]}.`}
        subtitle="Your rental, payments and maintenance in one place."
        breadcrumbs={[{ label: 'Tenant', href: '/user/dashboard' }, { label: 'Dashboard' }]}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/user/visits')}><CalendarCheck className="h-4 w-4" /> My Visits</Button>
            <Button variant="secondary" onClick={() => navigate('/user/discover')}><Compass className="h-4 w-4" /> Discover</Button>
            <Button onClick={() => navigate('/user/rentals?tab=pay-rent')}><CreditCard className="h-4 w-4" /> Pay Rent</Button>
          </>
        }
      />

      {pendingPayment ? (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-warning/20 bg-warning-soft px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-[11.5px] font-semibold text-ink">{pendingPayment.status === 'Rejected' ? 'Your payment needs attention' : 'Rent submission pending'}</p>
              <p className="mt-0.5 text-[10px] text-warning/90">
                {pendingPayment.status === 'Rejected'
                  ? pendingPayment.rejectionReason || 'Review the owner’s feedback and resubmit.'
                  : `${INR(pendingPayment.amount)} for ${pendingPayment.period} is waiting for owner verification.`}
              </p>
            </div>
          </div>
          <Link to="/user/payments" className="shrink-0 text-[10.5px] font-semibold text-warning hover:underline">Open payments →</Link>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <div className="card overflow-hidden">
          <div className="relative h-52">
            <img src={cover} alt={property?.title || 'Current rental'} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-1.5"><span className="rounded-md bg-white/95 px-2 py-0.5 text-[9px] font-bold text-brand">CURRENT HOME</span><StatusBadge status={property?.status || 'Occupied'} /></div>
              <h2 className="mt-2 font-display text-lg font-bold text-white sm:text-xl">{property?.title}</h2>
              <p className="mt-1 flex items-center gap-1 text-[10.5px] text-slate-200"><MapPin className="h-3 w-3" /> {property?.location?.address}, {property?.location?.city}</p>
            </div>
          </div>
          <div className="p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div><p className="text-[9px] text-muted">Monthly rent</p><p className="mt-0.5 text-[12px] font-bold text-ink">{INR(stats.monthlyRent)}</p></div>
              <div><p className="text-[9px] text-muted">Due date</p><p className="mt-0.5 text-[12px] font-bold text-ink">{stats.dueDay}th</p></div>
              <div><p className="text-[9px] text-muted">Deposit</p><p className="mt-0.5 text-[12px] font-bold text-ink">{INR(stats.deposit)}</p></div>
              <div><p className="text-[9px] text-muted">Agreement ends</p><p className="mt-0.5 text-[12px] font-bold text-ink">{formatDate(stats.agreementEnd)}</p></div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
              <Button size="sm" variant="secondary" onClick={() => navigate('/user/rentals')}><Home className="h-3.5 w-3.5" /> My Rentals</Button>
              <Button size="sm" variant="secondary" onClick={() => navigate('/user/rentals?tab=agreements')}><FileText className="h-3.5 w-3.5" /> Agreements</Button>
              <Button size="sm" variant="ghost" onClick={() => navigate('/user/maintenance')}><Wrench className="h-3.5 w-3.5" /> Raise request</Button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Payment status" value={stats.paymentStatus} icon={CreditCard} tone={stats.paymentStatus === 'Paid' ? 'green' : 'amber'} hint={`For ${pendingPayment?.period || 'latest cycle'}`} />
          <StatCard label="Open requests" value={openMaintenance} icon={Wrench} tone="indigo" hint="Maintenance in progress" onClick={() => navigate('/user/maintenance')} />
          <StatCard label="Agreement" value={agreement?.status || '—'} icon={FileText} tone="brand" hint={agreement ? `Started ${formatDate(agreement.startDate)}` : 'No active agreement'} onClick={() => navigate('/user/documents')} />
          <StatCard label="Notifications" value={notifications.length} icon={MessageSquare} tone="amber" hint="Unread updates" />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5"><div><h2 className="font-display text-[13.5px] font-bold text-ink">Payment history</h2><p className="mt-0.5 text-[10px] text-muted">Recent rent submissions</p></div><Link to="/user/payments" className="text-[10px] font-semibold text-accent hover:underline">View all</Link></div>
          <div className="divide-y divide-line">
            {payments.slice(0, 4).map((payment) => (
              <div key={payment.id} className="flex items-center justify-between gap-2 px-4 py-3">
                <div><p className="text-[10.5px] font-semibold text-ink">{payment.period}</p><p className="mt-0.5 text-[9px] text-muted">{payment.method || '—'} · {formatDate(payment.paymentDate)}</p></div>
                <div className="text-right"><p className="text-[10.5px] font-semibold text-ink">{INR(payment.amount)}</p><div className="mt-1"><StatusBadge status={payment.status} /></div></div>
              </div>
            ))}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5"><div><h2 className="font-display text-[13.5px] font-bold text-ink">Maintenance</h2><p className="mt-0.5 text-[10px] text-muted">{openMaintenance} active</p></div><Link to="/user/maintenance" className="text-[10px] font-semibold text-accent hover:underline">View</Link></div>
          {maintenance.length ? (
            <div className="divide-y divide-line">
              {maintenance.slice(0, 4).map((request) => (
                <div key={request.id} className="flex items-start gap-2.5 px-4 py-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"><Wrench className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1"><p className="line-clamp-1 text-[10.5px] font-semibold text-ink">{request.title}</p><p className="mt-0.5 text-[9px] text-muted">{request.category} · {formatDate(request.submittedAt?.slice(0, 10))}</p></div>
                  <StatusBadge status={request.status} />
                </div>
              ))}
            </div>
          ) : <p className="px-4 py-8 text-center text-[10px] text-muted">No maintenance requests.</p>}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5"><h2 className="font-display text-[13.5px] font-bold text-ink">Recent updates</h2><span className="inline-flex h-2 w-2 rounded-full bg-accent" /></div>
          <div className="divide-y divide-line">
            {notifications.slice(0, 4).map((notification) => (
              <div key={notification.id} className="px-4 py-3">
                <p className="text-[10.5px] font-semibold text-ink">{notification.title}</p>
                <p className="mt-0.5 line-clamp-2 text-[9.5px] leading-relaxed text-muted">{notification.message}</p>
                <p className="mt-1 text-[8.5px] text-muted/80">{formatDate(notification.createdAt)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {!property && recentRentals.length ? (
        <div className="mt-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Available rental properties</h2>
            <Link to="/user/discover" className="text-[10.5px] font-semibold text-accent hover:underline">Browse all rentals</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {recentRentals.slice(0, 6).map((rentalItem) => (
              <PropertyCard key={rentalItem.id} property={rentalItem} href={`/user/properties/${rentalItem.id}`} compact />
            ))}
          </div>
        </div>
      ) : null}

      {property ? (
        <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl bg-brand px-5 py-4 text-white sm:flex-row sm:items-center">
          <div><p className="text-[9px] font-medium uppercase tracking-[0.16em] text-blue-200">Need something fixed?</p><p className="mt-1 text-[12px] font-semibold">Raise a maintenance request with photos and track the owner’s response.</p></div>
          <Button variant="secondary" size="sm" className="bg-white text-brand hover:bg-slate-100" onClick={() => navigate('/user/maintenance')}>New request <ArrowRight className="h-3.5 w-3.5" /></Button>
        </div>
      ) : null}
    </div>
  )
}

function BuyerView({ data, user, navigate }) {
  const { savedProperties, enquiries, visits, recentProperties, stats } = data
  return (
    <div>
      <PageHeader
        title={`Hello, ${user.name.split(' ')[0]}.`}
        subtitle="Your property shortlist, enquiries and visit updates."
        breadcrumbs={[{ label: 'Buyer', href: '/user/dashboard' }, { label: 'Dashboard' }]}
        actions={<Button onClick={() => navigate('/user/discover')}><Compass className="h-4 w-4" /> Discover properties</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Saved properties" value={stats.saved} icon={Heart} tone="red" hint="Your shortlist" onClick={() => navigate('/user/saved')} />
        <StatCard label="Active enquiries" value={stats.activeEnquiries} icon={MessageSquare} tone="brand" hint="Conversations in progress" onClick={() => navigate('/user/enquiries')} />
        <StatCard label="Scheduled visits" value={stats.scheduledVisits} icon={CalendarCheck} tone="green" hint="Upcoming property viewings" onClick={() => navigate('/user/visits')} />
        <StatCard label="Viewings" value={visits.length} icon={CalendarDays} tone="amber" hint="All scheduled visits" onClick={() => navigate('/user/visits')} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <div>
          <div className="mb-3 flex items-center justify-between"><h2 className="section-title">Saved properties</h2><Link to="/user/saved" className="text-[10.5px] font-semibold text-accent hover:underline">View all saved</Link></div>
          {savedProperties.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {savedProperties.slice(0, 2).map((property) => (
                <PropertyCard key={property.id} property={property} href={`/user/properties/${property.id}`} compact />
              ))}
            </div>
          ) : (
            <div className="card flex flex-col items-center justify-center py-10 text-center">
              <Heart className="h-7 w-7 text-muted" /><p className="mt-2 text-[12px] font-semibold text-ink">No saved properties yet</p>
              <p className="mt-1 text-[10px] text-muted">Save homes you like to compare them here.</p>
              <Button size="sm" className="mt-3" onClick={() => navigate('/user/discover')}>Browse properties</Button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-display text-[13.5px] font-bold text-ink">Recent searches</h2>
            <p className="mt-0.5 text-[10px] text-muted">Quick links based on popular property searches</p>
            <div className="mt-1.5"><RecentSearchChips isBuyer /></div>
          </div>
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5"><h2 className="font-display text-[13.5px] font-bold text-ink">Your enquiries</h2><Link to="/user/enquiries" className="text-[10px] font-semibold text-accent hover:underline">View all</Link></div>
            {enquiries.length ? (
              <div className="divide-y divide-line">
                {enquiries.slice(0, 3).map((enquiry) => (
                  <div key={enquiry.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold text-ink">{enquiry.property?.title || 'Property enquiry'}</p><StatusBadge status={enquiry.status} /></div>
                    {enquiry.visitDate ? <p className="mt-1 flex items-center gap-1 text-[9px] text-muted"><CalendarCheck className="h-3 w-3" /> Visit {formatDate(enquiry.visitDate)}</p> : null}
                  </div>
                ))}
              </div>
            ) : <p className="px-4 py-8 text-center text-[10px] text-muted">No enquiries yet.</p>}
          </div>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-3 flex items-center justify-between"><h2 className="section-title">Recent property activity</h2><Link to="/user/discover" className="text-[10.5px] font-semibold text-accent hover:underline">Discover more</Link></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {recentProperties.map((property) => <PropertyCard key={property.id} property={property} href={`/user/properties/${property.id}`} compact />)}
        </div>
      </div>

      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl bg-brand px-5 py-4 text-white sm:flex-row sm:items-center">
        <div><p className="text-[9px] font-medium uppercase tracking-[0.16em] text-blue-200">Ready for the next step?</p><p className="mt-1 text-[12px] font-semibold">Shortlist a property and schedule a visit — without sharing private contact details publicly.</p></div>
        <Button variant="secondary" size="sm" className="bg-white text-brand hover:bg-slate-100" onClick={() => navigate('/user/discover')}>Find a property <ArrowRight className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
  )
}
