import { useNavigate } from 'react-router-dom'
import { ArrowLeft, LayoutDashboard, ShieldAlert } from 'lucide-react'
import Button from '../../components/common/Button'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'

export default function Unauthorized() {
  usePageTitle('Access restricted')
  const navigate = useNavigate()
  const { user } = useAuth()
  const dashboard = user?.role === 'admin' ? '/admin/dashboard' : user?.role === 'owner' ? '/owner/dashboard' : '/user/dashboard'

  return (
    <div className="flex min-h-screen items-center justify-center bg-app px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 text-center shadow-card sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-soft text-danger">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <p className="mt-5 text-[10px] font-bold uppercase tracking-[0.18em] text-danger">Access restricted</p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink">This area belongs to a different role.</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">
          Role-based routing prevents accounts from opening another role’s workspace by entering a URL directly. You are
          signed in as a <span className="font-semibold capitalize text-ink">{user?.role || 'guest'}</span>.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={() => navigate(-1)}><ArrowLeft className="h-4 w-4" /> Go back</Button>
          <Button onClick={() => navigate(user ? dashboard : '/login')}><LayoutDashboard className="h-4 w-4" /> {user ? 'Open my dashboard' : 'Sign in'}</Button>
        </div>
        <p className="mt-5 border-t border-line pt-4 text-[10px] leading-relaxed text-muted">
          Need a different role? Sign out and sign in with the matching account.
        </p>
      </div>
    </div>
  )
}
