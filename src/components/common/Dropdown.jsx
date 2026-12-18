import { useCallback, useState } from 'react'
import { useClickOutside } from '../../hooks'

export default function Dropdown({ trigger, children, align = 'right', className = '', panelClassName = '' }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const ref = useClickOutside(close)

  return (
    <div ref={ref} className={`relative ${className}`}>
      <div onClick={() => setOpen((value) => !value)}>{trigger}</div>
      {open ? (
        <div
          className={`absolute z-50 mt-2 min-w-[180px] overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-xl animate-fade-in ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${panelClassName}`}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}

export function DropdownItem({ children, onClick, icon: Icon, danger = false, ...props }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition ${
        danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-surface2'
      }`}
      {...props}
    >
      {Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  )
}
