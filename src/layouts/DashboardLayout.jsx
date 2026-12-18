import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import Sidebar from '../components/layout/Sidebar'
import Topbar from '../components/layout/Topbar'
import MobileNavigation from '../components/layout/MobileNavigation'
import AIAssistant from '../components/layout/AIAssistant'
import { mobileNavForRole, navForRole } from '../routes/navigation'
import { useAuth } from '../context/AuthContext'

export default function DashboardLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('spm_sidebar_collapsed') === 'true')
  const [mobileOpen, setMobileOpen] = useState(false)
  const role = user?.role
  const hasTenancy = Boolean(user?.activePropertyId)
  const nav = navForRole(role, { hasTenancy })
  const mobileNav = mobileNavForRole(role, { hasTenancy })

  useEffect(() => {
    localStorage.setItem('spm_sidebar_collapsed', String(collapsed))
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-app">
      <Sidebar
        nav={nav}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className={`min-h-screen transition-all duration-300 ${collapsed ? 'lg:pl-[84px]' : 'lg:pl-[264px]'}`}>
        <Topbar onMobileMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1600px] px-4 pb-24 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
      <MobileNavigation items={mobileNav} onMenu={() => setMobileOpen(true)} />
      <AIAssistant />
    </div>
  )
}
