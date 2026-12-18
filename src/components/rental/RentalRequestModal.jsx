import { useEffect, useState } from 'react'
import { Building2, Calendar, Clock, IndianRupee, MapPin, MessageSquareText, ShieldCheck, UserRound } from 'lucide-react'
import Modal from '../common/Modal'
import Button from '../common/Button'
import { submitRentalRequest } from '../../services/rentalService'
import { notify } from '../common/Toast'

export default function RentalRequestModal({ open, onClose, visit, onSuccess }) {
  const prop = visit?.property_summary || visit?.property || {}
  const owner = visit?.owner_summary || visit?.owner || {}
  const propName = prop.title || 'Rental Property'
  const propAddress =
    prop.address ||
    [prop.locality, prop.city || prop.location?.city, prop.state || prop.location?.state].filter(Boolean).join(', ') ||
    '—'
  const ownerName = owner.name || 'Property Owner'

  const [monthlyRent, setMonthlyRent] = useState('')
  const [securityDeposit, setSecurityDeposit] = useState('')
  const [durationMonths, setDurationMonths] = useState('11')
  const [moveInDate, setMoveInDate] = useState('')
  const [additionalMessage, setAdditionalMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    const nextWeek = new Date()
    nextWeek.setDate(nextWeek.getDate() + 7)
    const defaultRent = prop.monthly_rent ?? prop.monthlyRent ?? ''
    const defaultDep = prop.security_deposit ?? prop.securityDeposit ?? 0
    setMonthlyRent(defaultRent !== '' && defaultRent != null ? String(Math.round(Number(defaultRent))) : '')
    setSecurityDeposit(defaultDep !== '' && defaultDep != null ? String(Math.round(Number(defaultDep))) : '0')
    setDurationMonths('11')
    setMoveInDate(nextWeek.toISOString().slice(0, 10))
    setAdditionalMessage('')
    setError('')
  }, [open, visit])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const rentVal = Number(monthlyRent)
    const depVal = Number(securityDeposit || 0)
    const durVal = Number(durationMonths)

    if (!rentVal || Number.isNaN(rentVal) || rentVal <= 0) {
      setError('Monthly rent must be greater than zero.')
      return
    }
    if (Number.isNaN(depVal) || depVal < 0) {
      setError('Security deposit cannot be negative.')
      return
    }
    if (!durVal || Number.isNaN(durVal) || durVal < 1 || durVal > 120) {
      setError('Rental duration must be between 1 and 120 months.')
      return
    }
    if (!moveInDate) {
      setError('Please select an expected move-in date.')
      return
    }

    setSubmitting(true)
    const res = await submitRentalRequest({
      visitRequestId: visit.id,
      propertyId: prop.id || visit.property_id,
      requestedRent: rentVal,
      securityDeposit: depVal,
      rentalDurationMonths: durVal,
      expectedMoveInDate: moveInDate,
      additionalMessage,
    })
    setSubmitting(false)

    if (res.success) {
      notify.success('Rental request submitted', 'The property owner has been notified and can accept or modify terms.')
      onClose?.()
      onSuccess?.(res.data)
    } else {
      setError(res.message || 'Could not submit rental request.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Proceed with rental"
      description="Confirm your proposed rental terms to submit a formal rental request to the owner."
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2 rounded-xl border border-line bg-surface2 p-3 text-[11px]">
          <div className="flex items-start gap-2">
            <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <div>
              <p className="text-[9.5px] font-semibold uppercase text-muted">Property Name</p>
              <p className="font-semibold text-ink">{propName}</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <div>
              <p className="text-[9.5px] font-semibold uppercase text-muted">Property Address</p>
              <p className="text-ink">{propAddress}</p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <UserRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <div>
              <p className="text-[9.5px] font-semibold uppercase text-muted">Owner Name</p>
              <p className="font-medium text-ink">{ownerName}</p>
            </div>
          </div>
        </div>

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700" role="alert">
            {error}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rr-monthly-rent" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <IndianRupee className="h-3.5 w-3.5 text-accent" /> Monthly Rent (INR) *
            </label>
            <input
              id="rr-monthly-rent"
              type="number"
              min="1"
              step="1"
              required
              className="input"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="rr-security-deposit" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <ShieldCheck className="h-3.5 w-3.5 text-accent" /> Security Deposit (INR) *
            </label>
            <input
              id="rr-security-deposit"
              type="number"
              min="0"
              step="1"
              required
              className="input"
              value={securityDeposit}
              onChange={(e) => setSecurityDeposit(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="rr-duration" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Clock className="h-3.5 w-3.5 text-accent" /> Rental Duration (Months) *
            </label>
            <input
              id="rr-duration"
              type="number"
              min="1"
              max="120"
              required
              className="input"
              value={durationMonths}
              onChange={(e) => setDurationMonths(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="rr-move-in" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <Calendar className="h-3.5 w-3.5 text-accent" /> Expected Move-in Date *
            </label>
            <input
              id="rr-move-in"
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              className="input"
              value={moveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="rr-message" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <MessageSquareText className="h-3.5 w-3.5 text-accent" /> Additional Message
          </label>
          <textarea
            id="rr-message"
            rows={3}
            className="input min-h-[76px] resize-y"
            value={additionalMessage}
            onChange={(e) => setAdditionalMessage(e.target.value)}
            placeholder="Share occupancy details, move-in notes, or questions for the owner..."
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Submit Rental Request
          </Button>
        </div>
      </form>
    </Modal>
  )
}
