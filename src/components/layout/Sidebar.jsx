import { NavLink, useNavigate } from 'react-router-dom'
import {
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  X,
  ShieldCheck,
  Sparkles,
  ChevronRight,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { roleMeta } from '../../routes/navigation'
import Avatar from '../common/Avatar'
import Tooltip from '../common/Tooltip'
import { notify } from '../common/Toast'
import BrandLogo from '../common/BrandLogo'

function Brand({ collapsed = false }) {
  return (
    <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
      <BrandLogo className={collapsed ? 'h-11 w-11' : 'h-10 w-10'} />
      {!collapsed ? (
        <span className="min-w-0">
          <span className="block truncate font-display text-[14px] font-bold leading-tight tracking-tight text-white">
            Rentora
          </span>
          <span className="block text-[10px] font-medium uppercase tracking-[0.16em] text-slate-400">Smart Property Management</span>
        </span>
      ) : null}
    </div>
  )
}

function NavLabel({ collapsed, children }) {
  if (collapsed) return null
  return <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{children}</p>
}

export default function Sidebar({ nav, collapsed, onToggleCollapse, mobileOpen, onMobileClose }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const meta = roleMeta[user?.role] || roleMeta.tenant

  const handleLogout = async () => {
    await logout()
    notify.success('Signed out', 'Your session has been cleared.')
    navigate('/')
  }

  return (
    <>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden" onClick={onMobileClose} aria-hidden="true" />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[282px] flex-col border-r border-white/5 bg-[#081827] shadow-sidebar transition-all duration-300 lg:translate-x-0 ${
          collapsed ? 'lg:w-[84px]' : 'lg:w-[264px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Main navigation"
      >
        <div className={`flex h-[68px] shrink-0 items-center border-b border-white/[0.07] ${collapsed ? 'justify-center px-3' : 'justify-between px-5'}`}>
          <Brand collapsed={collapsed} />
          <button
            type="button"
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={onMobileClose}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!collapsed ? (
          <div className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.035] px-3 py-2.5">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="text-[11px] font-medium text-slate-300">Rentora workspace</span>
            <span className="ml-auto rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
              Live
            </span>
          </div>
        ) : (
          <div className="mx-auto mt-4 h-2 w-2 rounded-full bg-emerald-400" title="Rentora workspace" />
        )}

        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <NavLabel collapsed={collapsed}>Workspace</NavLabel>
          <nav className="space-y-1" aria-label={`${user?.role || ''} pages`}>
            {nav.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={Boolean(item.exact)}
                  onClick={onMobileClose}
                  className={({ isActive }) =>
                    `nav-link relative ${isActive ? 'nav-link-active' : ''} ${collapsed ? 'justify-center px-0' : ''}`
                  }
                >
                  {({ isActive }) => (
                    <>
                      {collapsed ? (
                        <Tooltip label={item.label} side="right">
                          <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-blue-300' : ''}`} />
                        </Tooltip>
                      ) : (
                        <>
                          <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-blue-300' : 'text-slate-400'}`} />
                          <span className="truncate">{item.label}</span>
                          {isActive ? <ChevronRight className="ml-auto h-3.5 w-3.5 text-slate-500" /> : null}
                        </>
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </nav>

          {!collapsed ? (
            <div className="mt-6 overflow-hidden rounded-xl border border-blue-400/15 bg-gradient-to-br from-blue-500/10 to-indigo-500/[0.04] p-3.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-300">
                <Sparkles className="h-3.5 w-3.5" /> Smart insights
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                AI-assisted insights help anticipate maintenance needs and organize property records.
              </p>
              <NavLink
                to={user?.role === 'owner' ? '/owner/maintenance?view=ai' : user?.role === 'admin' ? '/admin/analytics' : '/user/discover'}
                onClick={onMobileClose}
                className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300 hover:text-white"
              >
                Explore <ChevronRight className="h-3 w-3" />
              </NavLink>
            </div>
          ) : null}
        </div>

        <div className={`shrink-0 border-t border-white/[0.07] p-3 ${collapsed ? 'space-y-2' : ''}`}>
          {collapsed ? (
            <Tooltip label={`${user?.name} · ${meta.label}`} side="right">
              <div className="flex justify-center py-1.5">
                <Avatar name={user?.name} src={user?.avatarUrl} size="sm" />
              </div>
            </Tooltip>
          ) : (
            <NavLink
              to={`/${user?.role === 'admin' ? 'admin' : user?.role === 'owner' ? 'owner' : 'user'}/settings`}
              onClick={onMobileClose}
              className="mb-2 flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-white/[0.06]"
            >
              <Avatar name={user?.name} src={user?.avatarUrl} size="md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-white">{user?.name}</span>
                <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-slate-400">
                  <ShieldCheck className="h-3 w-3" style={{ color: meta.color }} /> {meta.label}
                </span>
              </span>
            </NavLink>
          )}
          <div className={`flex ${collapsed ? 'flex-col items-center gap-1' : 'items-center gap-1'}`}>
            <Tooltip label="Sign out" side={collapsed ? 'right' : 'top'}>
              <button
                type="button"
                onClick={handleLogout}
                className={`flex flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-300 ${
                  collapsed ? 'justify-center' : 'w-full'
                }`}
              >
                <LogOut className="h-4 w-4" /> {!collapsed ? 'Sign out' : null}
              </button>
            </Tooltip>
            <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="top">
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.06] hover:text-white lg:block"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
              </button>
            </Tooltip>
          </div>
        </div>
      </aside>
    </>
  )
}
