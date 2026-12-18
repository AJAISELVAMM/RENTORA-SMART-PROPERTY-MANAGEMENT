const colors = {
  brand: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  navy: 'bg-brand',
}

export default function ProgressBar({ value = 0, max = 100, color = 'brand', className = '', label, height = 'h-2' }) {
  const percent = Math.min(100, Math.max(0, (Number(value) / Number(max)) * 100))
  return (
    <div className={className}>
      {label ? (
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-medium text-ink">{label}</span>
          <span className="text-muted">{Math.round(percent)}%</span>
        </div>
      ) : null}
      <div className={`w-full overflow-hidden rounded-full bg-line/70 ${height}`} role="progressbar" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100}>
        <div
          className={`${height} rounded-full transition-all duration-500 ${colors[color] || colors.brand}`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
