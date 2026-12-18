import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { getFinanceReport } from '../../services/analyticsService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import ChartCard from '../../components/analytics/ChartCard'
import ChartTooltip from '../../components/analytics/ChartTooltip'
import RevenueChart from '../../components/analytics/RevenueChart'
import ExpenseChart from '../../components/analytics/ExpenseChart'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import { formatDate, INR } from '../../utils/format'
import { exportCsv, downloadGenericPdf, financialSummaryLines } from '../../utils/export'
import { notify } from '../../components/common/Toast'

export default function OwnerFinance() {
  usePageTitle('Finance & reports')
  const { user } = useAuth()
  const [range, setRange] = useState(12)
  const { data, loading, error, reload } = useApi(() => getFinanceReport(user.id, range), [user.id, range])

  const monthly = useMemo(() => (data?.monthly || []).slice(-range), [data, range])
  const occupancySeries = useMemo(() => (data?.occupancy || []).slice(-range), [data, range])
  const totalIncome = monthly.reduce((sum, item) => sum + item.income, 0)
  const totalExpenses = monthly.reduce((sum, item) => sum + item.expenses, 0)
  const net = totalIncome - totalExpenses
  const maintenanceExpense = data?.expenses?.find((item) => item.name === 'Maintenance & repairs')?.value || 0
  const saleIncome =
    Number(data?.saleIncome || 0) ||
    data?.payments?.filter((item) => item.type === 'Sale booking' && item.status === 'Paid').reduce((sum, item) => sum + item.amount, 0) ||
    0
  const occupancyLatest = occupancySeries[occupancySeries.length - 1]?.occupancy || 0
  const vacant = data?.properties?.filter((item) => item.status === 'Available' && item.purpose === 'Rent').length || 0

  const exportExcel = () => {
    exportCsv('owner-finance-report.csv', [
      { label: 'Month', key: 'month' },
      { label: 'Income', key: 'income' },
      { label: 'Expenses', key: 'expenses' },
      { label: 'Net', value: (row) => row.income - row.expenses },
    ], monthly)
    exportCsv('owner-property-profitability.csv', [
      { label: 'Property', key: 'property' },
      { label: 'Income', key: 'income' },
      { label: 'Expenses', key: 'expenses' },
      { label: 'Profit', key: 'profit' },
    ], data?.propertyProfit || [])
    notify.success('Excel-compatible files exported', 'Two CSV files were generated from the current range.')
  }

  const exportPdf = () => {
    downloadGenericPdf('SPM-Owner-Finance-Report.pdf', 'Owner finance summary', [
      `Reporting window: last ${range} months`,
      ...financialSummaryLines({ totalIncome, totalExpenses, net, count: data?.counts.properties || 0 }),
      `Maintenance & repairs: ${INR(maintenanceExpense).replace('₹', 'Rs ')}`,
      `Sale booking income recorded: ${INR(saleIncome).replace('₹', 'Rs ')}`,
      `Latest occupancy: ${occupancyLatest}%`,
      '',
      'Property-wise profit:',
      ...(data?.propertyProfit || []).map((item) => `  ${item.property}: ${INR(item.profit).replace('₹', 'Rs ')}`),
    ])
    notify.success('PDF report generated', 'The finance summary was exported.', )
  }

  if (loading) return <LoadingState message="Preparing financial report…" />
  if (error || !data) return <ErrorState message={error} onRetry={reload} />

  return (
    <div>
      <PageHeader
        title="Finance & reports"
        subtitle="Review rental income, expenses, property-level profitability and vacancy exposure."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Finance' }]}
        actions={
          <>
            <select aria-label="Report period" value={range} onChange={(event) => setRange(Number(event.target.value))} className="input h-10 w-auto text-[11.5px]">
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </select>
            <Button variant="secondary" onClick={exportExcel}><FileSpreadsheet className="h-4 w-4" /> Excel / CSV</Button>
            <Button onClick={exportPdf}><FileText className="h-4 w-4" /> Export PDF</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Rental income" value={INR(totalIncome, { compact: true })} icon={Wallet} tone="green" hint={`${range}-month period`} />
        <StatCard label="Total expenses" value={INR(totalExpenses, { compact: true })} icon={ArrowDownRight} tone="amber" hint={totalIncome ? `${Math.round((totalExpenses / totalIncome) * 100)}% of income` : 'Recorded upkeep'} />
        <StatCard label="Net position" value={INR(net, { compact: true })} icon={TrendingUp} tone="brand" hint="Before tax & financing" />
        <StatCard label="Sale income recorded" value={INR(saleIncome, { compact: true })} icon={Landmark} tone="indigo" hint="Verified sale payments" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <ChartCard title="Monthly revenue" description="Rental income against operating expenses" actions={<Badge tone="neutral">{range} months</Badge>}>
          <div className="px-1 sm:px-2">
            <RevenueChart data={monthly} height={295} />
          </div>
          <div className="mx-4 mb-2 grid grid-cols-3 gap-2 border-t border-line pt-2.5">
            <div><p className="text-[8.5px] text-muted">Income</p><p className="mt-0.5 text-[11px] font-semibold text-ink">{INR(totalIncome, { compact: true })}</p></div>
            <div><p className="text-[8.5px] text-muted">Expenses</p><p className="mt-0.5 text-[11px] font-semibold text-ink">{INR(totalExpenses, { compact: true })}</p></div>
            <div><p className="text-[8.5px] text-muted">Net</p><p className="mt-0.5 text-[11px] font-semibold text-success">{INR(net, { compact: true })}</p></div>
          </div>
        </ChartCard>

        <ChartCard title="Expense breakdown" description="Recorded expense categories">
          <div className="px-3">
            <ExpenseChart data={data.expenses} height={230} />
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <ChartCard title="Property-wise profit" description="Income minus expenses by property">
          <div className="h-[280px]" role="img" aria-label="Property-wise profit chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.propertyProfit} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="property" tickLine={false} axisLine={false} tick={{ fontSize: 9, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 9, fill: '#94a3b8' }} tickFormatter={(value) => INR(value, { compact: true })} width={55} />
                <Tooltip content={<ChartTooltip currency />} cursor={{ fill: '#94a3b8', fillOpacity: 0.05 }} />
                <Bar dataKey="profit" name="Profit" radius={[4, 4, 0, 0]} maxBarSize={36}>
                  {data.propertyProfit.map((entry) => <Cell key={entry.property} fill={entry.profit < 0 ? '#dc2626' : '#2563eb'} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Occupancy trends" description="Occupancy rate across the portfolio">
          <div className="h-[280px]" role="img" aria-label="Occupancy trends chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={occupancySeries} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#94a3b8" strokeOpacity={0.16} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} domain={[0, 100]} tickFormatter={(value) => `${value}%`} width={40} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${value}%`} />} />
                <Line type="monotone" dataKey="occupancy" name="Occupancy" stroke="#0d9488" strokeWidth={2.4} dot={{ r: 3, fill: '#0d9488', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mx-4 mb-2 flex items-center justify-between border-t border-line pt-2.5 text-[9.5px]">
            <span className="text-muted">Latest occupancy <strong className="text-ink">{occupancyLatest}%</strong></span>
            <span className="text-muted">{vacant} rent listing{vacant === 1 ? '' : 's'} available</span>
          </div>
        </ChartCard>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.55fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <div><h2 className="font-display text-[13.5px] font-bold text-ink">Property profitability</h2><p className="mt-0.5 text-[10px] text-muted">Income, expense and profit by property</p></div>
            <ArrowUpRight className="h-4 w-4 text-muted" />
          </div>
          <div className="table-shell">
            <table className="data-table min-w-[580px]">
              <thead><tr><th>Property</th><th>Income</th><th>Expenses</th><th>Profit</th><th>Status</th></tr></thead>
              <tbody>
                {data.propertyProfit.map((row) => (
                  <tr key={row.property}>
                    <td className="font-medium text-ink">{row.property}</td>
                    <td>{INR(row.income)}</td>
                    <td>{INR(row.expenses)}</td>
                    <td className={row.profit < 0 ? 'font-semibold text-danger' : 'font-semibold text-success'}>{row.profit < 0 ? '−' : ''}{INR(Math.abs(row.profit))}</td>
                    <td><Badge tone={row.profit < 0 ? 'warning' : 'success'}>{row.profit < 0 ? 'Vacant / review' : 'Income positive'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-4">
          <section className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Vacancy analysis</h2>
            <p className="mt-1 text-[10px] text-muted">Current occupancy is {occupancyLatest}%. Rental listings marked available represent potential upside.</p>
            <div className="mt-3 space-y-2">
              {data.properties.filter((property) => property.purpose === 'Rent').slice(0, 4).map((property) => (
                <div key={property.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 p-2.5">
                  <div className="min-w-0"><p className="truncate text-[10px] font-medium text-ink">{property.title}</p><p className="mt-0.5 text-[8.5px] text-muted">Last updated {formatDate(property.updatedAt)}</p></div>
                  <Badge tone={property.status === 'Occupied' ? 'success' : 'warning'}>{property.status}</Badge>
                </div>
              ))}
            </div>
          </section>
          <div className="rounded-xl border border-warning/20 bg-warning-soft p-3.5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-warning"><Download className="h-3.5 w-3.5" /> Export note</p>
            <p className="mt-1 text-[9.5px] leading-relaxed text-warning/90">PDF and CSV exports are generated from your recorded property and payment entries.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
