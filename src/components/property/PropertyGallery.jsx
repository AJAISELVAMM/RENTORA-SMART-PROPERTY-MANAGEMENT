import { useState } from 'react'
import { ChevronLeft, ChevronRight, Expand, ImageOff } from 'lucide-react'
import Modal from '../common/Modal'

export default function PropertyGallery({ images = [], title = 'Property' }) {
  const ordered = [...images].sort((a, b) => {
    if (a.isCover) return -1
    if (b.isCover) return 1
    return (a.order || 0) - (b.order || 0)
  })
  const [active, setActive] = useState(0)
  const [lightbox, setLightbox] = useState(false)
  const current = ordered[active]

  const go = (direction) => {
    setActive((index) => (index + direction + ordered.length) % ordered.length)
  }

  if (!ordered.length) {
    return (
      <div className="flex h-72 flex-col items-center justify-center rounded-2xl border border-line bg-surface2 text-muted">
        <ImageOff className="h-7 w-7" />
        <p className="mt-2 text-sm">No photos available</p>
      </div>
    )
  }

  return (
    <div>
      <div className="group relative overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-900">
        <img
          src={current.url}
          alt={`${title} — ${current.room}`}
          className="h-[280px] w-full object-cover sm:h-[420px]"
          onError={(event) => {
            event.currentTarget.src = '/images/apartment-2.jpg'
          }}
        />
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-slate-950/55 to-transparent p-4">
          <span className="rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-sm">
            {current.room}
          </span>
          <span className="text-[11px] font-medium text-white/90">
            {active + 1} / {ordered.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLightbox(true)}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-lg bg-white/90 text-slate-700 shadow-sm backdrop-blur transition hover:bg-white"
          aria-label="Open full-screen gallery"
        >
          <Expand className="h-4 w-4" />
        </button>
        {ordered.length > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 opacity-0 shadow-sm backdrop-blur transition hover:bg-white group-hover:opacity-100 focus:opacity-100"
              aria-label="Previous photo"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-slate-700 opacity-0 shadow-sm backdrop-blur transition hover:bg-white group-hover:opacity-100 focus:opacity-100"
              aria-label="Next photo"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </div>

      <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1">
        {ordered.map((image, index) => (
          <button
            key={image.id || `${image.url}-${index}`}
            type="button"
            onClick={() => setActive(index)}
            className={`group relative shrink-0 overflow-hidden rounded-xl border-2 transition ${
              active === index ? 'border-accent' : 'border-transparent opacity-80 hover:opacity-100'
            }`}
            aria-label={`View ${image.room} photo`}
            aria-current={active === index}
          >
            <img
              src={image.url}
              alt=""
              loading="lazy"
              className="h-16 w-24 object-cover"
              onError={(event) => {
                event.currentTarget.src = '/images/apartment-2.jpg'
              }}
            />
            <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/55 px-1.5 py-0.5 text-left text-[8.5px] font-medium text-white">
              {image.room}
            </span>
          </button>
        ))}
      </div>

      <Modal open={lightbox} onClose={() => setLightbox(false)} title={`${title} gallery`} description={`${current.room} · ${active + 1} of ${ordered.length}`} size="full">
        <div className="relative flex min-h-[300px] items-center justify-center rounded-xl bg-slate-950/95 p-2">
          <img
            src={current.url}
            alt={`${title} — ${current.room}`}
            className="max-h-[64vh] w-auto max-w-full rounded-lg object-contain"
            onError={(event) => {
              event.currentTarget.src = '/images/apartment-2.jpg'
            }}
          />
          {ordered.length > 1 ? (
            <>
              <button
                type="button"
                onClick={() => go(-1)}
                className="absolute left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
                aria-label="Previous photo"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                className="absolute right-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/25"
                aria-label="Next photo"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          ) : null}
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {ordered.map((image, index) => (
            <button
              key={`${image.url}-${index}`}
              type="button"
              onClick={() => setActive(index)}
              className={`shrink-0 overflow-hidden rounded-lg border-2 ${active === index ? 'border-accent' : 'border-transparent opacity-70'}`}
            >
              <img src={image.url} alt={image.room} className="h-14 w-20 object-cover" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  )
}
