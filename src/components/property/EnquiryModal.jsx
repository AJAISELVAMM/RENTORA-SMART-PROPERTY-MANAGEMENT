import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays, Clock3, Info, MapPin, MessageSquare, Minus, Plus, Users } from 'lucide-react'
import Modal from '../common/Modal'
import Button from '../common/Button'
import Textarea from '../common/Textarea'
import Input from '../common/Input'
import Select from '../common/Select'
import { enquirySchema } from '../../validations'
import { createEnquiry } from '../../services/enquiryService'
import { schedulePropertyVisit } from '../../services/visitService'
import { notify } from '../common/Toast'
import { priceLabel } from '../../utils/format'

export default function EnquiryModal({ open, onClose, property, user, onSubmitted, intent = 'enquiry' }) {
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('10:30')
  const [visitMessage, setVisitMessage] = useState('')
  const [visitError, setVisitError] = useState('')
  const [visitSubmitting, setVisitSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(enquirySchema),
    defaultValues: { message: '', preferredDate: '', adultCount: 1, childCount: 0, occupancyType: 'Family', expectedMoveInDate: '', additionalRequirements: '' },
  })

  useEffect(() => {
    if (!open) return
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    setVisitDate(tomorrow.toISOString().slice(0, 10))
    setVisitTime('10:30')
    setVisitMessage('')
    setVisitError('')
    reset({
      message: '',
      preferredDate: '',
      adultCount: 1,
      childCount: 0,
      occupancyType: 'Family',
      expectedMoveInDate: '',
      additionalRequirements: '',
    })
  }, [open, intent, reset])

  const submitVisit = async (event) => {
    event.preventDefault()
    setVisitError('')
    if (!visitDate) {
      setVisitError('Please select a preferred visit date.')
      return
    }
    if (!visitTime) {
      setVisitError('Please select a preferred visit time.')
      return
    }
    setVisitSubmitting(true)
    const response = await schedulePropertyVisit({
      propertyId: property.id,
      preferredVisitDate: visitDate,
      preferredVisitTime: visitTime,
      message: visitMessage,
    })
    setVisitSubmitting(false)
    if (response.success) {
      notify.success('Visit request submitted', 'Visit Status: PENDING. The owner will review and respond soon.')
      onClose()
      onSubmitted?.(response.data)
    } else {
      setVisitError(response.message || 'Could not submit visit request.')
    }
  }

  const adultCount = Number(watch('adultCount') || 0)
  const childCount = Number(watch('childCount') || 0)
  const totalMembers = adultCount + childCount
  const isRentEnquiry = property?.purpose === 'Rent' || (property?.purpose === 'Sale & Rent' && (user?.role || '').toLowerCase() === 'tenant')

  const submit = async (values) => {
    if (isRentEnquiry && adultCount < 1) {
      notify.error('At least one adult is required')
      return
    }
    if (isRentEnquiry && property.maximumOccupancy && totalMembers > property.maximumOccupancy) {
      notify.error('Occupancy limit exceeded', `This property allows up to ${property.maximumOccupancy} members.`)
      return
    }
    const response = await createEnquiry(user.id, {
      propertyId: property.id,
      message: values.message,
      preferredDate: values.preferredDate,
      ...(isRentEnquiry ? {
        adultCount,
        childCount,
        occupancyType: values.occupancyType,
        expectedMoveInDate: values.expectedMoveInDate,
        additionalRequirements: values.additionalRequirements,
      } : {}),
    })
    if (response.success) {
      notify.success('Enquiry sent', 'The owner can now see your enquiry and rental details.')
      reset()
      onClose()
      onSubmitted?.(response.data)
    } else {
      notify.error('Could not send enquiry', response.message)
    }
  }

  if (!property) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={intent === 'visit' ? 'Request a property visit' : isRentEnquiry ? 'Send a rental enquiry' : 'Enquire about this property'}
      description={intent === 'visit' ? 'Share a preferred date and the owner can confirm the visit from their dashboard.' : 'Your name and contact details will be shared with the owner for this enquiry.'}
      size="md"
    >
      <div className="mb-4 flex items-center gap-3 rounded-xl bg-surface2 p-3">
        <img
          src={property.coverImage || property.images?.[0]?.url || '/images/apartment-2.jpg'}
          alt=""
          className="h-14 w-20 rounded-lg object-cover"
        />
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold text-ink">{property.title}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-muted"><MapPin className="h-3 w-3" /> {property.location.city}</p>
          <p className="mt-0.5 text-[10.5px] font-semibold text-accent">{priceLabel(property, user?.role)}</p>
        </div>
      </div>

      {intent === 'visit' ? (
        <form onSubmit={submitVisit} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line px-3 py-2">
              <p className="text-[9px] uppercase tracking-wide text-muted">From</p>
              <p className="mt-0.5 text-[11.5px] font-medium text-ink">{user?.name}</p>
              <p className="mt-0.5 text-[10px] text-muted">{user?.email}</p>
            </div>
            <div className="rounded-lg border border-line px-3 py-2">
              <p className="text-[9px] uppercase tracking-wide text-muted">Contact</p>
              <p className="mt-0.5 text-[11.5px] font-medium text-ink">{user?.phone}</p>
              <p className="mt-0.5 text-[10px] text-muted">Shared only with the owner</p>
            </div>
          </div>

          {visitError ? (
            <div className="rounded-lg border border-danger/20 bg-danger-soft px-3 py-2 text-[11px] font-medium text-danger" role="alert">
              {visitError}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              id="preferred-visit-date"
              name="preferredVisitDate"
              label="Preferred Visit Date"
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              icon={CalendarDays}
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
            />
            <Input
              id="preferred-visit-time"
              name="preferredVisitTime"
              label="Preferred Visit Time"
              type="time"
              required
              icon={Clock3}
              value={visitTime}
              onChange={(e) => setVisitTime(e.target.value)}
            />
          </div>

          <Textarea
            label="Additional Message (Optional)"
            rows={3}
            placeholder="Any timing preferences or questions for your property visit..."
            value={visitMessage}
            onChange={(e) => setVisitMessage(e.target.value)}
          />

          <div className="flex items-start gap-2 rounded-lg bg-accent-soft/60 p-3">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
            <p className="text-[10px] leading-relaxed text-muted">
              Your visit request will be created with status PENDING. The owner can Accept, Reject, or Propose a Reschedule.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" type="button" onClick={onClose} disabled={visitSubmitting}>Cancel</Button>
            <Button type="submit" loading={visitSubmitting}><CalendarDays className="h-4 w-4" /> Submit Request</Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-line px-3 py-2">
            <p className="text-[9px] uppercase tracking-wide text-muted">From</p>
            <p className="mt-0.5 text-[11.5px] font-medium text-ink">{user?.name}</p>
            <p className="mt-0.5 text-[10px] text-muted">{user?.email}</p>
          </div>
          <div className="rounded-lg border border-line px-3 py-2">
            <p className="text-[9px] uppercase tracking-wide text-muted">Contact</p>
            <p className="mt-0.5 text-[11.5px] font-medium text-ink">{user?.phone}</p>
            <p className="mt-0.5 text-[10px] text-muted">Shared only with the owner</p>
          </div>
        </div>
        {isRentEnquiry ? (
          <section className="rounded-xl border border-line p-3.5">
            <div className="flex items-start gap-2">
              <Users className="mt-0.5 h-4 w-4 text-accent" />
              <div>
                <h3 className="text-[11.5px] font-semibold text-ink">How many members will be staying in this property?</h3>
                {property.maximumOccupancy ? <p className="mt-0.5 text-[9.5px] text-muted">Maximum occupancy: {property.maximumOccupancy} members</p> : null}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[
                ['adultCount', 'Adults (18+)'],
                ['childCount', 'Children (under 18)'],
              ].map(([field, label]) => {
                const count = field === 'adultCount' ? adultCount : childCount
                const minimum = field === 'adultCount' ? 1 : 0
                return (
                  <div key={field} className="rounded-lg border border-line px-3 py-2">
                    <p className="text-[9.5px] text-muted">{label}</p>
                    <div className="mt-1 flex items-center justify-between">
                      <button type="button" aria-label={`Decrease ${label}`} disabled={count <= minimum} onClick={() => setValue(field, count - 1, { shouldValidate: true })} className="flex h-7 w-7 items-center justify-center rounded-full border border-line text-ink disabled:opacity-40"><Minus className="h-3 w-3" /></button>
                      <span className="text-[13px] font-semibold text-ink">{count}</span>
                      <button type="button" aria-label={`Increase ${label}`} onClick={() => setValue(field, count + 1, { shouldValidate: true })} className="flex h-7 w-7 items-center justify-center rounded-full border border-line text-ink"><Plus className="h-3 w-3" /></button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex items-center justify-between rounded-lg bg-accent-soft/60 px-3 py-2 text-[10px]">
              <span className="text-muted">Total members</span><strong className="text-accent">{totalMembers}</strong>
            </div>
            {property.maximumOccupancy && totalMembers > property.maximumOccupancy ? <p className="mt-2 text-[9.5px] font-medium text-danger" role="alert">This request exceeds the maximum occupancy of {property.maximumOccupancy}.</p> : null}
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Select label="Occupancy type" options={['Family', 'Bachelors', 'Working Professionals', 'Students', 'Other']} {...register('occupancyType')} />
              <Input label="Expected move-in date" type="date" {...register('expectedMoveInDate')} />
            </div>
            <Textarea className="mt-3" label="Additional requirements (optional)" rows={2} placeholder="Parking, accessibility or other requirements" {...register('additionalRequirements')} />
          </section>
        ) : null}
        <Textarea
          label="Your message"
          required
          rows={4}
          placeholder="Mention questions about the property or whether you would like to schedule a visit."
          error={errors.message?.message}
          {...register('message')}
        />
        <Input
          label="Preferred visit date (optional)"
          type="date"
          error={errors.preferredDate?.message}
          icon={CalendarDays}
          {...register('preferredDate')}
        />
        <div className="flex items-start gap-2 rounded-lg bg-accent-soft/60 p-3">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="text-[10px] leading-relaxed text-muted">
            The owner will see this enquiry in their dashboard and can confirm your visit schedule directly.
          </p>
        </div>
        {isRentEnquiry ? (
          <div className="rounded-xl border border-line p-3">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Review your rental details</p>
            <p className="mt-1.5 text-[10px] font-medium text-ink">{adultCount} adults · {childCount} children · {totalMembers} total members · {watch('occupancyType')}</p>
            <p className="mt-1 text-[9px] text-muted">Move-in: {watch('expectedMoveInDate') || 'Not specified'}</p>
            {watch('additionalRequirements') ? <p className="mt-1 text-[9px] text-muted">Requirements: {watch('additionalRequirements')}</p> : null}
          </div>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}><MessageSquare className="h-4 w-4" /> {intent === 'visit' ? 'Request visit' : 'Send enquiry'}</Button>
        </div>
      </form>
      )}
    </Modal>
  )
}
