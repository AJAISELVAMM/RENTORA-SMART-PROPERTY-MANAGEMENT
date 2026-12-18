import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Home,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  UserRound,
} from 'lucide-react'
import { registerSchema } from '../../validations'
import { useAuth } from '../../context/AuthContext'
import Input from '../../components/common/Input'
import Button from '../../components/common/Button'
import Modal from '../../components/common/Modal'
import { notify } from '../../components/common/Toast'
import { usePageTitle } from '../../hooks'
import BrandLogo from '../../components/common/BrandLogo'

const roles = [
  { value: 'tenant', label: 'Tenant', icon: KeyRound, text: 'Manage your rental, payments, documents and maintenance.' },
  { value: 'buyer', label: 'Buyer', icon: Home, text: 'Discover, save and enquire about properties for sale.' },
  { value: 'owner', label: 'Owner', icon: Building2, text: 'List properties and manage rentals, tenants and income.' },
]

export default function Register() {
  usePageTitle('Create your account')
  const { register: registerUser, verifyEmail, resendVerification, login } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const initialRole = ['tenant', 'buyer', 'owner'].includes(params.get('role')) ? params.get('role') : 'tenant'
  const [serverError, setServerError] = useState('')
  const [termsOpen, setTermsOpen] = useState(false)
  const [verifyState, setVerifyState] = useState(null)
  const [otpInput, setOtpInput] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      role: initialRole,
      terms: false,
    },
  })

  const role = watch('role')
  const password = watch('password') || ''
  const strength = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /\d/.test(password),
  ].filter(Boolean).length
  const strengthLabel = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'][strength]

  const submit = async (values) => {
    setServerError('')
    const response = await registerUser(values)
    if (response.success) {
      if (response.data?.requiresVerification) {
        setVerifyState({
          email: values.email,
          password: values.password,
          devOtp: response.data?.devOtp || '',
        })
        setOtpInput('')
        notify.success('Account created', 'Enter the 6-digit verification code to verify your email.')
      } else {
        const loginRes = await login({ email: values.email, password: values.password, remember: true })
        notify.success('Account created', 'Your Rentora account is ready.')
        if (loginRes.success) {
          navigate(loginRes.data.redirectTo, { replace: true })
        } else {
          navigate('/login', { replace: true })
        }
      }
    } else {
      setServerError(response.message)
    }
  }

  const handleVerifyOtp = async (event) => {
    event.preventDefault()
    if (!otpInput.trim()) {
      setServerError('Enter the 6-digit verification code.')
      return
    }
    setServerError('')
    setVerifying(true)
    const verifyRes = await verifyEmail({ email: verifyState.email, otp: otpInput.trim() })
    if (verifyRes.success) {
      notify.success('Email verified', 'Your account is now verified.')
      const loginRes = await login({ email: verifyState.email, password: verifyState.password, remember: true })
      setVerifying(false)
      if (loginRes.success) {
        navigate(loginRes.data.redirectTo, { replace: true })
      } else {
        navigate('/login', { replace: true })
      }
    } else {
      setVerifying(false)
      setServerError(verifyRes.message)
    }
  }

  const handleResend = async () => {
    if (!verifyState?.email) return
    setResending(true)
    const res = await resendVerification(verifyState.email)
    setResending(false)
    if (res.success) {
      setVerifyState((prev) => ({ ...prev, devOtp: res.data?.devOtp || prev.devOtp }))
      notify.info('Verification code sent', 'Check your inbox for a fresh verification code.')
    } else {
      setServerError(res.message)
    }
  }

  return (
    <div
      className="relative min-h-screen overflow-y-auto bg-cover bg-center"
      style={{ backgroundImage: "url('/images/villa-night.webp')" }}
    >
      <div className="absolute inset-0 bg-[#081827]/65" />
      <header className="relative z-10 px-4 sm:px-8">
        <div className="mx-auto flex h-[82px] max-w-[1160px] items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandLogo className="h-12 w-12" />
            <span className="text-white">
              <span className="block font-display text-xl font-extrabold">Rentora</span>
              <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-300">Smart Property Management</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/" className="hidden items-center gap-1 text-[11px] text-white/80 hover:text-white sm:inline-flex"><ArrowLeft className="h-3.5 w-3.5" /> Back home</Link>
            <Link to="/login" className="text-[11.5px] font-semibold text-white hover:underline">Sign in</Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex min-h-[calc(100vh-82px)] items-center justify-center px-4 pb-8 sm:px-6">
        <div className="w-full max-w-[620px] rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-[22px] font-bold tracking-tight text-ink">Create your account</h1>
                <p className="mt-1 text-[11.5px] text-muted">Choose your account type to get the right workspace.</p>
              </div>
            </div>

            {serverError ? (
              <div className="mt-4 rounded-lg border border-danger/20 bg-danger-soft px-3 py-2.5 text-[11px] font-medium text-danger" role="alert">{serverError}</div>
            ) : null}

            {verifyState ? (
              <form key="verify-form" onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                <div className="rounded-xl border border-accent/20 bg-accent-soft/50 p-3.5 text-[11px] text-ink">
                  <p className="font-semibold text-accent">Verify your email address</p>
                  <p className="mt-1 text-muted">
                    We sent a 6-digit verification code to <strong className="text-ink">{verifyState.email}</strong>. Verify your account before signing in.
                  </p>
                  {verifyState.devOtp ? (
                    <p className="mt-2 rounded-lg bg-surface px-2.5 py-1.5 text-[10.5px] font-medium text-ink">
                      Verification code (local email preview): <strong className="tracking-widest text-accent">{verifyState.devOtp}</strong>
                    </p>
                  ) : null}
                </div>
                <Input
                  id="register-verify-otp"
                  name="otp"
                  label="Verification code"
                  required
                  placeholder="Enter 6-digit OTP"
                  icon={LockKeyhole}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={handleResend} loading={resending}>
                    Resend code
                  </Button>
                  <Button type="submit" size="lg" loading={verifying}>
                    Verify &amp; continue <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            ) : (
            <form key="register-form" onSubmit={handleSubmit(submit)} className="mt-5 space-y-4" noValidate>
              <fieldset>
                <legend className="label">Account type <span className="text-danger">*</span></legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {roles.map((item) => {
                    const Icon = item.icon
                    const active = role === item.value
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => setValue('role', item.value, { shouldValidate: true })}
                        className={`relative rounded-xl border p-3 text-left transition ${
                          active ? 'border-accent bg-accent-soft ring-1 ring-accent/20' : 'border-line bg-app hover:border-accent/30'
                        }`}
                        aria-pressed={active}
                      >
                        {active ? <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white"><Check className="h-2.5 w-2.5" /></span> : null}
                        <Icon className={`h-4 w-4 ${active ? 'text-accent' : 'text-muted'}`} />
                        <span className="mt-2 block text-[10.5px] font-semibold text-ink">{item.label}</span>
                        <span className="mt-0.5 hidden text-[8.5px] leading-snug text-muted sm:block">{item.text}</span>
                      </button>
                    )
                  })}
                </div>
                {errors.role ? <p className="field-error">{errors.role.message}</p> : null}
              </fieldset>

              <Input label="Full name" required placeholder="Your full name" icon={UserRound} error={errors.name?.message} autoComplete="name" {...register('name')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Email address" type="email" required placeholder="you@example.com" icon={Mail} error={errors.email?.message} autoComplete="email" {...register('email')} />
                <Input label="Phone number" type="tel" required placeholder="98765 43210" icon={Phone} error={errors.phone?.message} autoComplete="tel" {...register('phone')} />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Password" type="password" required placeholder="Create a password" icon={KeyRound} error={errors.password?.message} autoComplete="new-password" {...register('password')} />
                <Input label="Confirm password" type="password" required placeholder="Repeat password" icon={KeyRound} error={errors.confirmPassword?.message} autoComplete="new-password" {...register('confirmPassword')} />
              </div>

              {password ? (
                <div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((level) => (
                      <span key={level} className={`h-1 flex-1 rounded-full ${strength >= level ? (strength >= 3 ? 'bg-success' : 'bg-warning') : 'bg-line'}`} />
                    ))}
                  </div>
                  <p className="mt-1 text-[9.5px] text-muted">Password strength: <span className={strength >= 3 ? 'font-semibold text-success' : 'font-semibold text-warning'}>{strengthLabel}</span>. Use 8+ characters with upper/lowercase letters and a number.</p>
                </div>
              ) : null}

              <div>
                <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-relaxed text-muted">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 rounded border-line text-accent focus:ring-accent/30" {...register('terms')} />
                  <span>I agree to the <button type="button" onClick={() => setTermsOpen(true)} className="font-semibold text-accent hover:underline">terms and privacy notice</button>.</span>
                </label>
                {errors.terms ? <p className="field-error">{errors.terms.message}</p> : null}
              </div>

              <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
                Create free account <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
            )}

            <p className="mt-4 text-center text-[11.5px] text-muted">
              Already have an account? <Link to="/login" className="font-semibold text-accent hover:underline">Sign in</Link>
            </p>
        </div>
      </main>

      <Modal
        open={termsOpen}
        onClose={() => setTermsOpen(false)}
        title="Terms & privacy notice"
        description="Summary of Rentora workspace policies and data handling."
        size="md"
        footer={<Button onClick={() => setTermsOpen(false)}>Understood</Button>}
      >
        <div className="space-y-3 text-[11.5px] leading-relaxed text-muted">
          <p><strong className="text-ink">Workspace usage.</strong> Rentora provides tools to browse listings, manage rental workflows, and organize property records.</p>
          <p><strong className="text-ink">Payments &amp; verification.</strong> Payment references and proofs are submitted for manual owner verification; no direct bank transfers are processed automatically.</p>
          <p><strong className="text-ink">Agreements.</strong> Agreement workflows support structured drafting and review before formal registration or execution.</p>
          <p><strong className="text-ink">Account data.</strong> Account details are stored through the Rentora backend with role-scoped access control.</p>
          <p><strong className="text-ink">AI insights.</strong> AI-assisted tools provide advisory estimates and should be reviewed alongside qualified inspection.</p>
        </div>
      </Modal>
    </div>
  )
}
