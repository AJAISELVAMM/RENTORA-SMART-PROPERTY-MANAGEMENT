import { CircleCheck, CircleDashed, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../common/Badge'
import Tooltip from '../common/Tooltip'

export default function AgreementStatus({ agreement, showSignatures = false, compact = false }) {
  if (!agreement) return null
  const ownerSigned = agreement.ownerSignature?.status === 'Signed'
  const tenantSigned = agreement.tenantSignature?.status === 'Signed'
  return (
    <div className={compact ? 'flex flex-wrap items-center gap-2' : 'space-y-2'}>
      <StatusBadge status={agreement.status} />
      {showSignatures ? (
        <div className="flex flex-wrap items-center gap-2">
          <Tooltip label="Owner signature status">
            <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${ownerSigned ? 'text-success' : 'text-muted'}`}>
              {ownerSigned ? <CircleCheck className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
              Owner {ownerSigned ? 'signed' : 'pending'}
            </span>
          </Tooltip>
          <Tooltip label="Tenant signature status">
            <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${tenantSigned ? 'text-success' : 'text-muted'}`}>
              {tenantSigned ? <CircleCheck className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
              Tenant {tenantSigned ? 'signed' : 'pending'}
            </span>
          </Tooltip>
          <Tooltip label="Acceptance is tracked separately from legal signing.">
            <span className={`inline-flex items-center gap-1 text-[10px] font-medium ${agreement.tenantAccepted ? 'text-success' : 'text-muted'}`}>
              <ShieldCheck className="h-3.5 w-3.5" /> {agreement.tenantAccepted ? 'Terms accepted' : 'Acceptance pending'}
            </span>
          </Tooltip>
        </div>
      ) : null}
    </div>
  )
}
