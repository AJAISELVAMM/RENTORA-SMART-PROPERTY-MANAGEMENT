import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Home, Search } from 'lucide-react'
import Button from '../../components/common/Button'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'

export default function NotFound() {
  usePageTitle('Page not found')
  const navigate = useNavigate()
  const { user } = useAuth()
  const dashboard = user?.role === 'admin' ? '/admin/dashboard' : user?.role === 'owner' ? '/owner/dashboard' : '/user/dashboard'

  return (
    <div className="flex min-h-screen items-center justify-center bg-app px-4 py-10">
      <div className="w-full max-w-xl text-center">
        <div className="relative mx-auto mb-6 flex h-28 w-28 items-center justify-center">
          <span className="absolute inset-0 rounded-3xl bg-accent-soft" />
          <span className="absolute inset-4 rounded-2xl border border-accent/15" />
          <span className="relative font-display text-4xl font-extrabold text-accent">404</span>
        </div>
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">Page not found</p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">This page isn’t part of the property tour.</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
          The link may be outdated, or the property or page may no longer be available in this demo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => navigate(-1)} variant="secondary"><ArrowLeft className="h-4 w-4" /> Go back</Button>
          <Button onClick={() => navigate(user ? dashboard : '/')}><Home className="h-4 w-4" /> {user ? 'Go to dashboard' : 'Go home'}</Button>
        </div>
        <div className="mt-8 border-t border-line pt-5">
          <p className="text-[11px] text-muted">Looking for a property? <Link to="/properties" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline">Browse listings <Search className="h-3 w-3" /></Link></p>
        </div>
      </div>
    </div>
  )
}
