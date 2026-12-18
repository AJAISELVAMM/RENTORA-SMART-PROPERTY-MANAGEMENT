import { initials, avatarColor } from '../../utils/format'

const sizes = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-8 w-8 text-[11px]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
  '2xl': 'h-24 w-24 text-2xl',
}

export default function Avatar({ name = '', src, size = 'md', className = '', ring = false }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white ${
        sizes[size] || sizes.md
      } ${ring ? 'ring-2 ring-surface ring-offset-2 ring-offset-line' : ''} ${className}`}
      style={{ backgroundColor: src ? '#e2e8f0' : avatarColor(name) }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : initials(name)}
    </span>
  )
}
