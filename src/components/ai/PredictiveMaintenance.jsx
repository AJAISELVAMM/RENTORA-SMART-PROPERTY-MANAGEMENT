import { BrainCircuit, ChevronRight, Clock3, Info, ShieldAlert, Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import Badge from '../common/Badge'
import { fromNow } from '../../utils/format'

const riskColor = {
  High: { bar: 'bg-danger', text: 'text-danger', bg: 'bg-danger-soft' },
  Elevated: { bar: 'bg-warning', text: 'text-warning', bg: 'bg-warning-soft' },
  Moderate: { bar: 'bg-warning', text: 'text-warning', bg: 'bg-warning-soft' },
  Low: { bar: 'bg-success', text: 'text-success', bg: 'bg-success-soft' },
}

export default function PredictiveMaintenance({ predictions = [], compact = false }) {
  const navigate = useNavigate()
  if (!predictions.length) return null

  if (compact) {
    return (
      <div className="divide-y divide-line">
        {predictions.slice(0, 3).map((prediction) => {
          const styles = riskColor[prediction.riskLevel] || riskColor.Moderate
          return (
            <div key={prediction.id} className="flex items-start gap-3 px-4 py-3">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${styles.bg} ${styles.text}`}>
                <ShieldAlert className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[11.5px] font-semibold text-ink">{prediction.property?.title}</p>
                  <span className={`shrink-0 text-[10px] font-bold ${styles.text}`}>{prediction.riskScore}/100</span>
                </div>
                <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{prediction.suggestedAction}</p>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full ${styles.bar}`} style={{ width: `${prediction.riskScore}%` }} />
                </div>
              </div>
            </div>
          )
        })}
        <button type="button" onClick={() => navigate('/owner/maintenance?view=ai')} className="flex w-full items-center justify-between px-4 py-2.5 text-[10.5px] font-semibold text-accent hover:bg-surface2">
          View all maintenance insights <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/15 bg-accent-soft/60 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-accent" />
          <p className="text-[11px] font-semibold text-ink">Predictive maintenance insights</p>
        </div>
        <p className="flex items-center gap-1 text-[9.5px] text-muted"><Info className="h-3 w-3" /> Advisory risk estimates</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {predictions.map((prediction) => {
          const styles = riskColor[prediction.riskLevel] || riskColor.Moderate
          return (
            <article key={prediction.id} className="rounded-xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[12px] font-semibold text-ink">{prediction.property?.title}</p>
                  <p className="mt-0.5 text-[9.5px] text-muted">{prediction.category} · {prediction.historyCount} past request{prediction.historyCount === 1 ? '' : 's'}</p>
                </div>
                <Badge tone={prediction.riskLevel === 'High' ? 'danger' : prediction.riskLevel === 'Low' ? 'success' : 'warning'}>
                  {prediction.riskLevel}
                </Badge>
              </div>
              <div className="mt-3">
                <div className="flex items-center justify-between text-[9.5px] text-muted">
                  <span>Maintenance risk score</span>
                  <span className={`font-bold ${styles.text}`}>{prediction.riskScore}/100</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full ${styles.bar}`} style={{ width: `${prediction.riskScore}%` }} />
                </div>
              </div>
              <p className="mt-3 text-[10px] leading-relaxed text-muted">{prediction.summary}</p>
              <div className="mt-2.5 rounded-lg bg-surface2 p-2.5">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">Suggested preventive action</p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink">{prediction.suggestedAction}</p>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2 text-[9px] text-muted">
                <span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" /> Last service {fromNow(prediction.lastService)}</span>
                <span>Model confidence {prediction.confidence}%</span>
              </div>
            </article>
          )
        })}
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-[9.5px] leading-relaxed text-muted">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
        These risk estimates are advisory indicators based on property metadata and maintenance history. Always rely on a qualified inspection for safety or engineering decisions.
      </p>
    </div>
  )
}
