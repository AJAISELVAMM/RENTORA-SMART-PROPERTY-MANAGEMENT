import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import ChartTooltip from './ChartTooltip'
import { INR } from '../../utils/format'

export default function ExpenseChart({ data = [], height = 235 }) {
  const total = data.reduce((sum, item) => sum + item.value, 0)
  return (
    <div>
      <div className="relative" style={{ height }} role="img" aria-label="Expense breakdown">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="82%" paddingAngle={3} stroke="none">
              {data.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
            </Pie>
            <Tooltip content={<ChartTooltip currency />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-lg font-bold text-ink">{INR(total, { compact: true })}</span>
          <span className="text-[10px] text-muted">Total expenses</span>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {data.map((item) => (
          <div key={item.name} className="flex items-center justify-between gap-2 text-[10.5px]">
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
              <span className="truncate">{item.name}</span>
            </span>
            <span className="shrink-0 font-semibold text-ink">{INR(item.value, { compact: true })}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
