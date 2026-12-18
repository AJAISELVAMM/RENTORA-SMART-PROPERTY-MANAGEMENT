import { useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSearch, Info, ScanText, Sparkles } from 'lucide-react'
import DocumentUploader from '../common/DocumentUploader'
import Button from '../common/Button'
import { analyzeAgreement } from '../../services/aiService'
import { INR, formatDate } from '../../utils/format'
import { notify } from '../common/Toast'

export default function AgreementAnalyzer() {
  const [file, setFile] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [loading, setLoading] = useState(false)

  const run = async () => {
    if (!file) {
      notify.error('Add an agreement PDF', 'Choose an agreement PDF before running the analysis.')
      return
    }
    setLoading(true)
    const response = await analyzeAgreement({ fileName: file.fileName })
    setLoading(false)
    if (response.success) {
      setAnalysis(response.data)
      notify.success('Analysis ready', 'Review the extracted summary and disclaimer below.')
    }
  }

  return (
    <div>
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent"><ScanText className="h-4 w-4" /></span>
            <div>
              <p className="text-[12px] font-semibold text-ink">Agreement PDF</p>
              <p className="text-[10px] text-muted">Upload a PDF up to 10 MB</p>
            </div>
          </div>
          <DocumentUploader
            value={file}
            onChange={setFile}
            hint="PDF up to 10 MB for structured clause extraction."
          />
          <Button className="mt-3 w-full" onClick={run} loading={loading} disabled={!file}>
            <Sparkles className="h-4 w-4" /> Analyze agreement
          </Button>
          <div className="mt-3 flex gap-2 rounded-lg border border-warning/20 bg-warning-soft p-2.5">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            <p className="text-[9.5px] leading-relaxed text-warning">
              Automated extraction is informational only and does not constitute legal advice.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-surface">
          {!analysis ? (
            <div className="flex h-full min-h-[330px] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"><FileSearch className="h-5 w-5" /></span>
              <p className="mt-3 font-display text-sm font-bold text-ink">Extracted agreement details will appear here</p>
              <p className="mt-1 max-w-sm text-[11px] leading-relaxed text-muted">
                The structured summary includes rent, deposit, dates, notice period, clauses, missing items and notable terms.
              </p>
            </div>
          ) : (
            <div className="max-h-[520px] overflow-y-auto p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-ink">{analysis.fileName}</p>
                  <p className="mt-0.5 text-[9.5px] text-warning">{analysis.analysisLabel}</p>
                </div>
                <span className="rounded-full bg-accent-soft px-2 py-1 text-[9px] font-semibold text-accent">
                  Confidence {analysis.confidence}%
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  ['Monthly rent', INR(analysis.extracted.monthlyRent)],
                  ['Deposit', INR(analysis.extracted.securityDeposit)],
                  ['Start', formatDate(analysis.extracted.startDate)],
                  ['End', formatDate(analysis.extracted.endDate)],
                  ['Notice period', analysis.extracted.noticePeriod],
                  ['Rent due', analysis.extracted.rentDueDay],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg bg-surface2 p-2.5">
                    <p className="text-[9px] uppercase tracking-wide text-muted">{label}</p>
                    <p className="mt-1 text-[11px] font-semibold text-ink">{value}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <h4 className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink"><CheckCircle2 className="h-3.5 w-3.5 text-success" /> Important clauses</h4>
                <ul className="mt-1.5 space-y-1.5">
                  {analysis.importantClauses.map((clause) => (
                    <li key={clause} className="flex gap-1.5 text-[10px] leading-relaxed text-muted"><span className="text-success">•</span>{clause}</li>
                  ))}
                </ul>
              </div>
              <div className="mt-4">
                <h4 className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink"><AlertTriangle className="h-3.5 w-3.5 text-warning" /> Missing information</h4>
                <ul className="mt-1.5 space-y-1.5">
                  {analysis.missingInformation.map((item) => (
                    <li key={item} className="flex gap-1.5 text-[10px] leading-relaxed text-muted"><span className="text-warning">•</span>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="mt-4">
                <h4 className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink"><AlertTriangle className="h-3.5 w-3.5 text-danger" /> Potential unusual terms</h4>
                <ul className="mt-1.5 space-y-1.5">
                  {analysis.unusualTerms.map((item) => (
                    <li key={item} className="flex gap-1.5 text-[10px] leading-relaxed text-muted"><span className="text-danger">•</span>{item}</li>
                  ))}
                </ul>
              </div>
              <p className="mt-4 rounded-lg bg-surface2 p-2.5 text-[9px] leading-relaxed text-muted">{analysis.disclaimer}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
