import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Home,
  KeyRound,
  LockKeyhole,
  Mail,
  Tag,
} from 'lucide-react'
import { loginSchema } from '../../validations'
import { useAuth } from '../../context/AuthContext'
import { forgotPassword } from '../../services/authService'
import { wakeBackend } from '../../services/backendHealth'
import Input from '../../components/common/Input'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import { notify } from '../../components/common/Toast'
import { usePageTitle } from '../../hooks'
import BrandLogo from '../../components/common/BrandLogo'
import { motion, useReducedMotion } from 'framer-motion'

export default function Login({ initialForgotOpen = false }) {
  usePageTitle('Sign in')
  const reduceMotion = useReducedMotion()
  const { login, verifyEmail, resendVerification, sessionNotice, clearSessionNotice } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [serverError, setServerError] = useState('')
  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSending, setForgotSending] = useState(false)
  const [forgotError, setForgotError] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [demoLoading, setDemoLoading] = useState('')
  const [wakingServer, setWakingServer] = useState(false)
  const loginInFlightRef = useRef(false)
  const [verifyModal, setVerifyModal] = useState(null)
  const [verifyOtp, setVerifyOtp] = useState('')
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  useEffect(() => {
    wakeBackend()
  }, [])
  useEffect(() => {
    if (initialForgotOpen) {
      setForgotOpen(true)
      setResetSent(false)
    }
  }, [initialForgotOpen])
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: true },
  })

  const finishLogin = (result) => {
    const from = location.state?.from
    const destination = from && from.startsWith('/') ? from : result.data.redirectTo
    notify.success(`Welcome back, ${result.data.user.name.split(' ')[0]}`, 'You are signed in to your Rentora workspace.')
    navigate(destination, { replace: true })
  }

  const submit = async (values) => {
    if (loginInFlightRef.current) return
    loginInFlightRef.current = true
    setServerError('')
    clearSessionNotice()
    try {
      const response = await login(values, { onWaking: setWakingServer })
      if (response.success) finishLogin(response)
      else if (response.code === 'EMAIL_NOT_VERIFIED') {
        setServerError(response.message)
        const resendRes = await resendVerification(values.email)
        setVerifyModal({
          email: values.email,
          password: values.password,
          remember: values.remember,
          devOtp: resendRes.data?.devOtp || '',
        })
        setVerifyOtp('')
      } else {
        setServerError(response.message)
      }
    } finally {
      setWakingServer(false)
      loginInFlightRef.current = false
    }
  }

  const submitVerify = async (event) => {
    event.preventDefault()
    if (!verifyModal || !verifyOtp.trim()) return
    setVerifyingOtp(true)
    const res = await verifyEmail({ email: verifyModal.email, otp: verifyOtp.trim() })
    if (res.success) {
      notify.success('Email verified', 'Signing you in now…')
      const retry = await login({
        email: verifyModal.email,
        password: verifyModal.password,
        remember: verifyModal.remember,
      })
      setVerifyingOtp(false)
      if (retry.success) {
        setVerifyModal(null)
        finishLogin(retry)
      } else {
        setVerifyModal(null)
        setServerError(retry.message)
      }
    } else {
      setVerifyingOtp(false)
      notify.error('Verification failed', res.message)
    }
  }

  const demoAccounts = [
    { label: 'Demo Owner', email: 'owner.demo@rentora.demo', password: 'OwnerDemo@123', icon: Building2 },
    { label: 'Demo Tenant', email: 'tenant.demo@rentora.demo', password: 'TenantDemo@123', icon: KeyRound },
    { label: 'Demo Buyer', email: 'buyer.demo@rentora.demo', password: 'BuyerDemo@123', icon: Tag },
  ]

  const demoLogin = async (account) => {
    if (loginInFlightRef.current) return
    loginInFlightRef.current = true
    setServerError('')
    clearSessionNotice()
    setDemoLoading(account.label)
    try {
      const response = await login(
        { email: account.email, password: account.password, remember: true },
        { onWaking: setWakingServer },
      )
      if (response.success) finishLogin(response)
      else setServerError(response.message)
    } finally {
      setWakingServer(false)
      setDemoLoading('')
      loginInFlightRef.current = false
    }
  }

  const sendReset = async (event) => {
    event?.preventDefault?.()
    setForgotError('')
    if (!forgotEmail.trim() || !/^\S+@\S+\.\S+$/.test(forgotEmail)) {
      setForgotError('Please enter a valid registered email address.')
      return
    }
    setForgotSending(true)
    const response = await forgotPassword(forgotEmail.trim())
    setForgotSending(false)
    if (response.success) {
      const token = response.data?.reset_token
      if (token) {
        setForgotOpen(false)
        navigate(`/reset-password?token=${encodeURIComponent(token)}`)
        return
      }
      setResetSent(true)
      notify.info('Reset request submitted', response.message || 'If the account exists, reset instructions have been sent.')
    } else {
      setResetSent(false)
      setForgotError(response.message || 'Could not process the password reset request.')
    }
  }

  return (
    <motion.div
      className="login-page grid min-h-screen bg-app lg:grid-cols-[0.92fr_1.08fr]"
      initial={reduceMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, ease: 'easeOut' }}
    >
      <aside className="relative hidden overflow-hidden bg-[#081827] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0">
          <img src="/images/villa-night.webp" alt="Luxury modern villa at night" className="h-full w-full object-cover object-center" />
          <div className="absolute inset-0 bg-[#081827]/65" />
        </div>
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <motion.span
              initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.12, ease: 'easeOut' }}
            >
              <BrandLogo className="h-[58px] w-[58px]" />
            </motion.span>
            <span>
              <span className="block font-display text-[26px] font-extrabold leading-tight tracking-[-0.02em]">Rentora</span>
              <span className="mt-1 block text-[10.5px] font-semibold leading-tight tracking-[0.14em] text-slate-400">Smart Property Management</span>
            </span>
          </Link>
        </div>

        <div className="relative max-w-md">
          <h1 className="font-display text-[34px] font-bold leading-[1.15] tracking-[-0.03em]">Welcome to Rentora</h1>
        </div>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-4 py-4 sm:px-8 sm:py-5">
        <motion.div
          className="w-full max-w-[460px]"
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.62, delay: 0.08, ease: 'easeOut' }}
        >
          <div className="mb-4 flex items-center justify-between lg:hidden sm:mb-6">
            <Link to="/" className="flex items-center gap-2">
              <BrandLogo className="h-10 w-10" />
              <span>
                <span className="block font-display text-[20px] font-extrabold leading-tight tracking-tight text-ink">Rentora</span>
                <span className="mt-0.5 block text-[7.5px] font-semibold uppercase tracking-[0.12em] text-muted">Smart Property Management</span>
              </span>
            </Link>
            <Link to="/" className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Home</Link>
          </div>

          <motion.div
            className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-7"
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.58, delay: 0.16, ease: 'easeOut' }}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-[24px] font-bold tracking-tight text-ink">Welcome back</h1>
            <p className="mt-1 text-[12px] text-muted">Sign in to your Rentora workspace.</p>

            {wakingServer ? (
              <div
                className="mt-4 flex items-center gap-2 rounded-lg border border-accent/20 bg-accent-soft/60 px-3 py-2.5 text-[11px] font-medium text-ink"
                role="status"
                aria-live="polite"
              >
                <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-hidden="true" />
                <span>Connecting to Rentora server...</span>
              </div>
            ) : null}

            {(serverError || sessionNotice) ? (
              <div className="mt-4 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-[11px] font-medium text-danger" role="alert">
                {serverError || sessionNotice}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(submit)} className="mt-4 space-y-4 sm:mt-5" noValidate>
              <Input
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                icon={Mail}
                error={errors.email?.message}
                {...register('email')}
              />
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                icon={KeyRound}
                error={errors.password?.message}
                {...register('password')}
              />
              <div className="flex items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-[11.5px] text-muted">
                  <input type="checkbox" className="h-4 w-4 rounded border-line text-accent focus:ring-accent/30" {...register('remember')} />
                  Remember me
                </label>
                <button type="button" onClick={() => { setForgotOpen(true); setResetSent(false); setForgotError('') }} className="text-[11.5px] font-semibold text-accent hover:underline">
                  Forgot password?
                </button>
              </div>
              <Button
                type="submit"
                className="w-full"
                size="lg"
                loading={isSubmitting || wakingServer}
                disabled={isSubmitting || wakingServer || Boolean(demoLoading)}
              >
                {wakingServer ? 'Connecting to Rentora server...' : 'Sign in'} {!wakingServer ? <ArrowRight className="h-4 w-4" /> : null}
              </Button>
            </form>

            <p className="mt-4 text-center text-[11.5px] text-muted">
              New here? <Link to="/register" className="font-semibold text-accent hover:underline">Create an account</Link>
            </p>

            <div className="mt-5">
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <span className="text-[9.5px] font-semibold uppercase tracking-wider text-muted">Demo accounts</span>
                <span className="h-px flex-1 bg-line" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {demoAccounts.map((account) => {
                  const Icon = account.icon
                  return (
                    <button
                      key={account.label}
                      type="button"
                      onClick={() => demoLogin(account)}
                      disabled={isSubmitting || wakingServer || Boolean(demoLoading)}
                      className="flex min-h-14 items-center justify-center gap-1.5 rounded-lg border border-accent/20 bg-accent-soft/40 px-2 text-[9.5px] font-semibold text-accent transition hover:border-accent/40 hover:bg-accent-soft disabled:opacity-60"
                    >
                      {demoLoading === account.label ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border border-accent border-t-transparent" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                      <span>{account.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

          </motion.div>

          <p className="mt-4 text-center text-[9.5px] leading-relaxed text-muted">
            By signing in you agree to Rentora&apos;s workspace terms and privacy policy.
          </p>
        </motion.div>
      </main>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Forgot Password"
        description="Enter your registered email address to verify your account and reset your password."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setForgotOpen(false)} disabled={forgotSending}>Cancel</Button>
            {!resetSent ? <Button onClick={sendReset} loading={forgotSending}>Continue</Button> : <Button onClick={() => setForgotOpen(false)}>Done</Button>}
          </>
        }
      >
        {resetSent ? (
          <div className="text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success-soft text-success"><CheckCircle2 className="h-6 w-6" /></span>
            <p className="mt-3 text-sm font-semibold text-ink">Reset request recorded</p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">If an account exists for that email address, reset instructions have been processed.</p>
          </div>
        ) : (
          <form onSubmit={sendReset} className="space-y-3" noValidate>
            {forgotError ? (
              <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] font-medium text-danger" role="alert">
                {forgotError}
              </div>
            ) : null}
            <Input id="forgot-email" name="forgotEmail" label="Registered Email Address" type="email" value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} placeholder="you@example.com" icon={Mail} required />
            <p className="text-[10px] leading-relaxed text-muted">We will verify your registered email before opening the password reset form.</p>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(verifyModal)}
        onClose={() => setVerifyModal(null)}
        title="Verify your email address"
        description={verifyModal ? `Enter the 6-digit verification code sent to ${verifyModal.email}.` : ''}
        size="sm"
      >
        <form onSubmit={submitVerify} className="space-y-4">
          {verifyModal?.devOtp ? (
            <p className="rounded-lg bg-accent-soft/60 px-3 py-2 text-[10.5px] font-medium text-ink">
              Verification code (local preview): <strong className="tracking-widest text-accent">{verifyModal.devOtp}</strong>
            </p>
          ) : null}
          <Input
            id="login-verify-otp"
            name="otp"
            label="6-digit verification code"
            required
            placeholder="Enter OTP"
            icon={KeyRound}
            value={verifyOtp}
            onChange={(e) => setVerifyOtp(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVerifyModal(null)}>Cancel</Button>
            <Button type="submit" loading={verifyingOtp}>Verify &amp; sign in</Button>
          </div>
        </form>
      </Modal>
    </motion.div>
  )
}
