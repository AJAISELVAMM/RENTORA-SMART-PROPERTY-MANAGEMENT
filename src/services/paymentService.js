import { delay, fail, getDb, ok } from './api'
import { nextId, writeDb } from '../utils/storage'
import apiClient, { fetchAuthorizedBlobUrl } from './http'

const PAYMENT_STATUS_FROM_BACKEND = {
  PAID: 'Paid',
  VERIFIED: 'Paid',
  PENDING: 'Pending',
  VERIFICATION_PENDING: 'Verification Pending',
  OVERDUE: 'Overdue',
  REJECTED: 'Rejected',
}

function mapBackendPayment(p) {
  const periodLabel =
    p.billing_month_label ||
    (p.due_date
      ? new Date(p.due_date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
      : p.payment_purpose || 'Monthly Rent')
  return {
    id: p.id,
    rentalContractId: p.rental_contract_id,
    rentalAgreementId: p.rental_agreement_id || null,
    billingRecordId: p.billing_record_id || null,
    billingPeriod: p.billing_period || '',
    propertyId: p.property_id,
    ownerId: p.owner_id,
    tenantId: p.tenant_id,
    buyerId: p.buyer_id,
    type: p.payment_type === 'SALE' ? 'Sale' : 'Rent',
    period: periodLabel,
    amount: Number(p.amount || 0),
    monthlyRent: p.monthly_rent != null ? Number(p.monthly_rent) : null,
    lateFee: Number(p.late_fee || 0),
    dueDate: p.due_date || p.payment_date || '',
    paymentDate: p.payment_date || '',
    method: p.payment_method || 'UPI',
    transactionRef: p.transaction_reference || p.payment_reference || '',
    status: PAYMENT_STATUS_FROM_BACKEND[String(p.payment_status || '').toUpperCase()] || p.payment_status || 'Pending',
    verificationStatus: p.verification_status || '',
    receiptNumber: p.receipt_number || '',
    receiptPdfUrl: p.receipt_pdf_url || '',
    submittedAt: p.created_at || '',
    verifiedBy: p.verified_by || '',
    verifiedAt: p.verified_at || '',
    rejectionReason: p.rejection_reason || '',
    hasProof: Boolean(p.has_proof),
    proofUrl: p.proof_url || '',
    createdAt: p.created_at || '',
    property: p.property_summary
      ? {
          id: p.property_summary.id,
          title: p.property_summary.title,
          location: { city: p.property_summary.city || '', address: p.property_summary.address || '' },
          type: p.property_summary.type || '',
        }
      : null,
    tenant: p.tenant_summary || null,
    owner: p.owner_summary || null,
    buyer: p.buyer_summary || null,
  }
}

function enrich(db, payment) {
  const property = db.properties.find((item) => item.id === payment.propertyId)
  return {
    ...payment,
    property: property ? { id: property.id, title: property.title, location: property.location, type: property.type } : null,
    tenant: db.users.find((user) => user.id === payment.tenantId) || null,
    owner: db.users.find((user) => user.id === payment.ownerId) || null,
    buyer: db.users.find((user) => user.id === payment.buyerId) || null,
  }
}

export async function listPayments({ ownerId, tenantId, buyerId, status = 'all', method = 'all', search = '', sort = 'newest' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const endpoint = ownerId
        ? '/payments/owner-payments'
        : buyerId
          ? '/payments/buyer/history'
          : tenantId
            ? '/payments/my-payments'
            : '/payments'
      const response = await apiClient.get(endpoint)
      if (response?.success) {
        let items = (response.data || []).map(mapBackendPayment)
        if (status !== 'all') items = items.filter((item) => item.status === status)
        if (method !== 'all') items = items.filter((item) => item.method === method)
        if (search) {
          const q = search.toLowerCase()
          items = items.filter((item) =>
            [item.period, item.transactionRef, item.status, item.method, item.property?.title]
              .join(' ')
              .toLowerCase()
              .includes(q),
          )
        }
        const sorters = {
          newest: (a, b) => new Date(b.dueDate) - new Date(a.dueDate),
          oldest: (a, b) => new Date(a.dueDate) - new Date(b.dueDate),
          amount: (a, b) => b.amount - a.amount,
        }
        items.sort(sorters[sort] || sorters.newest)
        return ok(items, `${items.length} payment records loaded.`)
      }
    } catch {
      return ok([], 'Could not load payments.')
    }
  }
  await delay()
  const db = getDb()
  let items = [...db.payments]
  if (ownerId) items = items.filter((item) => item.ownerId === ownerId)
  if (tenantId) items = items.filter((item) => item.tenantId === tenantId)
  if (buyerId) items = items.filter((item) => item.buyerId === buyerId)
  if (status !== 'all') items = items.filter((item) => item.status === status)
  if (method !== 'all') items = items.filter((item) => item.method === method)
  if (search) {
    const q = search.toLowerCase()
    items = items.filter((item) => [item.period, item.transactionRef, item.status, item.method].join(' ').toLowerCase().includes(q))
  }
  const sorters = {
    newest: (a, b) => new Date(b.dueDate) - new Date(a.dueDate),
    oldest: (a, b) => new Date(a.dueDate) - new Date(b.dueDate),
    amount: (a, b) => b.amount - a.amount,
  }
  items = items.map((item) => enrich(db, item)).sort(sorters[sort] || sorters.newest)
  return ok(items, `${items.length} payment records loaded.`)
}

export async function getPayment(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get(`/payments/${id}`)
      if (response?.success) return ok(mapBackendPayment(response.data))
    } catch (error) {
      return fail(error.message || 'Payment not found.', 'NOT_FOUND')
    }
  }
  await delay(120)
  const db = getDb()
  const payment = db.payments.find((item) => item.id === id)
  if (!payment) return fail('Payment not found.', 'NOT_FOUND')
  return ok(enrich(db, payment))
}

export async function submitPayment(tenantId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      let contractId = payload.rentalContractId
      if (!contractId && payload.propertyId) {
        const rentalsRes = await apiClient.get('/rentals/my-rentals')
        const matched = (rentalsRes?.data || []).find(
          (r) => r.property_id === payload.propertyId && r.contract_status === 'ACTIVE',
        )
        contractId = matched?.id
      }
      if (!contractId) {
        const rentalsRes = await apiClient.get('/rentals/my-rentals')
        const active = (rentalsRes?.data || []).find((r) => r.contract_status === 'ACTIVE')
        contractId = active?.id
      }
      if (!contractId) return fail('No active rental contract found for the selected property.', 'INVALID_PROPERTY')
      const response = await apiClient.post('/payments/submit', {
        rental_contract_id: contractId,
        agreement_id: payload.agreementId || undefined,
        billing_period: payload.billingPeriod || undefined,
        amount: String(payload.amount),
        payment_method: String(payload.method || 'UPI').toUpperCase(),
        transaction_reference: payload.transactionRef?.trim() || undefined,
        payment_date: payload.paymentDate || new Date().toISOString().slice(0, 10),
        due_date: payload.dueDate || undefined,
      })
      if (response?.success) {
        let paymentData = response.data
        const candidateProof = payload.proofFile || payload.proof?.file || null
        const proofFile = candidateProof instanceof Blob ? candidateProof : null
        if (proofFile) {
          const fd = new FormData()
          const proofName = proofFile.name || payload.proof?.name || (String(proofFile.type || '').includes('jpeg') ? 'payment-proof.jpg' : 'payment-proof.png')
          fd.append('file', proofFile, proofName)
          const proofRes = await apiClient.post(`/payments/${paymentData.id}/proof`, fd, {
            onUploadProgress: payload.onUploadProgress,
          })
          if (!proofRes?.success) {
            return fail(proofRes?.message || 'Payment proof upload failed.', 'PROOF_UPLOAD_FAILED')
          }
          if (proofRes.data) paymentData = proofRes.data
        }
        return ok(
          mapBackendPayment(paymentData),
          'Payment submitted for owner verification. UPI transfers are completed in your UPI app.',
        )
      }
    } catch (error) {
      return fail(error.message || 'Could not submit payment.', error.code || 'PAYMENT_FAILED')
    }
  }
  await delay(450)
  const db = getDb()
  const tenant = db.users.find((item) => item.id === tenantId)
  if (!tenant) return fail('Account not found.', 'UNAUTHORIZED')
  const propertyId = payload.propertyId || tenant.activePropertyId
  const property = db.properties.find((item) => item.id === propertyId)
  if (!property) return fail('Choose a property for this payment.', 'INVALID_PROPERTY')
  const now = new Date().toISOString()
  const payment = {
    id: nextId('pay'),
    propertyId,
    ownerId: property.ownerId,
    tenantId,
    type: 'Rent',
    period: payload.period || new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
    amount: Number(payload.amount),
    dueDate: payload.dueDate || new Date().toISOString().slice(0, 10),
    paymentDate: payload.paymentDate || new Date().toISOString().slice(0, 10),
    method: payload.method,
    transactionRef: payload.transactionRef?.trim() || '',
    status: 'Verification Pending',
    submittedAt: now,
    createdAt: now,
  }
  writeDb({ ...db, payments: [payment, ...db.payments] })
  return ok(enrich(getDb(), payment), 'Payment submitted for owner verification.')
}

export async function getOwnerPaymentProfile(ownerIdOrPropertyId) {
  const token = localStorage.getItem('rentora_access_token')
  if (token) {
    let role = ''
    try {
      role = JSON.parse(atob(token.split('.')[1]))?.role || ''
    } catch {}
    try {
      if (role === 'OWNER') {
        const response = await apiClient.get('/payments/upi-settings')
        if (response?.success) {
          let qrCode = response.data.qr_signed_url || ''
          let qrUnavailable = false
          if (response.data.has_qr && !qrCode) {
            try {
              qrCode = await fetchAuthorizedBlobUrl(response.data.qr_url || '/payments/upi-qr/me')
            } catch {
              qrCode = ''
              qrUnavailable = true
            }
          }
          return ok({
            upiId: response.data.upi_id || '',
            qrCode,
            hasQr: Boolean(response.data.has_qr),
            qrUnavailable,
            ownerName: response.data.display_name || '',
            mobileNumber: response.data.mobile_number || '',
            instructions: response.data.instructions || '',
            acceptedMethods: response.data.accepted_methods || ['UPI'],
          })
        }
      } else {
        let propertyId = ownerIdOrPropertyId || null
        if (!propertyId) {
          const rentals = await apiClient.get('/rentals/my-rentals').catch(() => ({ data: [] }))
          const active = (rentals?.data || []).find((r) => r.contract_status === 'ACTIVE')
          if (active) propertyId = active.property_id
        }
        if (propertyId) {
          const det = await apiClient.get(`/payments/upi-details/${propertyId}`)
          if (det?.success) {
            let qrCode = det.data.qr_signed_url || ''
            let qrUnavailable = false
            if (det.data.has_qr && !qrCode) {
              try {
                qrCode = await fetchAuthorizedBlobUrl(det.data.qr_url || `/payments/upi-qr/${propertyId}`)
              } catch {
                qrCode = ''
                qrUnavailable = true
              }
            }
            return ok({
              upiId: det.data.upi_id || '',
              qrCode,
              hasQr: Boolean(det.data.has_qr),
              qrUnavailable,
              ownerName: det.data.display_name || '',
              mobileNumber: '',
              instructions: det.data.instructions || '',
              acceptedMethods: det.data.accepted_methods || ['UPI'],
            })
          }
        }
      }
    } catch {}
  }
  await delay(100)
  const owner = getDb().users.find((item) => item.id === ownerIdOrPropertyId)
  if (!owner) return ok({ upiId: '', qrCode: '', hasQr: false, ownerName: '', mobileNumber: '', instructions: '', acceptedMethods: ['UPI'] })
  return ok({
    upiId: owner.upiId || '',
    qrCode: owner.upiQrCode || '',
    hasQr: Boolean(owner.upiQrCode),
    ownerName: owner.paymentDisplayName || owner.name,
    mobileNumber: owner.paymentMobile || '',
    instructions: owner.paymentInstructions || '',
    acceptedMethods: owner.acceptedPaymentMethods || ['UPI'],
  })
}

export async function saveOwnerPaymentProfile(
  ownerId,
  { upiId, qrCode, removeQr = false, displayName, mobileNumber, instructions, acceptedMethods, onUploadProgress },
) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.put('/payments/upi-settings', {
        upi_id: String(upiId || '').trim(),
        display_name: String(displayName || '').trim() || undefined,
        mobile_number: String(mobileNumber || '').trim() || undefined,
        instructions: String(instructions || '').trim() || undefined,
        accepted_methods: acceptedMethods?.length ? acceptedMethods : ['UPI'],
      })
      if (!response?.success) {
        return fail(response?.message || 'Could not save payment settings.', 'VALIDATION_ERROR')
      }

      let qrMeta = null
      let qrUploaded = false
      if (qrCode?.file instanceof File) {
        const fd = new FormData()
        fd.append('file', qrCode.file)
        const qrRes = await apiClient.post('/payments/upi-qr', fd, { onUploadProgress })
        if (!qrRes?.success) {
          return fail(qrRes?.message || 'UPI QR upload failed.', 'QR_UPLOAD_FAILED')
        }
        qrMeta = qrRes.meta || null
        qrUploaded = true
      } else if (removeQr && qrCode === null) {
        await apiClient.delete('/payments/upi-qr')
      }

      return ok(
        {
          upiId: response.data.upi_id,
          qrUploaded,
          resolutionWarning: qrMeta?.resolution_warning || '',
        },
        qrUploaded ? 'Payment details and UPI QR code saved.' : 'Payment details saved.',
      )
    } catch (error) {
      return fail(error.message || 'Could not save payment settings.', error.code || 'VALIDATION_ERROR')
    }
  }
  await delay(180)
  return ok({ upiId }, 'Payment details saved.')
}

export async function approvePayment(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/payments/${id}/approve`)
      if (response?.success) return ok(mapBackendPayment(response.data), 'Payment marked as received.')
    } catch (error) {
      return fail(error.message || 'Could not confirm payment.', error.code || 'APPROVE_FAILED')
    }
  }
  await delay(300)
  const db = getDb()
  const payment = db.payments.find((item) => item.id === id)
  if (!payment) return fail('Payment not found.', 'NOT_FOUND')
  const updated = { ...payment, status: 'Paid', verifiedAt: new Date().toISOString() }
  writeDb({ ...db, payments: db.payments.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Payment marked as received.')
}

export async function rejectPayment(id, reason) {
  if (!reason?.trim()) return fail('Add a reason before rejecting the payment.', 'VALIDATION_ERROR')
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/payments/${id}/reject`, { rejection_reason: reason.trim() })
      if (response?.success) return ok(mapBackendPayment(response.data), 'Payment rejected with a reason.')
    } catch (error) {
      return fail(error.message || 'Could not reject payment.', error.code || 'REJECT_FAILED')
    }
  }
  await delay(300)
  const db = getDb()
  const payment = db.payments.find((item) => item.id === id)
  if (!payment) return fail('Payment not found.', 'NOT_FOUND')
  const updated = { ...payment, status: 'Rejected', rejectionReason: reason.trim() }
  writeDb({ ...db, payments: db.payments.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Payment rejected with a reason.')
}

export async function downloadPaymentReceiptPdf(paymentId, fileName = 'rent-receipt.pdf') {
  try {
    const blob = await apiClient.get(`/payments/${paymentId}/receipt.pdf`, {
      responseType: 'blob',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName || `rent-receipt-${paymentId.slice(0, 8)}.pdf`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return ok(true, 'Receipt downloaded.')
  } catch (error) {
    return fail(error.message || 'Could not download payment receipt.', error.code || 'DOWNLOAD_FAILED')
  }
}

export async function getPaymentSummary({ ownerId, tenantId, buyerId } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [sumRes, listRes, agRes] = await Promise.all([
        apiClient.get('/payments/summary'),
        listPayments({ ownerId, tenantId, buyerId }),
        apiClient.get('/agreements').catch(() => ({ data: [] })),
      ])
      const s = sumRes?.data || {}
      const payments = listRes?.data || []
      const agreements = agRes?.data || []
      return ok({
        monthlyRent: Number(s.monthly_rent || 0),
        collected: Number(s.paid_total || 0),
        pending: Number(s.pending_amount || 0) + Number(s.overdue_amount || 0),
        verificationPending: payments.filter((item) => item.status === 'Verification Pending').length,
        overdue: Number(s.overdue_count || 0),
        securityDeposits: agreements.reduce((sum, item) => sum + Number(item.security_deposit || 0), 0),
        counts: {
          Paid: payments.filter((item) => item.status === 'Paid').length,
          Pending: payments.filter((item) => item.status === 'Pending').length,
          'Verification Pending': payments.filter((item) => item.status === 'Verification Pending').length,
          Rejected: payments.filter((item) => item.status === 'Rejected').length,
          Overdue: payments.filter((item) => item.status === 'Overdue').length,
        },
      })
    } catch {}
  }
  await delay(140)
  const db = getDb()
  let payments = [...db.payments]
  if (ownerId) payments = payments.filter((item) => item.ownerId === ownerId)
  if (tenantId) payments = payments.filter((item) => item.tenantId === tenantId)
  if (buyerId) payments = payments.filter((item) => item.buyerId === buyerId)
  return ok({
    monthlyRent: 0,
    collected: payments.filter((item) => item.status === 'Paid').reduce((sum, item) => sum + item.amount, 0),
    pending: payments.filter((item) => ['Pending', 'Verification Pending', 'Overdue'].includes(item.status)).reduce((sum, item) => sum + item.amount, 0),
    verificationPending: payments.filter((item) => item.status === 'Verification Pending').length,
    overdue: payments.filter((item) => item.status === 'Overdue').length,
    securityDeposits: 0,
    counts: {},
  })
}
