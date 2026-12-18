import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import ChartTooltip from './ChartTooltip'

const defaultColors = ['#2563eb', '#0d9488', '#94a3b8']

export default function OccupancyChart({ occupied = 0, available = 0, sold = 0, height = 230, centerLabel = 'Occupied' }) {
  const data = [
    { name: 'Occupied', value: occupied },
    { name: 'Available', value: available },
    { name: 'Sold', value: sold },
  ].filter((item) => item.value > 0)
  const total = data.reduce((sum, item) => sum + item.value, 0)
  const percent = total ? Math.round((occupied / total) * 100) : 0

  return (
    <div className="relative" style={{ height }} role="img" aria-label={`Occupancy rate ${percent}%`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="82%"
            paddingAngle={3}
            stroke="none"
          >
            {data.map((entry, index) => (
              <Cell key={entry.name} fill={defaultColors[index % defaultColors.length]} />
            ))}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-2xl font-bold text-ink">{percent}%</span>
        <span className="text-[10px] text-muted">{centerLabel}</span>
      </div>
      <div className="absolute bottom-1 left-0 right-0 flex flex-wrap justify-center gap-x-4 gap-y-1">
        {data.map((item, index) => (
          <span key={item.name} className="inline-flex items-center gap-1.5 text-[10px] text-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: defaultColors[index % defaultColors.length] }} />
            {item.name} <span className="font-semibold text-ink">{item.value}</span>
          </span>
        ))}
      </div>
    </div>
  )
}
