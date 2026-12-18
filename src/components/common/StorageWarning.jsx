import { AlertTriangle, CheckCircle2, OctagonAlert, ShieldAlert } from 'lucide-react'

const icons = {
  healthy: CheckCircle2,
  warning: AlertTriangle,
  high: ShieldAlert,
  critical: OctagonAlert,
}

const styles = {
  healthy: 'border-success/20 bg-success-soft text-success',
  warning: 'border-warning/20 bg-warning-soft text-warning',
  high: 'border-warning/25 bg-warning-soft text-warning',
  critical: 'border-danger/25 bg-danger-soft text-danger',
}

export default function StorageWarning({ status, percent, className = '' }) {
  if (!status) return null
  const Icon = icons[status.level] || AlertTriangle
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3.5 ${styles[status.level] || styles.warning} ${className}`} role="status">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="text-[12px] font-semibold">
          {status.label}
          {percent !== undefined ? ` · ${percent}% used` : ''}
        </p>
        <p className="mt-0.5 text-[10.5px] leading-relaxed opacity-90">{status.description}</p>
      </div>
    </div>
  )
}
