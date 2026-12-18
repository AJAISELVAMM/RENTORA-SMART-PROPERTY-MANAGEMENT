import { NavLink } from 'react-router-dom'
import { Menu } from 'lucide-react'

export default function MobileNavigation({ items = [], onMenu }) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      aria-label="Mobile navigation"
    >
      <div className="grid h-[62px] grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={Boolean(item.exact)}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 px-1 text-[9.5px] font-medium transition ${
                  isActive ? 'text-accent' : 'text-muted'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-9 items-center justify-center rounded-lg transition ${
                      isActive ? 'bg-accent-soft' : ''
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="max-w-full truncate">{item.label.split(' ')[0]}</span>
                </>
              )}
            </NavLink>
          )
        })}
        <button
          type="button"
          onClick={onMenu}
          className="flex flex-col items-center justify-center gap-1 px-1 text-[9.5px] font-medium text-muted"
          aria-label="More navigation"
        >
          <span className="flex h-7 w-9 items-center justify-center rounded-lg">
            <Menu className="h-[18px] w-[18px]" />
          </span>
          <span>More</span>
        </button>
      </div>
    </nav>
  )
}
