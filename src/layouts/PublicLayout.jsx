import { Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import PublicNavbar from '../components/layout/PublicNavbar'
import PublicFooter from '../components/layout/PublicFooter'

export default function PublicLayout() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname, location.hash])

  useEffect(() => {
    document.body.classList.toggle('rentora-home-route', isHome)
    return () => document.body.classList.remove('rentora-home-route')
  }, [isHome])

  return (
    <div className={`flex flex-col bg-app ${isHome ? 'rentora-home-layout h-[100dvh] overflow-hidden' : 'min-h-screen'}`}>
      <PublicNavbar />
      <main className={isHome ? 'min-h-0 flex-1 overflow-hidden' : 'flex-1'}>
        <Outlet />
      </main>
      {!isHome ? <PublicFooter /> : null}
    </div>
  )
}
