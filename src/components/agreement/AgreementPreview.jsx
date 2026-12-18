import { Download, FileSignature, Info, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../common/Badge'
import { formatDate, INR } from '../../utils/format'
import Button from '../common/Button'

function Row({ label, value }) {
  return (
    <div className="grid grid-cols-[135px_1fr] gap-3 py-2 text-[11.5px] sm:grid-cols-[170px_1fr]">
      <p className="font-medium text-muted">{label}</p>
      <p className="min-w-0 text-ink">{value || '—'}</p>
    </div>
  )
}

export default function AgreementPreview({ agreement, property, owner, tenant, onDownload, compact = false }) {
  if (!agreement) return null
  const resolvedProperty = property || agreement.property
  const resolvedOwner = owner || agreement.owner
  const resolvedTenant = tenant || agreement.tenant
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <div className="relative border-b border-line bg-surface2/70 px-4 py-4 text-center sm:px-6">
        <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-muted">Rental Agreement Summary</p>
        <h2 className="mt-1.5 font-display text-base font-bold text-ink sm:text-lg">Rental Agreement</h2>
        <p className="mt-1 text-[10.5px] text-muted">{agreement.title}</p>
        <span className="mt-2 inline-block rounded-full border border-warning/20 bg-warning-soft px-2.5 py-1 text-[9px] font-semibold text-warning">
          Not a legally executed document
        </span>
      </div>

      <div className={`${compact ? 'px-4 py-3' : 'px-4 py-4 sm:px-6 sm:py-5'}`}>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-lg bg-surface2/60 p-3">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Owner</p>
            <p className="text-[12.5px] font-semibold text-ink">{resolvedOwner?.name || '—'}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{resolvedOwner?.phone || 'Contact via platform'}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{resolvedOwner?.email || ''}</p>
          </div>
          <div className="rounded-lg bg-surface2/60 p-3">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Tenant</p>
            <p className="text-[12.5px] font-semibold text-ink">{resolvedTenant?.name || '—'}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{resolvedTenant?.phone || '—'}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{resolvedTenant?.email || ''}</p>
          </div>
        </div>

        <div className="mt-4 divide-y divide-line/70">
          <Row label="Unique Agreement ID" value={agreement.agreementNumber || agreement.id} />
          <Row label="Property" value={`${resolvedProperty?.title || ''}${resolvedProperty?.location?.address ? `, ${resolvedProperty.location.address}` : ''}`} />
          <Row label="Monthly rent" value={INR(agreement.monthlyRent)} />
          <Row label="Security deposit" value={INR(agreement.securityDeposit)} />
          {agreement.rentalDurationMonths ? <Row label="Rental duration" value={`${agreement.rentalDurationMonths} months`} /> : null}
          <Row label="Tenancy period" value={`${formatDate(agreement.startDate)} to ${formatDate(agreement.endDate)}`} />
          <Row label="Rent due" value={`${agreement.rentDueDay}th of every month`} />
          <Row label="Payment terms" value={agreement.paymentTerms || 'Monthly rent payable via Owner registered UPI / payment method'} />
          <Row label="Notice period" value={`${agreement.noticePeriod} days`} />
          <Row label="Maintenance" value={`${agreement.maintenanceResponsibility} responsibility`} />
          {agreement.additionalTerms ? <Row label="Other conditions" value={agreement.additionalTerms} /> : null}
          {agreement.documentHash ? <Row label="Document SHA-256" value={agreement.documentHash} /> : null}
        </div>

        <div className="mt-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted">Terms</h3>
          <ol className="mt-2 space-y-2">
            {agreement.terms?.map((term, index) => (
              <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-ink">
                <span className="font-semibold text-muted">{index + 1}.</span>
                <span>{term}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Owner signature</p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink">
                <FileSignature className="h-3.5 w-3.5" />
                {agreement.ownerSignature?.status || 'Pending'}
              </p>
              <span className="text-[9.5px] text-muted">{formatDate(agreement.ownerSignature?.signedAt)}</span>
            </div>
          </div>
          <div className="rounded-lg border border-line p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Tenant signature</p>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink">
                <FileSignature className="h-3.5 w-3.5" />
                {agreement.tenantSignature?.status || 'Pending'}
              </p>
              <span className="text-[9.5px] text-muted">{formatDate(agreement.tenantSignature?.signedAt)}</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2 rounded-lg border border-warning/20 bg-warning-soft p-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="text-[10.5px] font-semibold text-warning">Acceptance and signature are separate</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-warning/90">
              Accepting terms in this interface is separate from signing. Formal execution and registration must follow the applicable legal process.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={agreement.status} />
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
              <ShieldCheck className="h-3.5 w-3.5" /> {agreement.tenantAccepted ? 'Tenant accepted terms' : 'Tenant acceptance pending'}
            </span>
          </div>
          {onDownload ? (
            <Button variant="secondary" size="sm" onClick={() => onDownload(agreement)}>
              <Download className="h-3.5 w-3.5" /> Download PDF
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
