import { Download, Eye, FileText, Lock, ShieldCheck, Trash2 } from 'lucide-react'
import { formatDate } from '../../utils/format'
import { formatBytes } from '../../utils/files'
import Badge, { StatusBadge } from '../common/Badge'
import Tooltip from '../common/Tooltip'

const typeColors = {
  'Rental Agreement': 'bg-accent-soft text-accent',
  'Ownership Proof': 'bg-success-soft text-success',
  'Tenant Documents': 'bg-warning-soft text-warning',
  'Payment Receipts': 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300',
  'Maintenance Bills': 'bg-danger-soft text-danger',
  'Inspection Reports': 'bg-surface2 text-muted',
  Other: 'bg-surface2 text-muted',
}

export default function DocumentCard({ document, onPreview, onDownload, onDelete, compact = false }) {
  if (!document) return null
  return (
    <article className="card card-hover flex flex-col p-4">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${typeColors[document.type] || typeColors.Other}`}>
          <FileText className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-ink">{document.name}</h3>
          <p className="mt-0.5 truncate text-[10px] text-muted">{document.fileName}</p>
        </div>
        <Tooltip label="Private document — not a public property photo" side="left">
          <span className="rounded-md bg-warning-soft p-1.5 text-warning"><Lock className="h-3 w-3" /></span>
        </Tooltip>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Badge tone="neutral">{document.type}</Badge>
        {document.status && document.status !== 'Active' ? <StatusBadge status={document.status} /> : null}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted">
        <span>{formatBytes(document.fileSize)}</span>
        <span>Uploaded {formatDate(document.uploadedAt)}</span>
        {document.expiryDate ? <span>Expires {formatDate(document.expiryDate)}</span> : null}
      </div>
      <p className="mt-2 line-clamp-1 text-[10px] text-muted">{document.property?.title || 'General record'}</p>
      <div className="mt-auto flex items-center justify-between gap-1 border-t border-line pt-3">
        <span className="inline-flex items-center gap-1 text-[9.5px] text-muted"><ShieldCheck className="h-3 w-3" /> Private</span>
        <div className="flex gap-0.5">
          <Tooltip label="Preview document">
            <button type="button" onClick={() => onPreview?.(document)} className="btn-icon h-8 w-8" aria-label="Preview document"><Eye className="h-3.5 w-3.5" /></button>
          </Tooltip>
          <Tooltip label="Download summary">
            <button type="button" onClick={() => onDownload?.(document)} className="btn-icon h-8 w-8" aria-label="Download document"><Download className="h-3.5 w-3.5" /></button>
          </Tooltip>
          {onDelete ? (
            <Tooltip label="Delete record">
              <button type="button" onClick={() => onDelete(document)} className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft hover:text-danger" aria-label="Delete document"><Trash2 className="h-3.5 w-3.5" /></button>
            </Tooltip>
          ) : null}
        </div>
      </div>
      {!compact && document.versions?.length > 1 ? (
        <p className="mt-2 text-[9px] text-muted">Version {document.versions[0]?.version || 1} · {document.versions.length} versions</p>
      ) : null}
    </article>
  )
}
