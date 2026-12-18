import { useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  RefreshCw,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import { prepareImage, validateImage, formatBytes } from '../../utils/files'
import { notify } from '../common/Toast'

const roomCategories = [
  'Exterior',
  'Living Room',
  'Kitchen',
  'Bedroom 1',
  'Bedroom 2',
  'Bathroom',
  'Balcony',
  'Parking',
  'Garden',
  'Other',
]

const uid = () => `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`

export default function RoomPhotoUploader({
  images = [],
  onChange,
  max = 15,
  categories = roomCategories,
  dropLabel = 'Drop room photos or click to browse',
  categoryLabel = 'Room category',
}) {
  const inputRef = useRef(null)
  const replaceRef = useRef(null)
  const [replaceId, setReplaceId] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  const [queue, setQueue] = useState([])

  const sync = (next) => {
    const ordered = next.map((item, index) => ({ ...item, order: index }))
    const hasCover = ordered.some((item) => item.isCover)
    if (!hasCover && ordered.length) ordered[0].isCover = true
    onChange?.(ordered)
  }

  const handleFiles = async (fileList, existingId = null) => {
    const files = Array.from(fileList || [])
    if (!files.length) return
    const remaining = max - images.length + (existingId ? 1 : 0)
    if (remaining <= 0) {
      notify.error('Photo limit reached', `You can add up to ${max} room photos.`)
      return
    }
    const accepted = files.slice(0, remaining)
    if (files.length > remaining) {
      notify.warning('Some files were skipped', `Only ${remaining} more photo${remaining === 1 ? '' : 's'} can be added.`)
    }
    const queueItems = accepted.map((file) => ({ id: uid(), name: file.name, progress: 6, status: 'compressing' }))
    setQueue((current) => [...current, ...queueItems])

    let working = [...images]
    for (let index = 0; index < accepted.length; index += 1) {
      const file = accepted[index]
      const queueId = queueItems[index].id
      const error = validateImage(file)
      if (error) {
        setQueue((current) => current.map((item) => (item.id === queueId ? { ...item, status: 'error', error } : item)))
        notify.error('Image skipped', error)
        continue
      }
      setQueue((current) => current.map((item) => (item.id === queueId ? { ...item, progress: 26 } : item)))
      try {
        const prepared = await prepareImage(file)
        const uploadFile =
          prepared.file instanceof File
            ? prepared.file
            : new File([prepared.file], prepared.name || file.name || 'photo.jpg', {
                type: prepared.type || file.type || 'image/jpeg',
              })
        setQueue((current) => current.map((item) => (item.id === queueId ? { ...item, progress: 100, status: 'done' } : item)))
        const existingItem = existingId ? working.find((item) => item.id === existingId) : null
        const imageItem = {
          id: uid(),
          url: prepared.dataUrl,
          file: uploadFile,
          room: existingItem?.room || 'Other',
          isCover: existingItem ? Boolean(existingItem.isCover) : working.length === 0,
          order: existingItem ? existingItem.order : working.length,
          size: prepared.size,
          name: prepared.name || file.name,
          visibility: 'public',
        }
        if (existingId) {
          working = working.map((item) => (item.id === existingId ? imageItem : item))
        } else {
          working.push(imageItem)
        }
        sync(working)
      } catch (err) {
        setQueue((current) => current.map((item) => (item.id === queueId ? { ...item, status: 'error', error: err.message } : item)))
        notify.error('Image not accepted', err.message)
      }
    }
    setTimeout(() => {
      setQueue((current) => current.filter((item) => !queueItems.some((queueItem) => queueItem.id === item.id)))
    }, 1400)
    setReplaceId(null)
  }

  const remove = (id) => {
    const next = images.filter((item) => item.id !== id)
    if (next.length && !next.some((item) => item.isCover)) next[0].isCover = true
    sync(next)
  }

  const getSortedImages = (list = images) =>
    [...list].sort((a, b) => (a.isCover ? -1 : b.isCover ? 1 : (a.order || 0) - (b.order || 0)))

  const setCover = (id) => {
    const next = images.map((item) => ({ ...item, isCover: item.id === id }))
    sync(getSortedImages(next))
  }

  const move = (index, direction) => {
    const next = getSortedImages(images)
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    sync(next)
  }

  const updateRoom = (id, room) => {
    if (room === 'Cover Image') {
      const next = images.map((item) =>
        item.id === id ? { ...item, room, isCover: true } : { ...item, isCover: false },
      )
      sync(getSortedImages(next))
      return
    }
    sync(images.map((item) => (item.id === id ? { ...item, room } : item)))
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <input
        ref={replaceRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(event) => {
          handleFiles(event.target.files, replaceId)
          event.target.value = ''
        }}
      />

      <div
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
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
          dragOver ? 'border-accent bg-accent-soft' : 'border-line bg-surface2/50 hover:border-accent/40 hover:bg-surface2'
        }`}
      >
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <UploadCloud className="h-5 w-5" />
        </span>
        <p className="mt-2 text-xs font-semibold text-ink">{dropLabel}</p>
        <p className="mt-1 text-[10.5px] text-muted">
          JPG, PNG, WEBP · max 5 MB each · {images.length}/{max} added · automatic compression
        </p>
      </div>

      {queue.length ? (
        <div className="mt-3 space-y-2">
          {queue.map((item) => (
            <div key={item.id} className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2">
              {item.status === 'done' ? <ImagePlus className="h-4 w-4 text-success" /> : item.status === 'error' ? <Trash2 className="h-4 w-4 text-danger" /> : <Loader2 className="h-4 w-4 animate-spin text-accent" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[10.5px] font-medium text-ink">{item.name}</p>
                {item.error ? <p className="text-[9.5px] text-danger">{item.error}</p> : null}
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full transition-all ${item.status === 'error' ? 'bg-danger' : 'bg-accent'}`} style={{ width: `${item.progress}%` }} />
                </div>
              </div>
              <span className="text-[9.5px] text-muted">{item.status === 'done' ? 'Ready' : item.status === 'error' ? 'Skipped' : 'Working'}</span>
            </div>
          ))}
        </div>
      ) : null}

      {images.length ? (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {getSortedImages(images).map((image, index) => (
              <div key={image.id} className="overflow-hidden rounded-xl border border-line bg-surface">
                <div className="relative">
                  <img
                    src={image.url}
                    alt={image.room || 'Room photo'}
                    className="h-28 w-full object-cover"
                    onError={(event) => {
                      event.currentTarget.src = '/images/apartment-2.jpg'
                    }}
                  />
                  {image.isCover ? (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-amber-400 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-950 shadow-sm">
                      <Star className="h-2.5 w-2.5 fill-current" /> Cover
                    </span>
                  ) : null}
                  <div className="absolute right-1.5 top-1.5 flex gap-1">
                    <button
                      type="button"
                      onClick={() => setCover(image.id)}
                      className={`flex h-6 w-6 items-center justify-center rounded bg-white/90 text-slate-600 shadow-sm hover:text-amber-600 ${image.isCover ? 'text-amber-500' : ''}`}
                      aria-label="Set as cover photo"
                      title="Set as cover photo"
                    >
                      <Star className={`h-3 w-3 ${image.isCover ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceId(image.id)
                        replaceRef.current?.click()
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded bg-white/90 text-slate-600 shadow-sm hover:text-accent"
                      aria-label="Replace photo"
                      title="Replace photo"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(image.id)}
                      className="flex h-6 w-6 items-center justify-center rounded bg-white/90 text-slate-600 shadow-sm hover:text-danger"
                      aria-label="Delete photo"
                      title="Delete photo"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
                <div className="p-2">
                  <label className="sr-only" htmlFor={`room-${image.id}`}>{categoryLabel} for photo {index + 1}</label>
                  <select
                    id={`room-${image.id}`}
                    value={image.room || 'Other'}
                    onChange={(event) => updateRoom(image.id, event.target.value)}
                    className="input h-8 py-1 text-[10.5px]"
                  >
                    {categories.map((room) => <option key={room} value={room}>{room}</option>)}
                    {image.room && !categories.includes(image.room) ? <option value={image.room}>{image.room}</option> : null}
                  </select>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-[9px] text-muted">{image.name ? `${image.name.slice(0, 16)}${image.name.length > 16 ? '…' : ''}` : 'Property photo'}</span>
                    <div className="flex gap-0.5">
                      <button type="button" onClick={() => move(index, -1)} disabled={index === 0} className="btn-icon h-6 w-6 disabled:opacity-30" aria-label="Move photo earlier">
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => move(index, 1)} disabled={index === images.length - 1} className="btn-icon h-6 w-6 disabled:opacity-30" aria-label="Move photo later">
                        <ArrowDown className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
        </div>
      ) : null}
      <p className="mt-3 text-[10px] leading-relaxed text-muted">
        Images are validated and compressed before saving to your listing gallery.
      </p>
    </div>
  )
}
