import { Link, useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  ArrowRight,
  BadgeCheck,
  Building2,
  ChartNoAxesCombined,
  CreditCard,
  HardDrive,
  Home,
  MessageSquareWarning,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { getAdminDashboard } from '../../services/analyticsService'
import { useApi, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import ChartCard from '../../components/analytics/ChartCard'
import ChartTooltip from '../../components/analytics/ChartTooltip'
import ActivityFeed from '../../components/analytics/ActivityFeed'
import Avatar from '../../components/common/Avatar'
import Badge, { StatusBadge } from '../../components/common/Badge'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import Button from '../../components/common/Button'
import { formatDate, fromNow, INR, nf } from '../../utils/format'
import { useAuth } from '../../context/AuthContext'

const roleColon = { admin: 'blue', owner: 'teal', tenant: 'rose', buyer: 'indigo' }
const roleStyles = {
  owner: 'badge bg-teal-50 text-teal-700 dark:bg-teal-950/30 dark:text-teal-300',
  tenant: 'badge bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300',
  buyer: 'badge bg-indigo-50 text-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300',
}

const quickActions = [
  { label: 'Review approvals', description: '2 listings awaiting moderation', to: '/admin/properties', icon: Building2, color: 'bg-warning-soft text-warning' },
  { label: 'Monitor payments', description: 'Review verification statuses', to: '/admin/payments', icon: CreditCard, color: 'bg-accent-soft text-accent' },
  { label: 'Open reports', description: 'User and property reports', to: '/admin/enquiries', icon: MessageSquareWarning, color: 'bg-danger-soft text-danger' },
  { label: 'Storage health', description: '78% of demo capacity used', to: '/admin/storage', icon: HardDrive, color: 'bg-success-soft text-success' },
]

export default function AdminDashboard() {
  usePageTitle('Admin dashboard')
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data, loading, error, reload } = useApi(() => getAdminDashboard(), [])
  if (loading) return <LoadingState message="Loading platform overview…" />
  if (error || !data) return <ErrorState message={error} onRetry={reload} />

  const { stats, charts, recentUsers, recentProperties, pendingProperties, recentComplaints, activity } = data

  return (
    <div>
      <PageHeader
        title={`Good morning, ${user.name.split(' ')[0]}.`}
        subtitle="A platform-wide view of users, listings, moderation and operational health."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Dashboard' }]}
        actions={
          <>
            <span className="hidden items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[10.5px] text-muted sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-success" /> Live demo data · {formatDate(new Date())}
            </span>
            <Button onClick={() => navigate('/admin/analytics')}><ChartNoAxesCombined className="h-4 w-4" /> Analytics</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total users" value={nf.format(stats.totalUsers)} icon={Users} tone="brand" change="+6.3%" changeLabel="vs last month" hint="Sample platform scale" />
        <StatCard label="Total properties" value={nf.format(stats.totalProperties)} icon={Building2} tone="green" change={`${stats.available} available`} hint="Across categories" />
        <StatCard label="Occupancy" value={`${stats.occupancyRate}%`} icon={Home} tone="indigo" change={`${stats.occupied} occupied`} hint={`${stats.available} available`} />
        <StatCard label="Pending approvals" value={nf.format(stats.pendingApprovals)} icon={ShieldAlert} tone="amber" hint="Needs moderation" onClick={() => navigate('/admin/properties')} />
        <StatCard label="Total owners" value={nf.format(stats.totalOwners)} icon={BadgeCheck} tone="brand" hint={`${stats.totalUsers ? Math.round((stats.totalOwners / stats.totalUsers) * 100) : 0}% of all users`} />
        <StatCard label="Total tenants" value={nf.format(stats.totalTenants)} icon={UserCheck} tone="green" hint="Active rental community" />
        <StatCard label="Total buyers" value={nf.format(stats.totalBuyers)} icon={Users} tone="indigo" hint="Purchase intent accounts" />
        <StatCard label="Open complaints" value={nf.format(stats.complaints)} icon={MessageSquareWarning} tone="red" hint={`${stats.reports} reports flagged`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <ChartCard
          title="User growth"
          description="Sample cumulative platform registrations by role"
          actions={<span className="rounded-full bg-surface2 px-2 py-1 text-[9px] font-medium text-muted">Last 12 months</span>}
        >
          <div className="h-[280px] w-full" role="img" aria-label="User growth chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.monthlyUserGrowth} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={50} />
                <Tooltip content={<ChartTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10, paddingBottom: 10 }} />
                <Line type="monotone" dataKey="owners" name="Owners" stroke="#0d9488" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="tenants" name="Tenants" stroke="#2563eb" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line type="monotone" dataKey="buyers" name="Buyers" stroke="#7c3aed" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Rent vs sale" description="Distribution of active listings">
          <div className="grid grid-cols-[1.05fr_1fr] items-center gap-1">
            <div className="h-[230px]" role="img" aria-label="Rent versus sale distribution">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={charts.rentVsSale} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="82%" paddingAngle={4} stroke="none">
                    {charts.rentVsSale.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatter={(value) => `${value}%`} />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3 pr-4">
              {charts.rentVsSale.map((item) => (
                <div key={item.name}>
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span>
                    <span className="font-bold text-ink">{item.value}%</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full" style={{ width: `${item.value}%`, backgroundColor: item.color }} />
                  </div>
                </div>
              ))}
              <div className="border-t border-line pt-2.5 text-[10px] text-muted">
                <p className="flex items-center justify-between">Rent listings <span className="font-semibold text-ink">{stats.rentListings}</span></p>
                <p className="mt-1 flex items-center justify-between">Sale listings <span className="font-semibold text-ink">{stats.saleListings}</span></p>
              </div>
            </div>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.55fr]">
        <ChartCard title="Property listing trends" description="Submitted vs approved vs pending">
          <div className="h-[240px]" role="img" aria-label="Property listing trend chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.monthlyListings.slice(-7)} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} barGap={2}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={45} />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="listings" name="Submitted" fill="#cbd5e1" radius={[3, 3, 0, 0]} maxBarSize={18} />
                <Bar dataKey="approved" name="Approved" fill="#2563eb" radius={[3, 3, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Monthly platform activity" description="Enquiries, payments and maintenance volume">
          <div className="h-[240px]" role="img" aria-label="Monthly platform activity">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyActivity} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminEnq" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={45} />
                <Tooltip content={<ChartTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10, paddingBottom: 8 }} />
                <Area type="monotone" dataKey="enquiries" name="Enquiries" stroke="#2563eb" fill="url(#adminEnq)" strokeWidth={2} />
                <Area type="monotone" dataKey="payments" name="Payments" stroke="#0d9488" fill="transparent" strokeWidth={2} />
                <Area type="monotone" dataKey="maintenance" name="Maintenance" stroke="#f59e0b" fill="transparent" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr_1fr]">
        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">Recent users</h2>
              <p className="mt-0.5 text-[10px] text-muted">Newest demo accounts</p>
            </div>
            <Link to="/admin/users" className="text-[10.5px] font-semibold text-accent hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-line">
            {recentUsers.map((person) => (
              <Link key={person.id} to={`/admin/users?open=${person.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-surface2/60">
                <Avatar name={person.name} src={person.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-semibold text-ink">{person.name}</p>
                  <p className="mt-0.5 truncate text-[9.5px] text-muted">{person.email}</p>
                </div>
                <div className="text-right">
                  <span className={roleStyles[person.role] || 'badge-neutral'}>{person.role}</span>
                  <p className="mt-1 text-[9px] text-muted">{fromNow(person.joinedAt)}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">Pending approvals</h2>
              <p className="mt-0.5 text-[10px] text-muted">{pendingProperties.length} listing{pendingProperties.length === 1 ? '' : 's'} awaiting review</p>
            </div>
            <StatusBadge status="Pending" />
          </div>
          {pendingProperties.length ? (
            <div className="divide-y divide-line">
              {pendingProperties.map((property) => (
                <div key={property.id} className="px-4 py-3">
                  <div className="flex gap-3">
                    <img src={property.coverImage || property.images?.[0]?.url} alt="" className="h-12 w-16 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-[11.5px] font-semibold text-ink">{property.title}</p>
                      <p className="mt-0.5 text-[9.5px] text-muted">{property.location.city} · submitted {formatDate(property.createdAt)}</p>
                      <button type="button" onClick={() => navigate(`/admin/properties?open=${property.id}`)} className="mt-1.5 text-[10px] font-semibold text-accent hover:underline">Review listing →</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-xs text-muted">No listings pending review.</p>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">Recent complaints</h2>
              <p className="mt-0.5 text-[10px] text-muted">Latest maintenance reports</p>
            </div>
            <Link to="/admin/enquiries" className="text-[10.5px] font-semibold text-accent hover:underline">Reports</Link>
          </div>
          <div className="divide-y divide-line">
            {recentComplaints.map((complaint) => (
              <div key={complaint.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-1 text-[11.5px] font-semibold text-ink">{complaint.title}</p>
                  <StatusBadge status={complaint.priority} />
                </div>
                <p className="mt-0.5 text-[9.5px] text-muted">{complaint.category} · {fromNow(complaint.submittedAt)}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[13.5px] font-bold text-ink">Recent property listings</h2>
              <p className="mt-0.5 text-[10px] text-muted">Latest additions to the platform</p>
            </div>
            <Link to="/admin/properties" className="text-[10.5px] font-semibold text-accent hover:underline">Manage properties</Link>
          </div>
          <div className="table-shell">
            <table className="data-table min-w-[600px]">
              <thead><tr><th>Property</th><th>Owner</th><th>Price</th><th>Approval</th></tr></thead>
              <tbody>
                {recentProperties.map((property) => (
                  <tr key={property.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <img src={property.coverImage || property.images?.[0]?.url} alt="" className="h-9 w-12 rounded-md object-cover" />
                        <div><p className="max-w-[200px] truncate font-medium text-ink">{property.title}</p><p className="text-[9.5px] text-muted">{property.location.city} · {property.category}</p></div>
                      </div>
                    </td>
                    <td>{property.owner?.name || '—'}</td>
                    <td className="font-semibold">{property.purpose === 'Rent' ? `${INR(property.monthlyRent, { compact: true })}/mo` : INR(property.sellingPrice, { compact: true })}</td>
                    <td><StatusBadge status={property.approvalStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <h2 className="font-display text-[13.5px] font-bold text-ink">Quick actions</h2>
              <Activity className="h-4 w-4 text-muted" />
            </div>
            <div className="grid grid-cols-2 gap-2 p-3">
              {quickActions.map((action) => (
                <button key={action.label} type="button" onClick={() => navigate(action.to)} className="group rounded-xl border border-line bg-surface p-3 text-left transition hover:border-accent/25 hover:bg-surface2">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${action.color}`}><action.icon className="h-4 w-4" /></span>
                  <p className="mt-2 text-[10.5px] font-semibold text-ink">{action.label}</p>
                  <p className="mt-0.5 text-[9px] leading-snug text-muted">{action.description}</p>
                </button>
              ))}
            </div>
          </section>
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <h2 className="font-display text-[13.5px] font-bold text-ink">Platform activity</h2>
              <Link to="/admin/analytics" className="text-[10px] text-accent hover:underline">View analytics</Link>
            </div>
            <ActivityFeed items={activity} compact />
          </section>
        </div>
      </div>
      <p className="mt-4 text-center text-[9.5px] text-muted">
        Demo platform data. Charts are illustrative and may include sample values beyond the records visible in management tables.
      </p>
    </div>
  )
}
