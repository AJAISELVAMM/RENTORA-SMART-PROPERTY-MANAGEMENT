import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowRight,
  ChartNoAxesCombined,
  Download,
  FileText,
  Percent,
  TrendingUp,
  Users,
} from 'lucide-react'
import { getAdminAnalytics } from '../../services/analyticsService'
import { useApi, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import ChartCard from '../../components/analytics/ChartCard'
import ChartTooltip from '../../components/analytics/ChartTooltip'
import StatCard from '../../components/common/StatCard'
import Button from '../../components/common/Button'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import { notify } from '../../components/common/Toast'
import { exportCsv, downloadGenericPdf } from '../../utils/export'
import { INR } from '../../utils/format'

export default function AnalyticsReports() {
  usePageTitle('Analytics & reports')
  const [range, setRange] = useState(12)
  const { data, loading, error, reload } = useApi(() => getAdminAnalytics(), [])
  if (loading) return <LoadingState message="Preparing analytics…" />
  if (error || !data) return <ErrorState message={error} onRetry={reload} />

  const users = data.users.slice(-range)
  const listings = data.listings.slice(-range)
  const activity = data.activity
  const latestUsers = users[users.length - 1]?.users || 0
  const totalListings = listings.reduce((sum, item) => sum + item.listings, 0)
  const totalEnquiries = data.conversion[0]?.count || 0
  const closed = data.conversion[data.conversion.length - 1]?.count || 0
  const conversionRate = totalEnquiries ? Math.round((closed / totalEnquiries) * 100) : 0
  const occupancyTotal = data.occupancy.occupied + data.occupancy.available + data.occupancy.sold
  const occupancyRate = occupancyTotal ? Math.round((data.occupancy.occupied / occupancyTotal) * 100) : 0

  const categoryData = data.categories.map((item) => ({ ...item, color: item.color }))

  const exportChartCsv = () => {
    exportCsv(`admin-analytics-${range}-months.csv`, [
      { label: 'Month', key: 'month' },
      { label: 'Total users', key: 'users' },
      { label: 'Owners', key: 'owners' },
      { label: 'Tenants', key: 'tenants' },
      { label: 'Buyers', key: 'buyers' },
    ], users)
    notify.success('Analytics exported', 'User growth data was exported as CSV.')
  }

  const exportPdf = () => {
    downloadGenericPdf('SPM-Platform-Analytics.pdf', 'Platform analytics summary', [
      `Reporting window: last ${range} months (sample data)`,
      `Latest monthly user base: ${latestUsers}`,
      `Property listings in period: ${totalListings}`,
      `Enquiry conversion to closed: ${conversionRate}%`,
      `Occupancy rate: ${occupancyRate}%`,
      '',
      'Category distribution:',
      ...data.categories.map((item) => `  ${item.name}: ${item.value}%`),
      '',
      'Rent vs sale:',
      ...data.rentVsSale.map((item) => `  ${item.name}: ${item.value}%`),
      '',
      'This report is generated from illustrative frontend demo data.',
    ])
    notify.success('PDF prepared', 'A demo analytics summary was generated on the frontend.')
  }

  return (
    <div>
      <PageHeader
        title="Analytics & reports"
        subtitle="Understand registrations, listing mix, occupancy, enquiry conversion and payment health."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Analytics' }]}
        actions={
          <>
            <select aria-label="Reporting range" value={range} onChange={(event) => setRange(Number(event.target.value))} className="input h-10 w-auto text-[11.5px]">
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </select>
            <Button variant="secondary" onClick={exportChartCsv}><Download className="h-4 w-4" /> CSV</Button>
            <Button onClick={exportPdf}><FileText className="h-4 w-4" /> Export PDF</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Latest user base" value={latestUsers.toLocaleString('en-IN')} icon={Users} tone="brand" change="+6.3%" changeLabel="month over month" hint="Illustrative platform scale" />
        <StatCard label="Listings in period" value={totalListings.toLocaleString('en-IN')} icon={ChartNoAxesCombined} tone="indigo" hint={`${range}-month sample total`} />
        <StatCard label="Enquiry conversion" value={`${conversionRate}%`} icon={Percent} tone="green" hint={`${closed.toLocaleString('en-IN')} closed from ${totalEnquiries.toLocaleString('en-IN')}`} />
        <StatCard label="Occupancy" value={`${occupancyRate}%`} icon={TrendingUp} tone="amber" hint={`${data.occupancy.occupied} of ${occupancyTotal} sample units`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <ChartCard title="User registration trends" description="Cumulative registrations by account type" actions={<span className="rounded-full bg-surface2 px-2 py-1 text-[9px] text-muted">{range} months</span>}>
          <div className="h-[300px]" role="img" aria-label="User registration trends">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={users} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsUsers" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={50} />
                <Tooltip content={<ChartTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10, paddingBottom: 10 }} />
                <Area type="monotone" dataKey="users" name="Total users" stroke="#2563eb" fill="url(#analyticsUsers)" strokeWidth={2.3} />
                <Area type="monotone" dataKey="owners" name="Owners" stroke="#0d9488" fill="transparent" strokeWidth={1.8} />
                <Area type="monotone" dataKey="buyers" name="Buyers" stroke="#7c3aed" fill="transparent" strokeWidth={1.8} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Property category distribution" description="Share of sample listings by category">
          <div className="h-[300px]" role="img" aria-label="Property category distribution">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 10, right: 20, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" horizontal={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(value) => `${value}%`} />
                <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={75} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${value}%`} />} cursor={{ fill: '#94a3b8', fillOpacity: 0.05 }} />
                <Bar dataKey="value" name="Share" radius={[0, 4, 4, 0]} maxBarSize={16}>
                  {categoryData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <ChartCard title="Rental vs sale listings" description="Listing intent mix">
          <div className="relative h-[240px]" role="img" aria-label="Rental versus sale listing distribution">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.rentVsSale} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="82%" paddingAngle={4} stroke="none">
                  {data.rentVsSale.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip formatter={(value) => `${value}%`} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-5 pb-2">
            {data.rentVsSale.map((item) => (
              <span key={item.name} className="flex items-center gap-1.5 text-[10px] text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} /> {item.name} <strong className="text-ink">{item.value}%</strong></span>
            ))}
          </div>
        </ChartCard>

        <ChartCard title="Occupancy overview" description="Current property status in sample data">
          <div className="relative h-[240px]" role="img" aria-label="Occupancy chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[
                    { name: 'Occupied', value: data.occupancy.occupied, color: '#2563eb' },
                    { name: 'Available', value: data.occupancy.available, color: '#0d9488' },
                    { name: 'Sold', value: data.occupancy.sold, color: '#94a3b8' },
                  ]}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="82%"
                  paddingAngle={4}
                  stroke="none"
                >
                  {['#2563eb', '#0d9488', '#94a3b8'].map((color) => <Cell key={color} fill={color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-2xl font-bold text-ink">{occupancyRate}%</span>
              <span className="text-[10px] text-muted">Occupied</span>
            </div>
          </div>
          <div className="flex justify-center gap-4 pb-2 text-[10px] text-muted">
            <span><strong className="text-ink">{data.occupancy.occupied}</strong> occupied</span>
            <span><strong className="text-ink">{data.occupancy.available}</strong> available</span>
            <span><strong className="text-ink">{data.occupancy.sold}</strong> sold</span>
          </div>
        </ChartCard>

        <ChartCard title="Payment status distribution" description="Share of sample payment records">
          <div className="relative h-[240px]" role="img" aria-label="Payment status distribution">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.paymentStatus} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={3} stroke="none">
                  {data.paymentStatus.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip content={<ChartTooltip formatter={(value) => `${value}%`} />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pb-2">
            {data.paymentStatus.map((item) => (
              <span key={item.name} className="flex items-center justify-between gap-1 text-[9px] text-muted"><span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span><strong className="text-ink">{item.value}%</strong></span>
            ))}
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Enquiry conversion" description="Stage-by-stage progression from initial enquiry to close">
          <div className="px-4 pb-5 pt-2">
            {data.conversion.map((stage, index) => {
              const max = data.conversion[0].count
              const next = data.conversion[index + 1]
              const drop = next ? Math.round(((stage.count - next.count) / stage.count) * 100) : null
              return (
                <div key={stage.stage} className="mb-2.5">
                  <div className="mb-1 flex items-center justify-between text-[10px]">
                    <span className="font-medium text-ink">{stage.stage}</span>
                    <span className="text-muted">{stage.count.toLocaleString('en-IN')}{drop !== null ? <span className="ml-2 text-danger">−{drop}%</span> : null}</span>
                  </div>
                  <div className="h-5 overflow-hidden rounded-md bg-surface2">
                    <div className="flex h-full items-center rounded-md bg-gradient-to-r from-brand to-accent px-2" style={{ width: `${Math.max(5, (stage.count / max) * 100)}%` }}>
                      <span className="text-[8px] font-semibold text-white">{Math.round((stage.count / max) * 100)}%</span>
                    </div>
                  </div>
                </div>
              )
            })}
            <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-surface2 px-2.5 py-2 text-[9px] text-muted"><ArrowRight className="h-3 w-3" /> Overall enquiry-to-close conversion: <strong className="text-ink">{conversionRate}%</strong> in sample data.</p>
          </div>
        </ChartCard>

        <ChartCard title="Monthly platform activity" description="Sample event volume across key modules">
          <div className="h-[275px]" role="img" aria-label="Monthly platform activity chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activity} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} width={45} />
                <Tooltip content={<ChartTooltip />} />
                <Legend verticalAlign="top" align="right" iconType="circle" iconSize={7} wrapperStyle={{ fontSize: 10, paddingBottom: 12 }} />
                <Bar dataKey="enquiries" name="Enquiries" fill="#2563eb" radius={[3, 3, 0, 0]} maxBarSize={16} />
                <Bar dataKey="payments" name="Payments" fill="#0d9488" radius={[3, 3, 0, 0]} maxBarSize={16} />
                <Bar dataKey="maintenance" name="Maintenance" fill="#f59e0b" radius={[3, 3, 0, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
      <p className="mt-4 text-center text-[9.5px] text-muted">
        Charts use illustrative sample data. Export files are generated locally and do not contact a server.
      </p>
    </div>
  )
}
