import { useRef, useState } from 'react'
import { ImagePlus, Loader2, RefreshCw, Trash2, UploadCloud } from 'lucide-react'
import { prepareImage, formatBytes } from '../../utils/files'
import { notify } from './Toast'

export default function ImageUploader({
  label = 'Image',
  value,
  onChange,
  hint,
  className = '',
  rounded = 'rounded-xl',
  preserveOriginal = false,
  containPreview = false,
  onDimensionWarning,
  accept = 'image/jpeg,image/png,image/webp',
}) {
  const inputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [progress, setProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  const handleFile = async (file) => {
    if (!file) return
    setError('')
    setUploading(true)
    setProgress(12)
    const timer = setInterval(() => setProgress((valueNow) => Math.min(88, valueNow + 11)), 180)
    try {
      let prepared
      if (preserveOriginal) {
        if (!['image/jpeg', 'image/png'].includes(file.type)) {
          throw new Error(`${file.name} is not supported. Use JPG or PNG for the UPI QR code.`)
        }
        const error = (await import('../../utils/files')).validateImage(file)
        if (error) throw new Error(error)
        const [dataUrl] = await Promise.all([
          (await import('../../utils/files')).fileToDataUrl(file),
          new Promise((resolve) => {
            const image = new Image()
            const previewUrl = URL.createObjectURL(file)
            image.onload = () => {
              URL.revokeObjectURL(previewUrl)
              if (image.naturalWidth < 400 || image.naturalHeight < 400) {
                onDimensionWarning?.(
                  `This QR image is ${image.naturalWidth}×${image.naturalHeight}px. Upload a 400×400px or larger image for reliable scanning.`,
                )
              } else {
                onDimensionWarning?.('')
              }
              resolve()
            }
            image.onerror = () => {
              URL.revokeObjectURL(previewUrl)
              resolve()
            }
            image.src = previewUrl
          }),
        ])
        prepared = {
          file,
          dataUrl,
          name: file.name,
          size: file.size,
          originalSize: file.size,
          type: file.type,
        }
      } else {
        prepared = await prepareImage(file)
      }
      clearInterval(timer)
      setProgress(100)
      onChange?.(prepared)
      notify.success(
        'Image ready',
        preserveOriginal
          ? `${prepared.name} preview is ready. Original quality will be preserved.`
          : `${prepared.name} was compressed to ${formatBytes(prepared.size)}.`,
      )
    } catch (err) {
      clearInterval(timer)
      setError(err.message)
      notify.error('Image not accepted', err.message)
    } finally {
      setUploading(false)
      setTimeout(() => setProgress(0), 500)
    }
  }

  return (
    <div className={className}>
      {label ? <p className="label">{label}</p> : null}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(event) => {
          handleFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      {value?.dataUrl || typeof value === 'string' ? (
        <div className={`group relative overflow-hidden border border-line ${rounded}`}>
          <img
            src={value?.dataUrl || value}
            alt="Preview"
            className={`h-40 w-full ${containPreview ? 'bg-white object-contain p-2' : 'object-cover'}`}
            onError={(event) => {
              event.currentTarget.src = '/images/apartment-2.jpg'
            }}
          />
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-950/50 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-[11px] font-semibold text-ink"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Replace
            </button>
            <button
              type="button"
              onClick={() => onChange?.(null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-2 text-[11px] font-semibold text-white"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </button>
          </div>
          {value?.name ? (
            <p className="truncate border-t border-line bg-surface px-3 py-2 text-[10.5px] text-muted">
              {value.name} · {formatBytes(value.size || 0)}
            </p>
          ) : null}
        </div>
      ) : (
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
            handleFile(event.dataTransfer.files?.[0])
          }}
          className={`flex h-40 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 text-center transition ${
            dragOver ? 'border-accent bg-accent-soft' : 'border-line bg-surface2/60 hover:border-accent/40 hover:bg-surface2'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 animate-spin text-accent" />
              <p className="mt-2 text-xs font-medium text-ink">Compressing image…</p>
              <div className="mt-2 h-1.5 w-32 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
              </div>
            </>
          ) : (
            <>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <UploadCloud className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xs font-semibold text-ink">Drop an image or browse</p>
              <p className="mt-1 text-[10.5px] text-muted">JPG, PNG or WEBP · max 5 MB</p>
            </>
          )}
        </button>
      )}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  )
}
