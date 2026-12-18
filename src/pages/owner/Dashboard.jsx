import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CreditCard,
  FileSignature,
  Home,
  MessageSquare,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  Wrench,
  CheckCircle2,
  Clock3,
} from 'lucide-react'
import { getOwnerDashboard } from '../../services/analyticsService'
import { listMaintenance } from '../../services/maintenanceService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import ChartCard from '../../components/analytics/ChartCard'
import RevenueChart from '../../components/analytics/RevenueChart'
import OccupancyChart from '../../components/analytics/OccupancyChart'
import ActivityFeed from '../../components/analytics/ActivityFeed'
import PredictiveMaintenance from '../../components/ai/PredictiveMaintenance'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import { formatDate, INR, fromNow } from '../../utils/format'

const quickActions = [
  { label: 'Add property', to: '/owner/properties/new', icon: Plus, tone: 'bg-accent-soft text-accent' },
  { label: 'Review enquiries', to: '/owner/enquiries', icon: MessageSquare, tone: 'bg-success-soft text-success' },
  { label: 'Verify payments', to: '/owner/payments', icon: CreditCard, tone: 'bg-warning-soft text-warning' },
  { label: 'Create agreement', to: '/owner/agreements?new=1', icon: FileSignature, tone: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/30 dark:text-indigo-300' },
]

export default function OwnerDashboard() {
  usePageTitle('Owner dashboard')
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useApi(() => getOwnerDashboard(user.id), [user.id])
  const { data: maintenance = [] } = useApi(() => listMaintenance({ ownerId: user.id }), [user.id])

  if (loading) return <LoadingState message="Loading your portfolio…" />
  if (error || !data) return <ErrorState message={error} onRetry={reload} />

  const { stats, charts, recentEnquiries, pendingPayments, upcomingExpiry, recentActivity, aiInsights, properties } = data
  const activeMaintenance = maintenance.filter((item) => !['Completed', 'Rejected'].includes(item.status)).slice(0, 4)
  const occupied = properties.filter((property) => property.status === 'Occupied').length
  const available = properties.filter((property) => property.status === 'Available').length
  const sold = properties.filter((property) => property.status === 'Sold').length
  const projected = properties.filter((property) => property.status === 'Occupied').reduce((sum, property) => sum + (property.monthlyRent || 0), 0)

  return (
    <div>
      <PageHeader
        title={`Welcome back, ${user.name.split(' ')[0]}.`}
        subtitle="Here’s what’s happening across your properties, tenants and finances."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Dashboard' }]}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/owner/finance')}><TrendingUp className="h-4 w-4" /> Reports</Button>
            <Button onClick={() => navigate('/owner/properties/new')}><Plus className="h-4 w-4" /> Add property</Button>
          </>
        }
      />

      {(stats.pendingRent > 0 || pendingPayments.length > 0) ? (
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-warning/20 bg-warning-soft px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div>
              <p className="text-[11.5px] font-semibold text-ink">{pendingPayments.length} payment{pendingPayments.length === 1 ? '' : 's'} awaiting your review</p>
              <p className="mt-0.5 text-[10px] text-warning/90">Verify the reference and proof manually. The platform does not connect to bank accounts.</p>
            </div>
          </div>
          <Link to="/owner/payments" className="shrink-0 text-[10.5px] font-semibold text-warning hover:underline">Review payments →</Link>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total properties" value={stats.totalProperties} icon={Building2} tone="brand" hint={`${stats.available} available · ${stats.occupied} occupied`} />
        <StatCard label="Monthly rental income" value={INR(stats.monthlyIncome, { compact: true })} icon={Wallet} tone="green" change="+8.2%" changeLabel="vs last month" hint="From occupied properties" />
        <StatCard label="Pending rent" value={INR(stats.pendingRent, { compact: true })} icon={Clock3} tone="amber" hint={`${stats.totalTenants} active tenants`} onClick={() => navigate('/owner/payments')} />
        <StatCard label="New enquiries" value={stats.newEnquiries} icon={MessageSquare} tone="indigo" hint={`${stats.maintenanceOpen} maintenance open`} onClick={() => navigate('/owner/enquiries')} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card flex items-center justify-between p-3.5">
          <div><p className="text-[9.5px] text-muted">Occupied</p><p className="mt-1 text-lg font-bold text-ink">{stats.occupied}</p></div>
          <span className="h-2 w-2 rounded-full bg-accent" />
        </div>
        <div className="card flex items-center justify-between p-3.5">
          <div><p className="text-[9.5px] text-muted">Available</p><p className="mt-1 text-lg font-bold text-ink">{stats.available}</p></div>
          <span className="h-2 w-2 rounded-full bg-success" />
        </div>
        <div className="card flex items-center justify-between p-3.5">
          <div><p className="text-[9.5px] text-muted">Agreements expiring</p><p className="mt-1 text-lg font-bold text-ink">{stats.expiringAgreements}</p></div>
          <span className="h-2 w-2 rounded-full bg-warning" />
        </div>
        <div className="card flex items-center justify-between p-3.5">
          <div><p className="text-[9.5px] text-muted">Sold</p><p className="mt-1 text-lg font-bold text-ink">{stats.sold}</p></div>
          <span className="h-2 w-2 rounded-full bg-muted" />
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <ChartCard
          title="Monthly income"
          description="Income and expense summary across your portfolio"
          actions={<Link to="/owner/finance" className="text-[10px] font-semibold text-accent hover:underline">Full report</Link>}
        >
          <div className="px-1 sm:px-2">
            <RevenueChart data={charts.revenue} height={285} />
          </div>
          <div className="mx-4 mb-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-2.5 text-[10px]">
            <span className="text-muted">Projected monthly rent <strong className="text-ink">{INR(projected)}</strong></span>
            <span className="text-muted">Recorded expenses <strong className="text-ink">{INR(charts.expenseTotal, { compact: true })}</strong></span>
          </div>
        </ChartCard>

        <div className="space-y-4">
          <ChartCard title="Property status" description="Current portfolio occupancy mix">
            <OccupancyChart occupied={occupied} available={available} sold={sold} height={215} />
          </ChartCard>
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[13.5px] font-bold text-ink">Quick actions</h2>
              <Sparkles className="h-4 w-4 text-muted" />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {quickActions.map((action) => (
                <button key={action.label} type="button" onClick={() => navigate(action.to)} className="rounded-lg border border-line p-2.5 text-left transition hover:border-accent/25 hover:bg-surface2">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-md ${action.tone}`}><action.icon className="h-3.5 w-3.5" /></span>
                  <span className="mt-1.5 block text-[10px] font-semibold text-ink">{action.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">Recent enquiries</h2>
              <p className="mt-0.5 text-[10px] text-muted">{stats.newEnquiries} new awaiting your response</p>
            </div>
            <Link to="/owner/enquiries" className="text-[10.5px] font-semibold text-accent hover:underline">View all</Link>
          </div>
          {recentEnquiries.length ? (
            <div className="divide-y divide-line">
              {recentEnquiries.map((enquiry) => (
                <div key={enquiry.id} className="flex items-start gap-3 px-4 py-3">
                  <Avatar name={enquiry.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[11.5px] font-semibold text-ink">{enquiry.name}</p>
                      <StatusBadge status={enquiry.status} />
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[9.5px] text-muted">{enquiry.property?.title} · {enquiry.type}</p>
                    <p className="mt-1 line-clamp-1 text-[10px] text-muted">{enquiry.message}</p>
                  </div>
                  <span className="shrink-0 text-[9px] text-muted">{fromNow(enquiry.createdAt)}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-muted">No recent enquiries.</p>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">AI maintenance insights</h2>
              <p className="mt-0.5 text-[10px] text-muted">Advisory estimates based on property attributes</p>
            </div>
            <Link to="/owner/maintenance?view=ai" className="text-[10.5px] font-semibold text-accent hover:underline">Explore</Link>
          </div>
          <PredictiveMaintenance predictions={aiInsights} compact />
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1fr_0.9fr]">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="font-display text-[13.5px] font-bold text-ink">Active maintenance</h2>
            <Link to="/owner/maintenance" className="text-[10px] font-semibold text-accent hover:underline">All requests</Link>
          </div>
          {activeMaintenance.length ? (
            <div className="divide-y divide-line">
              {activeMaintenance.map((request) => (
                <div key={request.id} className="flex items-start gap-2.5 px-4 py-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-warning-soft text-warning"><Wrench className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-[11px] font-semibold text-ink">{request.title}</p>
                    <p className="mt-0.5 text-[9px] text-muted">{request.property?.title} · {request.category}</p>
                  </div>
                  <StatusBadge status={request.priority} />
                </div>
              ))}
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-muted">No open maintenance requests.</p>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="font-display text-[13.5px] font-bold text-ink">Agreement expiry</h2>
            <Link to="/owner/agreements" className="text-[10px] font-semibold text-accent hover:underline">Manage</Link>
          </div>
          {upcomingExpiry.length ? (
            <div className="divide-y divide-line">
              {upcomingExpiry.map((agreement) => (
                <div key={agreement.id} className="flex items-start gap-2.5 px-4 py-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-[11px] font-semibold text-ink">{agreement.title}</p>
                    <p className="mt-0.5 text-[9px] text-muted">Ends {formatDate(agreement.endDate)}</p>
                  </div>
                  <Badge tone="warning">{Math.max(0, Math.ceil((new Date(agreement.endDate) - new Date()) / 86400000))}d</Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-muted">No agreements expiring in the next 120 days.</p>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <h2 className="font-display text-[13.5px] font-bold text-ink">Recent activity</h2>
            <CheckCircle2 className="h-4 w-4 text-muted" />
          </div>
          <ActivityFeed items={recentActivity} compact />
        </section>
      </div>
      <p className="mt-4 text-center text-[9.5px] text-muted">Portfolio metrics are calculated from your property, payment, and maintenance records.</p>
    </div>
  )
}
