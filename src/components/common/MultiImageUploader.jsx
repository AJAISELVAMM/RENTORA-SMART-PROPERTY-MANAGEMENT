import { useRef, useState } from 'react'
import { ImagePlus, Loader2, Trash2, UploadCloud } from 'lucide-react'
import { prepareImage, validateImage } from '../../utils/files'
import { notify } from './Toast'

const uid = () => `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

export default function MultiImageUploader({ value = [], onChange, max = 6, label = 'Photos', hint }) {
  const inputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).slice(0, Math.max(0, max - value.length))
    if (!files.length) {
      notify.warning('No more photos can be added', `This uploader allows up to ${max} photos.`)
      return
    }
    setUploading(true)
    setProgress(15)
    const added = []
    for (const file of files) {
      const error = validateImage(file)
      if (error) {
        notify.error('Photo skipped', error)
        continue
      }
      try {
        const prepared = await prepareImage(file)
        const uploadFile =
          prepared.file instanceof File
            ? prepared.file
            : new File([prepared.file], prepared.name || file.name || 'issue-photo.jpg', {
                type: prepared.type || file.type || 'image/jpeg',
              })
        added.push({
          id: uid(),
          dataUrl: prepared.dataUrl,
          file: uploadFile,
          name: prepared.name || file.name,
          size: prepared.size,
          mimeType: prepared.type || file.type,
        })
        setProgress((current) => Math.min(90, current + 20))
      } catch (err) {
        notify.error('Photo not accepted', err.message)
      }
    }
    setProgress(100)
    if (added.length) {
      onChange?.([...value, ...added])
      notify.success(`${added.length} photo${added.length > 1 ? 's' : ''} added`)
    }
    setUploading(false)
    setTimeout(() => setProgress(0), 450)
  }

  const remove = (id) => onChange?.(value.filter((item) => item.id !== id))

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <p className="label mb-0">{label}</p>
        <span className="text-[10px] text-muted">{value.length}/{max}</span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((image) => (
          <div key={image.id} className="group relative overflow-hidden rounded-lg border border-line">
            <img src={image.dataUrl} alt={image.name} className="h-20 w-full object-cover" />
            <button
              type="button"
              onClick={() => remove(image.id)}
              className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded bg-slate-950/60 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
              aria-label="Remove photo"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ))}
        {value.length < max ? (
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
              handleFiles(event.dataTransfer.files)
            }}
            className={`flex h-20 flex-col items-center justify-center rounded-lg border-2 border-dashed text-center transition ${
              dragOver ? 'border-accent bg-accent-soft' : 'border-line bg-surface2/60 hover:border-accent/40'
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span className="mt-1 text-[9px] text-muted">{progress}%</span>
              </>
            ) : (
              <>
                <ImagePlus className="h-4 w-4 text-muted" />
                <span className="mt-1 text-[9px] font-medium text-muted">Add photo</span>
              </>
            )}
          </button>
        ) : null}
      </div>
      <p className="mt-1.5 text-[10px] leading-relaxed text-muted">
        {hint || 'JPG or PNG · max 5 MB per image · compressed in browser'}
      </p>
    </div>
  )
}
