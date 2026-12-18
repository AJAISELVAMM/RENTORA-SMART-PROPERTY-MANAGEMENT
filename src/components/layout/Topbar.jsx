import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronDown, CircleHelp, LogOut, Menu, Moon, Search, Settings, Sun, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import Avatar from '../common/Avatar'
import Dropdown, { DropdownItem } from '../common/Dropdown'
import NotificationBell from '../notifications/NotificationBell'
import GlobalSearch from './GlobalSearch'
import { roleMeta } from '../../routes/navigation'
import { notify } from '../common/Toast'
import BrandLogo from '../common/BrandLogo'

export default function Topbar({ onMobileMenu }) {
  const { user, logout } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const meta = roleMeta[user?.role] || roleMeta.tenant
  const settingsPath = `/${user?.role === 'admin' ? 'admin' : user?.role === 'owner' ? 'owner' : 'user'}/settings`

  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const handleLogout = async () => {
    await logout()
    notify.success('Signed out', 'Your session has been cleared.')
    navigate('/')
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-xl">
        <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onMobileMenu}
            className="btn-icon lg:hidden"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/" className="flex items-center gap-2 lg:hidden" aria-label="Rentora home">
            <BrandLogo className="h-9 w-9" />
            <span className="whitespace-nowrap font-display text-[13px] font-bold text-ink">Rentora</span>
          </Link>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="hidden h-9 w-full max-w-[330px] items-center gap-2 rounded-xl border border-line bg-surface2/70 px-3 text-left text-[12.5px] text-muted transition hover:border-accent/30 hover:bg-surface2 md:flex"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1">Search workspace…</span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[9.5px] font-semibold text-muted">⌘ K</kbd>
          </button>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <button type="button" onClick={() => setSearchOpen(true)} className="btn-icon md:hidden" aria-label="Search workspace">
              <Search className="h-[18px] w-[18px]" />
            </button>
            <span className="mr-1 hidden items-center gap-1.5 rounded-full border border-line bg-surface2 px-2.5 py-1 text-[10px] font-semibold text-muted lg:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-success" />
              Active session
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-icon"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Light theme' : 'Dark theme'}
            >
              {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <NotificationBell />
            <span className="mx-1 hidden h-6 w-px bg-line sm:block" />

            <Dropdown
              trigger={
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-xl p-1.5 text-left transition hover:bg-surface2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  aria-label="Open account menu"
                >
                  <Avatar name={user?.name} src={user?.avatarUrl} size="sm" />
                  <span className="hidden min-w-0 sm:block">
                    <span className="block max-w-[120px] truncate text-[12px] font-semibold leading-tight text-ink">
                      {user?.name}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-muted">{meta.label}</span>
                  </span>
                  <ChevronDown className="hidden h-3.5 w-3.5 text-muted sm:block" />
                </button>
              }
              panelClassName="w-[230px]"
            >
              <div className="border-b border-line px-3 pb-2.5 pt-1.5">
                <p className="truncate text-[12.5px] font-semibold text-ink">{user?.name}</p>
                <p className="mt-0.5 truncate text-[10.5px] text-muted">{user?.email}</p>
                <span className="mt-1.5 inline-flex rounded-full bg-accent-soft px-2 py-0.5 text-[9.5px] font-semibold text-accent">
                  {meta.label}
                </span>
              </div>
              <div className="mt-1">
                <DropdownItem icon={UserRound} onClick={() => navigate(settingsPath)}>
                  Profile & settings
                </DropdownItem>
                <DropdownItem icon={Settings} onClick={() => navigate(settingsPath)}>
                  Preferences
                </DropdownItem>
                <DropdownItem icon={CircleHelp} onClick={() => navigate('/contact')}>
                  Help & support
                </DropdownItem>
              </div>
              <div className="mt-1 border-t border-line pt-1">
                <DropdownItem icon={LogOut} danger onClick={handleLogout}>
                  Sign out
                </DropdownItem>
              </div>
            </Dropdown>
          </div>
        </div>
      </header>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  )
}
