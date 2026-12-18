import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import { settingsPasswordSchema } from '../../validations'
import { changePassword } from '../../services/authService'
import { useAuth } from '../../context/AuthContext'
import Input from '../common/Input'
import Button from '../common/Button'
import { notify } from '../common/Toast'
import { formatDate } from '../../utils/format'

export default function SecuritySettings() {
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(settingsPasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const submit = async (values) => {
    setSaving(true)
    const response = await changePassword(user.id, values)
    setSaving(false)
    if (response.success) {
      notify.success('Password changed', 'Use the new password the next time you sign in.')
      reset()
    } else {
      notify.error('Password not changed', response.message)
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-success/15 bg-success-soft p-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        <div>
          <p className="text-[11px] font-semibold text-success">Password security</p>
          <p className="mt-0.5 text-[10px] leading-relaxed text-success/90">Passwords are hashed securely on the server. Use a strong, unique password.</p>
        </div>
      </div>
      <form onSubmit={handleSubmit(submit)} className="max-w-lg space-y-4" noValidate>
        <Input label="Current password" type="password" required icon={LockKeyhole} autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
        <Input label="New password" type="password" required icon={KeyRound} autoComplete="new-password" error={errors.newPassword?.message} hint="At least 8 characters with upper and lowercase letters and a number." {...register('newPassword')} />
        <Input label="Confirm new password" type="password" required icon={KeyRound} autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <div className="flex justify-end border-t border-line pt-4">
          <Button type="submit" loading={saving}>Update password</Button>
        </div>
      </form>
      <div className="mt-6 rounded-xl border border-line p-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Current session</p>
        <div className="mt-2 flex flex-col gap-2 text-[10.5px] sm:flex-row sm:items-center sm:justify-between">
          <p className="text-ink">Active web session</p>
          <p className="text-muted">Last active {formatDate(user?.lastActive || new Date())}</p>
        </div>
      </div>
    </div>
  )
}
