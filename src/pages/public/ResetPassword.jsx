import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, KeyRound, LockKeyhole } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { resetPassword } from '../../services/authService'
import Input from '../../components/common/Input'
import Button from '../../components/common/Button'
import { notify } from '../../components/common/Toast'
import BrandLogo from '../../components/common/BrandLogo'
import { usePageTitle } from '../../hooks'

const schema = z.object({
  password: z.string()
    .min(8, 'Use at least 8 characters.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/\d/, 'Include a number.'),
  confirmPassword: z.string(),
}).refine((values) => values.password === values.confirmPassword, {
  message: 'Passwords do not match.',
  path: ['confirmPassword'],
})

export default function ResetPassword() {
  usePageTitle('Reset password')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')
  const token = params.get('token') || ''
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const submit = async (values) => {
    setServerError('')
    if (!token) {
      setServerError('This reset link is missing a token.')
      return
    }
    const response = await resetPassword({ token, password: values.password, confirmPassword: values.confirmPassword })
    if (response.success) {
      notify.success('Password reset successful', 'Password reset successful. Please login with your new password.')
      navigate('/login', { replace: true })
    } else {
      setServerError(response.message)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-app px-4 py-8">
      <div className="w-full max-w-[460px] rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandLogo className="h-11 w-11" />
          <span className="font-display text-lg font-extrabold text-ink">Rentora</span>
        </Link>
        <div className="mt-6 flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-display text-[24px] font-bold text-ink">Choose a new password</h1>
        <p className="mt-1 text-[12px] text-muted">Enter a strong password for your Rentora account.</p>
        {!token ? (
          <div className="mt-4 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-[11px] font-medium text-danger" role="alert">
            Missing password reset token. Please use the Reset Password button from your email or request a new link.
          </div>
        ) : serverError ? (
          <div className="mt-4 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-[11px] font-medium text-danger" role="alert">
            {serverError}
          </div>
        ) : null}
        <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4" noValidate>
          <Input label="New password" type="password" required placeholder="Create a strong password" icon={KeyRound} error={errors.password?.message} autoComplete="new-password" {...register('password')} />
          <Input label="Confirm new password" type="password" required placeholder="Repeat the password" icon={KeyRound} error={errors.confirmPassword?.message} autoComplete="new-password" {...register('confirmPassword')} />
          <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Reset password</Button>
        </form>
        <Link to="/login" className="mt-5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-accent hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </div>
    </main>
  )
}
