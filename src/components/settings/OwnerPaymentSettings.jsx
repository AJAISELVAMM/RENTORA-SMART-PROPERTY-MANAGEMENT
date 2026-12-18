import { useEffect, useState } from 'react'
import { Save, Smartphone } from 'lucide-react'
import { getOwnerPaymentProfile, saveOwnerPaymentProfile } from '../../services/paymentService'
import Input from '../common/Input'
import Button from '../common/Button'
import ImageUploader from '../common/ImageUploader'
import LoadingState from '../common/LoadingState'
import { notify } from '../common/Toast'

export default function OwnerPaymentSettings({ ownerId }) {
  const [upiId, setUpiId] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [mobileNumber, setMobileNumber] = useState('')
  const [instructions, setInstructions] = useState('')
  const [acceptedMethods, setAcceptedMethods] = useState(['UPI'])
  const [qrCode, setQrCode] = useState(null)
  const [hadSavedQr, setHadSavedQr] = useState(false)
  const [qrUnavailable, setQrUnavailable] = useState(false)
  const [qrDimensionWarning, setQrDimensionWarning] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const loadPaymentProfile = async (isActive = () => true) => {
    const response = await getOwnerPaymentProfile(ownerId)
    if (!isActive()) return
    if (response.success) {
      setUpiId(response.data.upiId || '')
      setDisplayName(response.data.ownerName || '')
      setMobileNumber(response.data.mobileNumber || '')
      setInstructions(response.data.instructions || '')
      setAcceptedMethods(response.data.acceptedMethods || ['UPI'])
      const hasQr = Boolean(response.data.qrCode)
      setHadSavedQr(Boolean(response.data.hasQr || hasQr))
      setQrUnavailable(Boolean(response.data.qrUnavailable))
      setQrCode(hasQr ? { dataUrl: response.data.qrCode } : null)
    } else notify.error('Could not load payment details', response.message)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    loadPaymentProfile(() => active)
    return () => { active = false }
  }, [ownerId])

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    const response = await saveOwnerPaymentProfile(ownerId, {
      upiId,
      qrCode,
      removeQr: hadSavedQr && qrCode === null,
      displayName,
      mobileNumber,
      instructions,
      acceptedMethods,
    })
    setSaving(false)
    if (response.success) {
      if (response.data?.resolutionWarning) setQrDimensionWarning(response.data.resolutionWarning)
      notify.success('Payment details saved', response.message)
      await loadPaymentProfile()
    } else notify.error('Could not save payment details', response.message)
  }

  if (loading) return <LoadingState message="Loading payment details…" />

  return (
    <form onSubmit={save} className="max-w-2xl space-y-4">
      <div className="flex items-start gap-2 rounded-xl bg-accent-soft/60 p-3">
        <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
        <p className="text-[10px] leading-relaxed text-muted">Share only your UPI ID and QR code. Rentora never asks for or stores a UPI PIN, OTP or banking password. Demo settings are stored in this browser.</p>
      </div>
      <Input label="Registered UPI ID" value={upiId} onChange={(event) => setUpiId(event.target.value)} placeholder="name@bank" hint="Tenants can use this ID to pay through a compatible UPI app." />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input label="Account holder / display name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Owner name" />
        <Input label="Registered mobile number (optional)" value={mobileNumber} onChange={(event) => setMobileNumber(event.target.value)} placeholder="+91 98765 43210" />
      </div>
      <div>
        <label className="label" htmlFor="payment-instructions">Payment instructions</label>
        <textarea id="payment-instructions" className="input min-h-24 resize-y" value={instructions} onChange={(event) => setInstructions(event.target.value)} placeholder="Please verify the property and amount before completing payment." />
      </div>
      <fieldset>
        <legend className="label">Payment methods accepted</legend>
        <div className="flex flex-wrap gap-3">
          {['UPI', 'NEFT', 'RTGS', 'CASH'].map((method) => (
            <label key={method} className="flex items-center gap-2 text-[11px] text-ink">
              <input type="checkbox" checked={acceptedMethods.includes(method)} onChange={(event) => setAcceptedMethods((current) => event.target.checked ? [...current, method] : current.filter((item) => item !== method))} />
              {method}
            </label>
          ))}
        </div>
      </fieldset>
      <ImageUploader
        label="UPI QR code (optional)"
        value={qrCode}
        onChange={(nextVal) => { setQrCode(nextVal); if (nextVal) setQrUnavailable(false) }}
        preserveOriginal
        containPreview
        accept="image/jpeg,image/png"
        onDimensionWarning={setQrDimensionWarning}
        hint="Use the original QR code associated with the UPI ID above. Keep the complete image and white quiet zone."
      />
      {qrUnavailable && !qrCode ? (
        <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-[10.5px] font-medium text-warning">
          Your previously saved UPI QR image is unavailable in cloud storage and needs to be uploaded again.
        </p>
      ) : null}
      {qrDimensionWarning ? (
        <p className="rounded-lg border border-warning/20 bg-warning-soft p-2.5 text-[10px] leading-relaxed text-warning">
          {qrDimensionWarning}
        </p>
      ) : null}
      <div className="flex justify-end"><Button type="submit" loading={saving}><Save className="h-4 w-4" /> Save payment details</Button></div>
    </form>
  )
}
