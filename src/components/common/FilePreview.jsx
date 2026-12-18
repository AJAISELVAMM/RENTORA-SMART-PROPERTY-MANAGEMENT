import { ExternalLink, FileText, Image as ImageIcon, Trash2 } from 'lucide-react'
import { formatBytes } from '../../utils/files'

export default function FilePreview({ file, onRemove, onPreview, compact = false }) {
  if (!file) return null
  const isImage = file.mimeType?.startsWith('image/') || file.dataUrl
  return (
    <div className={`flex items-center gap-3 rounded-xl border border-line bg-surface ${compact ? 'p-2' : 'p-3'}`}>
      {isImage && (file.dataUrl || file.url) ? (
        <img src={file.dataUrl || file.url} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
      ) : (
        <span className={`flex shrink-0 items-center justify-center rounded-lg ${compact ? 'h-9 w-9' : 'h-10 w-10'} ${isImage ? 'bg-accent-soft text-accent' : 'bg-danger-soft text-danger'}`}>
          {isImage ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[11.5px] font-semibold text-ink">{file.fileName || file.name}</p>
        <p className="mt-0.5 text-[10px] text-muted">
          {formatBytes(file.fileSize || file.size || 0)}
          {file.visibility ? ` · ${file.visibility}` : ''}
        </p>
      </div>
      {onPreview ? (
        <button type="button" onClick={() => onPreview(file)} className="btn-icon h-8 w-8" aria-label="Preview file">
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      ) : null}
      {onRemove ? (
        <button type="button" onClick={() => onRemove(file)} className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft hover:text-danger" aria-label="Remove file">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  )
}
