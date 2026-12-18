import { fail, ok } from './api'
import apiClient from './http'
import { API_BASE_URL } from './apiConfig'

export const PURCHASE_STATUS_LABELS = {
  VISIT_ACCEPTED: 'Visit Accepted',
  PURCHASE_REQUESTED: 'Purchase Requested',
  OFFER_UNDER_REVIEW: 'Offer Under Review',
  NEGOTIATION: 'Negotiation',
  OFFER_ACCEPTED: 'Offer Accepted',
  TERMS_CONFIRMED: 'Terms Confirmed',
  AGREEMENT_DRAFT: 'Agreement Draft',
  PENDING_BUYER_REVIEW: 'Pending Buyer Review',
  PENDING_BUYER_SIGNATURE: 'Pending Buyer Signature',
  PENDING_OWNER_SIGNATURE: 'Pending Owner Signature',
  SIGNED: 'Signed',
  ADVANCE_PENDING: 'Advance Pending',
  PENDING_VERIFICATION: 'Pending Verification',
  ADVANCE_VERIFIED: 'Advance Verified',
  BALANCE_PENDING: 'Balance Pending',
  PAYMENT_COMPLETED: 'Payment Completed',
  REGISTRATION_PENDING: 'Registration Pending',
  REGISTRATION_SCHEDULED: 'Registration Scheduled',
  REGISTRATION_IN_PROGRESS: 'Registration In Progress',
  REGISTERED: 'Registered',
  POSSESSION_PENDING: 'Possession Pending',
  TRANSACTION_COMPLETED: 'Transaction Completed',
  OFFER_REJECTED: 'Offer Rejected',
  AGREEMENT_REJECTED: 'Agreement Rejected',
  PAYMENT_REJECTED: 'Payment Rejected',
  TRANSACTION_CANCELLED: 'Transaction Cancelled',
}

export function formatPurchaseStatus(status) {
  return PURCHASE_STATUS_LABELS[status] || String(status || '').replace(/_/g, ' ')
}

export async function listPurchases() {
  try {
    const res = await apiClient.get('/purchases')
    if (res?.success) return ok(res.data || [], res.message)
    return fail(res?.message || 'Could not load purchases.')
  } catch (error) {
    return fail(error.message || 'Could not load purchases.', error.code)
  }
}

export async function getPurchase(id) {
  try {
    const res = await apiClient.get(`/purchases/${id}`)
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Purchase record not found.')
  } catch (error) {
    return fail(error.message || 'Could not load purchase record.', error.code)
  }
}

export async function createPurchaseOffer(payload) {
  try {
    const res = await apiClient.post('/purchases', {
      enquiry_id: payload.enquiryId,
      offered_price: Number(payload.offeredPrice),
      payment_method: payload.paymentMethod,
      expected_purchase_date: payload.expectedPurchaseDate,
      message: payload.message || null,
    })
    if (res?.success) return ok(res.data, res.message || 'Purchase offer submitted.')
    return fail(res?.message || 'Could not submit purchase offer.')
  } catch (error) {
    return fail(error.message || 'Could not submit purchase offer.', error.code)
  }
}

export async function decideOffer(purchaseId, { action, counterPrice, message }) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/offer-decision`, {
      action,
      counter_price: counterPrice ? Number(counterPrice) : null,
      message: message || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not update offer.')
  } catch (error) {
    return fail(error.message || 'Could not update offer.', error.code)
  }
}

export async function submitNegotiation(purchaseId, { proposedPrice, message, acceptCurrent = false }) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/negotiate`, {
      proposed_price: proposedPrice ? Number(proposedPrice) : null,
      message: message || null,
      accept_current: Boolean(acceptCurrent),
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not record negotiation.')
  } catch (error) {
    return fail(error.message || 'Could not record negotiation.', error.code)
  }
}

export async function submitPurchaseTerms(purchaseId, payload) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/terms`, {
      final_price: Number(payload.finalPrice),
      advance_amount: Number(payload.advanceAmount || 0),
      payment_method: payload.paymentMethod,
      payment_schedule: payload.paymentSchedule,
      expected_registration_date: payload.expectedRegistrationDate,
      expected_possession_date: payload.expectedPossessionDate,
      additional_terms: payload.additionalTerms || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not save purchase terms.')
  } catch (error) {
    return fail(error.message || 'Could not save purchase terms.', error.code)
  }
}

export async function confirmPurchaseTerms(purchaseId, termsId) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/terms/${termsId}/confirm`)
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not confirm terms.')
  } catch (error) {
    return fail(error.message || 'Could not confirm terms.', error.code)
  }
}

export async function generateSaleAgreement(purchaseId, payload = {}) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/agreement/generate`, {
      change_notes: payload.changeNotes || null,
      cancellation_refund: payload.cancellationRefund || null,
      dispute_resolution: payload.disputeResolution || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not generate sale agreement.')
  } catch (error) {
    return fail(error.message || 'Could not generate sale agreement.', error.code)
  }
}

export async function reviewSaleAgreement(purchaseId, { action, notes = '' }) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/agreement/review`, {
      action,
      notes: notes || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not record agreement review.')
  } catch (error) {
    return fail(error.message || 'Could not record agreement review.', error.code)
  }
}

export async function signPurchaseAgreement(purchaseId, signaturePng) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/agreement/sign`, {
      signature_png: signaturePng,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not submit signature.')
  } catch (error) {
    return fail(error.message || 'Could not submit signature.', error.code)
  }
}

export async function submitPurchasePayment(purchaseId, payload) {
  try {
    const form = new FormData()
    form.append('payment_stage', payload.paymentStage)
    form.append('amount', String(payload.amount))
    form.append('payment_method', payload.paymentMethod)
    form.append('utr_reference', payload.utrReference)
    form.append('payment_date', payload.paymentDate)
    if (payload.loanBankName) form.append('loan_bank_name', payload.loanBankName)
    if (payload.loanApplicationStatus) form.append('loan_application_status', payload.loanApplicationStatus)
    if (payload.loanDisbursedAmount !== undefined && payload.loanDisbursedAmount !== '') {
      form.append('loan_disbursed_amount', String(payload.loanDisbursedAmount))
    }
    form.append('screenshot', payload.screenshotFile)
    const res = await apiClient.post(`/purchases/${purchaseId}/payments`, form)
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not submit payment.')
  } catch (error) {
    return fail(error.message || 'Could not submit payment.', error.code)
  }
}

export async function verifyPurchasePayment(purchaseId, payId, { action, remarks = '' }) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/payments/${payId}/verify`, {
      action,
      remarks: remarks || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not verify payment.')
  } catch (error) {
    return fail(error.message || 'Could not verify payment.', error.code)
  }
}

export async function updateLoanTracking(purchaseId, payId, payload) {
  try {
    const res = await apiClient.put(`/purchases/${purchaseId}/payments/${payId}/loan`, {
      loan_bank_name: payload.loanBankName,
      loan_application_status: payload.loanApplicationStatus,
      loan_disbursed_amount: payload.loanDisbursedAmount ? Number(payload.loanDisbursedAmount) : null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not update loan details.')
  } catch (error) {
    return fail(error.message || 'Could not update loan details.', error.code)
  }
}

export async function updateRegistrationDetails(purchaseId, payload) {
  try {
    const res = await apiClient.put(`/purchases/${purchaseId}/registration`, {
      sale_deed_status: payload.saleDeedStatus,
      appointment_date: payload.appointmentDate || null,
      registration_status: payload.registrationStatus,
      registration_office: payload.registrationOffice || null,
      registration_reference_number: payload.registrationReferenceNumber || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not update registration.')
  } catch (error) {
    return fail(error.message || 'Could not update registration.', error.code)
  }
}

export async function uploadRegistrationProof(purchaseId, file) {
  try {
    const form = new FormData()
    form.append('file', file)
    const res = await apiClient.post(`/purchases/${purchaseId}/registration/proof`, form)
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not upload registration proof.')
  } catch (error) {
    return fail(error.message || 'Could not upload registration proof.', error.code)
  }
}

export async function confirmPropertyHandover(purchaseId, { handoverDate, remarks }) {
  try {
    const res = await apiClient.post(`/purchases/${purchaseId}/handover/confirm`, {
      handover_date: handoverDate || null,
      remarks: remarks || null,
    })
    if (res?.success) return ok(res.data, res.message)
    return fail(res?.message || 'Could not confirm handover.')
  } catch (error) {
    return fail(error.message || 'Could not confirm handover.', error.code)
  }
}

export async function fetchAuthorizedBlobUrl(apiPath) {
  const token = localStorage.getItem('rentora_access_token')
  const baseUrl = API_BASE_URL.replace(/\/$/, '')
  let normalized = String(apiPath || '').startsWith('/') ? String(apiPath) : `/${apiPath}`
  if (normalized.startsWith('/api/v1/')) {
    normalized = normalized.slice('/api/v1'.length)
  }
  const res = await fetch(`${baseUrl}${normalized}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.detail || err?.message || 'Could not download protected file')
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}
