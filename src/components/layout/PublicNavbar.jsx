import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ArrowRight, LayoutDashboard, Menu, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import Avatar from '../common/Avatar'
import Button from '../common/Button'
import BrandLogo from '../common/BrandLogo'

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/properties', label: 'Features' },
  { to: '/about', label: 'How It Works' },
  { to: '/register', label: 'Roles' },
  { to: '/about', label: 'About Us' },
  { to: '/contact', label: 'Contact' },
]

export default function PublicNavbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { user } = useAuth()
  const navigate = useNavigate()
  const dashboard =
    user?.role === 'admin' ? '/admin/dashboard' : user?.role === 'owner' ? '/owner/dashboard' : '/user/dashboard'

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 8)
    handler()
    window.addEventListener('scroll', handler, { passive: true })
    return () => window.removeEventListener('scroll', handler)
  }, [])

  return (
    <header className={`sticky top-0 z-40 shrink-0 border-b transition ${scrolled ? 'border-[#ebe8f5] bg-white/95 shadow-sm backdrop-blur-xl' : 'border-transparent bg-white'}`}>
      <div className="mx-auto flex h-[76px] w-full max-w-[1380px] items-center justify-between gap-4 px-6 lg:px-10">
        <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="Rentora home">
          <BrandLogo className="h-12 w-12" />
          <span>
            <span className="block font-display text-[29px] font-extrabold leading-[0.9] tracking-tight text-[#2f1d9d]">Rentora</span>
            <span className="mt-1 block text-[12px] font-semibold leading-none text-[#344054]">Smart Property Management</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 xl:flex" aria-label="Public navigation">
          {links.map((link) => (
            <NavLink
              key={link.label}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
              `rounded-lg px-3.5 py-2 text-[14px] font-bold transition ${
                isActive ? 'border-b-2 border-[#4c1db5] pb-1 text-[#272038]' : 'text-[#272038] hover:text-[#4c1db5]'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          {user ? (
            <>
              <Link to={dashboard} className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-surface2">
                <Avatar name={user.name} src={user.avatarUrl} size="sm" />
                <span className="text-[12px] font-semibold text-ink">{user.name.split(' ')[0]}</span>
              </Link>
              <Button size="sm" onClick={() => navigate(dashboard)}>
                <LayoutDashboard className="h-3.5 w-3.5" /> Dashboard
              </Button>
            </>
          ) : (
            <>
              <Link to="/login" className="inline-flex h-[44px] items-center justify-center rounded-[10px] border-2 border-[#4c1db5] px-6 text-[13px] font-bold text-[#2f1d9d] transition hover:bg-[#f5f2ff]">Login</Link>
              <button type="button" onClick={() => navigate('/register')} className="inline-flex h-[44px] items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-[#3e1898] to-[#4f16ad] px-6 text-[13px] font-bold text-white shadow-md transition hover:brightness-110">
                Get Started <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="btn-icon xl:hidden"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open ? (
        <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-76px)] overflow-y-auto border-t border-line bg-surface px-4 py-3 xl:hidden">
          <nav className="space-y-1" aria-label="Mobile public navigation">
            {links.map((link) => (
              <NavLink
                key={link.label}
                to={link.to}
                end={link.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface2 hover:text-ink'}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
            {user ? (
              <Button className="col-span-2" onClick={() => { setOpen(false); navigate(dashboard) }}>
                <LayoutDashboard className="h-4 w-4" /> Go to dashboard
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => { setOpen(false); navigate('/login') }}>Sign in</Button>
                <Button onClick={() => { setOpen(false); navigate('/register') }}>Get started</Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  )
}
