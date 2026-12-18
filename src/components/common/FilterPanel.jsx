import { SlidersHorizontal, X } from 'lucide-react'
import { useState } from 'react'
import Button from './Button'

export default function FilterPanel({ children, activeCount = 0, onClear, title = 'Filters', className = '' }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`card ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 lg:hidden">
        <button
          type="button"
          className="flex items-center gap-2 text-sm font-semibold text-ink"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          <SlidersHorizontal className="h-4 w-4" /> {title}
          {activeCount > 0 ? (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">{activeCount}</span>
          ) : null}
        </button>
        {onClear && activeCount > 0 ? (
          <button type="button" onClick={onClear} className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink">
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        ) : null}
      </div>
      <div className={`${open ? 'block' : 'hidden'} p-4 lg:block`}>{children}</div>
    </div>
  )
}
