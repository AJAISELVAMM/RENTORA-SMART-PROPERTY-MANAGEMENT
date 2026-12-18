import { useRef, useState } from 'react'
import { Camera, FileText, Loader2, RefreshCw, Trash2, UploadCloud } from 'lucide-react'
import { validateAnyDocument, validatePdf, formatBytes } from '../../utils/files'
import { notify } from './Toast'

export default function DocumentUploader({ label = 'Document', value, onChange, hint, className = '', acceptPdf = true }) {
  const inputRef = useRef(null)
  const cameraRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  const process = (file) => {
    if (!file) return
    const validationError = acceptPdf ? validatePdf(file) : validateAnyDocument(file)
    if (validationError) {
      setError(validationError)
      notify.error('File not accepted', validationError)
      return
    }
    setError('')
    setUploading(true)
    setProgress(25)
    setTimeout(() => {
      setProgress(100)
      setUploading(false)
      onChange?.({
        file,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || (file.name?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        uploadedAt: new Date().toISOString(),
      })
      notify.success('File ready', `${file.name} passed validation and is ready to upload.`)
      setTimeout(() => setProgress(0), 400)
    }, 180)
  }

  return (
    <div className={className}>
      {label ? <p className="label">{label}</p> : null}
      <input
        ref={inputRef}
        type="file"
        accept={acceptPdf ? 'application/pdf,.pdf' : 'application/pdf,.pdf,image/jpeg,image/png,image/webp'}
        className="hidden"
        onChange={(event) => {
          process(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {!acceptPdf ? (
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(event) => {
            process(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      ) : null}
      {value?.fileName ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
            <FileText className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{value.fileName}</p>
            <p className="mt-0.5 text-[10.5px] text-muted">{formatBytes(value.fileSize || 0)} · ready to save</p>
          </div>
          <button type="button" onClick={() => inputRef.current?.click()} className="btn-icon h-8 w-8" aria-label="Replace file">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChange?.(null)}
            className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft hover:text-danger"
            aria-label="Remove file"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragOver(false)
              process(event.dataTransfer.files?.[0])
            }}
            className={`flex w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
              dragOver ? 'border-accent bg-accent-soft' : 'border-line bg-surface2/60 hover:border-accent/40'
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin text-accent" />
                <p className="mt-2 text-xs font-medium text-ink">Validating file…</p>
                <div className="mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
                </div>
              </>
            ) : (
              <>
                <UploadCloud className="h-5 w-5 text-accent" />
                <p className="mt-2 text-xs font-semibold text-ink">{acceptPdf ? 'Drop a PDF or browse' : 'Drop a PDF or scanned image (JPG, PNG, WEBP)'}</p>
                <p className="mt-1 text-[10.5px] text-muted">{acceptPdf ? 'PDF · max 10 MB' : 'PDF up to 10 MB · JPG/PNG/WEBP up to 5 MB'}</p>
              </>
            )}
          </button>
          {!acceptPdf ? (
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              className="btn-secondary btn-sm w-full justify-center"
            >
              <Camera className="h-3.5 w-3.5" /> Capture scan with camera
            </button>
          ) : null}
        </div>
      )}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  )
}
