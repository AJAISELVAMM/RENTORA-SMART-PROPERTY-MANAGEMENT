import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Loader2, Mail, MapPin, Navigation, Phone, Save, Trash2, UserRound } from 'lucide-react'
import { profileSchema } from '../../validations'
import { useAuth } from '../../context/AuthContext'
import Avatar from '../common/Avatar'
import Input from '../common/Input'
import Textarea from '../common/Textarea'
import Button from '../common/Button'
import LocationAutocomplete from '../common/LocationAutocomplete'
import { validateImage } from '../../utils/files'
import { notify } from '../common/Toast'

export default function ProfileSettings() {
  const { user, updateProfile, uploadAvatar, removeAvatar } = useAuth()
  const inputRef = useRef(null)
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [processing, setProcessing] = useState(false)
  const [saving, setSaving] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      email: user?.email || '',
      phone: (user?.phone || '').replace(/\s/g, ''),
      address: user?.address || '',
      city: user?.city || '',
      landmark: user?.landmark || '',
      bio: user?.bio || '',
    },
  })

  useEffect(() => {
    reset({
      name: user?.name || '',
      email: user?.email || '',
      phone: (user?.phone || '').replace(/\s/g, ''),
      address: user?.address || '',
      city: user?.city || '',
      landmark: user?.landmark || '',
      bio: user?.bio || '',
    })
    setAvatarUrl(user?.avatarUrl || '')
  }, [user, reset])

  const addressValue = watch('address')
  const landmarkValue = watch('landmark')

  const chooseAvatar = async (file) => {
    if (!file) return
    const validationError = validateImage(file)
    if (validationError) {
      notify.error('Could not use this photo', validationError)
      return
    }
    setProcessing(true)
    const response = await uploadAvatar(file)
    setProcessing(false)
    if (response.success) {
      setAvatarUrl(response.data?.avatarUrl || '')
      notify.success('Profile photo saved', 'Your profile image has been uploaded and saved.')
    } else {
      notify.error('Could not save photo', response.message)
    }
  }

  const handleRemoveAvatar = async () => {
    if (!avatarUrl) return
    setProcessing(true)
    const response = await removeAvatar()
    setProcessing(false)
    if (response.success) {
      setAvatarUrl('')
      notify.success('Profile photo removed', 'Your profile photo was removed from your account.')
    } else {
      notify.error('Could not remove photo', response.message)
    }
  }

  const submit = async (values) => {
    setSaving(true)
    const response = await updateProfile({ ...values, avatarUrl })
    setSaving(false)
    if (response.success) {
      notify.success('Profile saved', 'Your profile details have been saved.')
    } else {
      notify.error('Profile is not saved', response.message)
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative">
          <Avatar name={user?.name} src={avatarUrl} size="2xl" />
          {processing ? (
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-slate-950/50">
              <Loader2 className="h-5 w-5 animate-spin text-white" />
            </span>
          ) : null}
        </div>
        <div>
          <p className="text-[12px] font-semibold text-ink">Profile picture</p>
          <p className="mt-0.5 text-[10px] text-muted">JPG, PNG or WEBP · max 5 MB · saved to persistent storage.</p>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              chooseAvatar(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={() => inputRef.current?.click()} disabled={processing}>
              <Camera className="h-3.5 w-3.5" /> {avatarUrl ? 'Replace photo' : 'Upload photo'}
            </Button>
            {avatarUrl ? (
              <Button type="button" variant="ghost" size="sm" onClick={handleRemoveAvatar} disabled={processing}>
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Full name" required icon={UserRound} error={errors.name?.message} {...register('name')} />
        <Input
          label="Email address"
          type="email"
          icon={Mail}
          error={errors.email?.message}
          readOnly={String(user?.email || '').endsWith('@rentora.demo')}
          hint={String(user?.email || '').endsWith('@rentora.demo') ? 'Demo workspace email is fixed.' : undefined}
          {...register('email')}
        />
        <Input label="Phone number" required icon={Phone} error={errors.phone?.message} placeholder="9876543210" {...register('phone')} />
        <Input label="City" required icon={MapPin} error={errors.city?.message} placeholder="Coimbatore" {...register('city')} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <LocationAutocomplete
          label="Address / locality"
          value={addressValue || ''}
          placeholder="Search street, area, city or pincode…"
          error={errors.address?.message}
          onChange={(val) => setValue('address', val, { shouldDirty: true, shouldValidate: true })}
          onSelect={(loc) => {
            setValue('address', loc.address || loc.displayName, { shouldDirty: true, shouldValidate: true })
            if (loc.city) setValue('city', loc.city, { shouldDirty: true, shouldValidate: true })
            if (loc.landmark) setValue('landmark', loc.landmark, { shouldDirty: true, shouldValidate: true })
          }}
        />
        <LocationAutocomplete
          label="Landmark"
          value={landmarkValue || ''}
          placeholder="Search nearby landmark…"
          error={errors.landmark?.message}
          onChange={(val) => setValue('landmark', val, { shouldDirty: true, shouldValidate: true })}
          onSelect={(loc) => {
            setValue('landmark', loc.landmark || loc.locality || loc.displayName, { shouldDirty: true, shouldValidate: true })
            if (loc.city && !watch('city')) setValue('city', loc.city, { shouldDirty: true, shouldValidate: true })
          }}
        />
      </div>

      <Textarea label="Short bio" rows={3} error={errors.bio?.message} placeholder="A short description of your role or property interests." {...register('bio')} />
      <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-[9.5px] text-muted">Changes are saved directly to your Rentora profile.</p>
        <Button type="submit" loading={saving}>
          <Save className="h-4 w-4" /> Save profile
        </Button>
      </div>
    </form>
  )
}
