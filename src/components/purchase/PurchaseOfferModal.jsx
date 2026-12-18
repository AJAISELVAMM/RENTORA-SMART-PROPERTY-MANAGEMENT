import { useEffect, useState } from 'react'
import { Calendar, IndianRupee, Landmark, MessageSquareText } from 'lucide-react'
import Modal from '../common/Modal'
import Button from '../common/Button'
import { createPurchaseOffer } from '../../services/purchaseService'
import { notify } from '../common/Toast'
import { INR as formatINR } from '../../utils/format'

export default function PurchaseOfferModal({ open, onClose, enquiry, onSuccess }) {
  const defaultPrice = enquiry?.property?.sellingPrice ? String(Math.round(enquiry.property.sellingPrice)) : ''
  const [offeredPrice, setOfferedPrice] = useState(defaultPrice)
  const [paymentMethod, setPaymentMethod] = useState('FULL_PAYMENT')
  const [expectedPurchaseDate, setExpectedPurchaseDate] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setOfferedPrice(enquiry?.property?.sellingPrice ? String(Math.round(enquiry.property.sellingPrice)) : '')
      setPaymentMethod('FULL_PAYMENT')
      const nextMonth = new Date()
      nextMonth.setDate(nextMonth.getDate() + 30)
      setExpectedPurchaseDate(nextMonth.toISOString().slice(0, 10))
      setMessage('')
      setError('')
    }
  }, [open, enquiry])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const priceNum = Number(offeredPrice)
    if (!offeredPrice || Number.isNaN(priceNum) || priceNum <= 0) {
      setError('Offered purchase price must be greater than zero.')
      return
    }
    if (!expectedPurchaseDate) {
      setError('Please select a valid expected purchase date.')
      return
    }
    const parsed = new Date(expectedPurchaseDate)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (Number.isNaN(parsed.getTime()) || parsed < today) {
      setError('Expected purchase date must be today or a future date.')
      return
    }
    setSubmitting(true)
    const res = await createPurchaseOffer({
      enquiryId: enquiry.id,
      offeredPrice: priceNum,
      paymentMethod,
      expectedPurchaseDate,
      message: message.trim() || undefined,
    })
    setSubmitting(false)
    if (res.success) {
      notify.success('Purchase offer submitted', res.message || 'Your purchase offer has been sent to the owner.')
      onClose?.()
      onSuccess?.(res.data)
    } else {
      setError(res.message || 'Could not submit purchase offer.')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Proceed to purchase"
      description={enquiry?.property ? `Submit your formal purchase offer for ${enquiry.property.title}.` : 'Submit a formal purchase offer.'}
      size="md"
    >
      <form onSubmit={submit} className="space-y-4">
        {enquiry?.property ? (
          <div className="rounded-xl border border-line bg-surface2 p-3 text-[11px]">
            <p className="font-semibold text-ink">{enquiry.property.title}</p>
            <p className="mt-0.5 text-muted">
              Listed price: <span className="font-semibold text-ink">{formatINR(enquiry.property.sellingPrice || 0)}</span>
            </p>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="offer-price" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <IndianRupee className="h-3.5 w-3.5 text-accent" /> Offered Purchase Price (INR) *
          </label>
          <input
            id="offer-price"
            type="number"
            min="1"
            step="1"
            required
            className="input"
            value={offeredPrice}
            onChange={(e) => setOfferedPrice(e.target.value)}
            placeholder="e.g. 9500000"
          />
        </div>

        <div>
          <label htmlFor="offer-payment-method" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <Landmark className="h-3.5 w-3.5 text-accent" /> Payment Method *
          </label>
          <select
            id="offer-payment-method"
            className="input"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            required
          >
            <option value="FULL_PAYMENT">Full Payment</option>
            <option value="HOME_LOAN">Home Loan</option>
          </select>
        </div>

        <div>
          <label htmlFor="offer-expected-date" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <Calendar className="h-3.5 w-3.5 text-accent" /> Expected Purchase Date *
          </label>
          <input
            id="offer-expected-date"
            type="date"
            required
            className="input"
            value={expectedPurchaseDate}
            onChange={(e) => setExpectedPurchaseDate(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="offer-message" className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-ink">
            <MessageSquareText className="h-3.5 w-3.5 text-accent" /> Additional Message
          </label>
          <textarea
            id="offer-message"
            rows={3}
            className="input min-h-[80px] resize-y"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share timeline preferences, loan readiness, or terms you would like to discuss..."
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-line pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Submit purchase offer
          </Button>
        </div>
      </form>
    </Modal>
  )
}
