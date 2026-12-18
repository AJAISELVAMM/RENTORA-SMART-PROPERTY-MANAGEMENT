import { delay, fail, getDb, ok, sanitizeUser } from './api'
import { resolveMediaUrl } from './apiConfig'
import { nextId, writeDb } from '../utils/storage'
import apiClient from './http'

const AGREEMENT_STATUS_MAP = {
  DRAFT: 'Draft',
  PENDING_TENANT_REVIEW: 'Pending Tenant Review',
  CHANGES_REQUESTED: 'Changes Requested',
  PENDING_SIGNATURES: 'Pending Signatures',
  PENDING_OWNER_SIGNATURE: 'Pending Owner Signature',
  PENDING_TENANT_SIGNATURE: 'Pending Tenant Signature',
  SIGNED: 'Signed',
  ACTIVE: 'Active',
  EXPIRING_SOON: 'Expiring Soon',
  RENEWAL_REQUESTED: 'Renewal Requested',
  RENEWAL_PENDING: 'Renewal Pending',
  EXPIRED: 'Expired',
  TERMINATED: 'Terminated',
  REJECTED: 'Rejected',
}

function mapBackendAgreement(a) {
  const terms = a.structured_terms || {}
  const prop = a.property_summary
  const ownerSig = String(a.owner_signature_status || 'PENDING').toUpperCase()
  const tenantSig = String(a.tenant_signature_status || 'PENDING').toUpperCase()
  return {
    id: a.id,
    rentalContractId: a.rental_contract_id,
    rentalRequestId: a.rental_request_id || terms.rental_request_id || null,
    previousAgreementId: a.previous_agreement_id || null,
    previousAgreementNumber: a.previous_agreement_number || null,
    renewedFromRequestId: a.renewed_from_request_id || null,
    activeRenewalRequestId: a.active_renewal_request_id || null,
    activeRenewalRequestStatus: a.active_renewal_request_status || null,
    contractStatus: a.contract_status || '',
    propertyId: a.property_id,
    ownerId: a.owner_id,
    tenantId: a.tenant_id,
    agreementNumber: a.agreement_number || a.id,
    agreementType: a.agreement_type || 'Residential Rental Agreement',
    title: `${a.agreement_type || 'Residential Rental Agreement'} — ${prop?.title || 'Property'}`,
    monthlyRent: Number(a.monthly_rent || terms.monthly_rent || 0),
    securityDeposit: Number(a.security_deposit || terms.security_deposit || 0),
    rentalDurationMonths: Number(a.rental_duration_months || terms.rental_duration_months || 0) || null,
    startDate: a.start_date,
    endDate: a.end_date,
    rentDueDay: Number(a.rent_due_day || terms.rent_due_day || 5),
    noticePeriod: Number(terms.notice_period_days || 60),
    maintenanceResponsibility: terms.maintenance_responsibility || 'Tenant',
    paymentTerms: terms.payment_terms || '',
    additionalTerms: terms.additional_terms || '',
    rawStatus: String(a.agreement_status || 'DRAFT').toUpperCase(),
    status: AGREEMENT_STATUS_MAP[String(a.agreement_status || '').toUpperCase()] || a.agreement_status || 'Draft',
    tenantAccepted: tenantSig === 'ACCEPTED' || tenantSig === 'SIGNED' ? true : a.agreement_status === 'REJECTED' ? false : null,
    ownerSignature: { status: ownerSig === 'SIGNED' ? 'Signed' : 'Pending', signedAt: a.owner_signed_at || '', method: '' },
    tenantSignature: { status: tenantSig === 'SIGNED' ? 'Signed' : 'Pending', signedAt: a.tenant_signed_at || '', method: '' },
    documentHash: a.document_hash || '',
    uploadedFileName: a.has_original_document ? `${a.agreement_number || a.id}-uploaded.pdf` : '',
    hasOriginalDocument: Boolean(a.has_original_document),
    hasDraftDocument: Boolean(a.has_draft_document),
    hasFinalDocument: Boolean(a.has_final_document),
    downloadUrl: a.download_url || `/api/v1/agreements/${a.id}/download`,
    generatedDraft: true,
    terms: Array.isArray(terms.clauses) ? terms.clauses : [],
    changeRequest: a.change_request || '',
    rejectionReason: a.rejection_reason || '',
    version: a.version || 1,
    history: Array.isArray(a.events) && a.events.length
      ? a.events.map((ev) => ({ action: ev.action, at: ev.at, actor: '' }))
      : [{ action: 'Agreement created', at: a.created_at, actor: 'Owner' }],
    property: prop
      ? {
          id: prop.id,
          title: prop.title,
          status: prop.status,
          location: { address: prop.address || '', city: prop.city || '', state: prop.state || '' },
          coverImage: resolveMediaUrl(prop.cover_image) || '/images/apartment-1.jpg',
        }
      : null,
    owner: a.owner_summary || null,
    tenant: a.tenant_summary || null,
  }
}

function enrich(db, agreement) {
  const property = db.properties.find((item) => item.id === agreement.propertyId)
  return {
    ...agreement,
    property: property
      ? {
          id: property.id,
          title: property.title,
          location: property.location,
          coverImage: property.images?.find((image) => image.isCover)?.url || property.images?.[0]?.url,
        }
      : null,
    owner: sanitizeUser(db.users.find((user) => user.id === agreement.ownerId)),
    tenant: sanitizeUser(db.users.find((user) => user.id === agreement.tenantId)),
  }
}

export async function listAgreements({ ownerId, tenantId, propertyId, status = 'all' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/agreements')
      if (response?.success) {
        let items = (response.data || []).map(mapBackendAgreement)
        if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
        if (status !== 'all') items = items.filter((item) => item.status === status)
        items.sort((a, b) => new Date(b.startDate) - new Date(a.startDate))
        return ok(items, `${items.length} agreements loaded.`)
      }
    } catch {
      return ok([], 'Could not load agreements.')
    }
  }
  await delay()
  const db = getDb()
  let items = [...db.agreements]
  if (ownerId) items = items.filter((item) => item.ownerId === ownerId)
  if (tenantId) items = items.filter((item) => item.tenantId === tenantId)
  if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
  if (status !== 'all') items = items.filter((item) => item.status === status)
  items = items.map((item) => enrich(db, item)).sort((a, b) => new Date(b.startDate) - new Date(a.startDate))
  return ok(items, `${items.length} agreements loaded.`)
}

export async function getAgreement(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get(`/agreements/${id}`)
      if (response?.success) return ok(mapBackendAgreement(response.data))
    } catch (error) {
      return fail(error.message || 'Agreement not found.', 'NOT_FOUND')
    }
  }
  await delay(150)
  const db = getDb()
  const agreement = db.agreements.find((item) => item.id === id)
  if (!agreement) return fail('Agreement not found.', 'NOT_FOUND')
  return ok(enrich(db, agreement))
}

export async function createAgreement(ownerId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const rentalsRes = await apiClient.get('/rentals')
      const contract = (rentalsRes?.data || []).find(
        (r) => r.property_id === payload.propertyId && r.tenant_id === payload.tenantId,
      )
      if (!contract) return fail('Create an active rental contract for this property and tenant first.', 'INVALID_PROPERTY')
      const response = await apiClient.post('/agreements', {
        rental_contract_id: contract.id,
        start_date: payload.startDate,
        end_date: payload.endDate,
        agreement_number: payload.agreementNumber,
        agreement_type: payload.agreementType || 'Residential Rental Agreement',
        structured_terms: {
          monthly_rent: Number(payload.monthlyRent),
          security_deposit: Number(payload.securityDeposit),
          rent_due_day: Number(payload.rentDueDay) || 5,
          notice_period_days: Number(payload.noticePeriod) || 60,
          maintenance_responsibility: payload.maintenanceResponsibility || 'Tenant',
          clauses: payload.terms || [],
        },
      })
      if (response?.success) {
        let agreementData = response.data
        if (payload.uploadedFile instanceof File) {
          const fd = new FormData()
          fd.append('file', payload.uploadedFile)
          const upRes = await apiClient.post(`/agreements/${agreementData.id}/upload`, fd)
          if (!upRes?.success) {
            return fail(upRes?.message || 'Could not upload agreement PDF.', 'UPLOAD_FAILED')
          }
          if (upRes.data) agreementData = upRes.data
        }
        await apiClient.post(`/agreements/${agreementData.id}/send`)
        return ok(mapBackendAgreement(agreementData), 'Agreement created and sent to the tenant for review.')
      }
    } catch (error) {
      return fail(error.message || 'Could not create agreement.', error.code || 'CREATE_FAILED')
    }
  }
  await delay(450)
  return fail('Could not create agreement.', 'CREATE_FAILED')
}

export async function tenantDecision(id, decision, reason = '') {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      if (decision === 'accept') {
        const response = await apiClient.post(`/agreements/${id}/accept`)
        if (response?.success) return ok(mapBackendAgreement(response.data), 'Terms accepted. Signature is still pending.')
      } else if (decision === 'reject') {
        if (!reason?.trim()) return fail('Please provide a reason for rejecting the agreement.', 'VALIDATION_ERROR')
        const response = await apiClient.post(`/agreements/${id}/reject`, null, { params: { reason: reason.trim() } })
        if (response?.success) return ok(mapBackendAgreement(response.data), 'Agreement rejected.')
      } else if (decision === 'changes') {
        if (!reason?.trim()) return fail('Please describe the changes you would like.', 'VALIDATION_ERROR')
        const response = await apiClient.post(`/agreements/${id}/request-changes`, null, { params: { notes: reason.trim() } })
        if (response?.success) return ok(mapBackendAgreement(response.data), 'Change request sent to the owner.')
      }
    } catch (error) {
      return fail(error.message || 'Could not update agreement review.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(300)
  return fail('Agreement update unavailable.', 'NOT_FOUND')
}

export async function recordSignature(id, role, method = 'Electronic signature image', signatureDataUrl = '', expectedVersion = 1) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/agreements/${id}/sign`, {
        signature_png: signatureDataUrl,
        expected_version: expectedVersion || 1,
      })
      if (response?.success) {
        return ok(mapBackendAgreement(response.data), 'Electronic signature saved.')
      }
    } catch (error) {
      return fail(error.message || 'Could not record signature.', error.code || 'SIGN_FAILED')
    }
  }
  await delay(300)
  return fail('Could not record signature.', 'SIGN_FAILED')
}

export async function reviseAgreement(id, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/agreements/${id}/revise`, payload)
      if (response?.success) return ok(mapBackendAgreement(response.data), 'Revised agreement sent for tenant review.')
    } catch (error) {
      return fail(error.message || 'Could not revise agreement.', error.code || 'REVISE_FAILED')
    }
  }
  await delay(350)
  return fail('Could not revise agreement.', 'REVISE_FAILED')
}

export async function createSaleAgreement(ownerId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post('/agreements/sale', {
        property_id: payload.propertyId,
        buyer_id: payload.buyerId,
        structured_terms: {
          agreed_sale_price: Number(payload.salePrice),
          advance_amount: Number(payload.advanceAmount || 0),
          balance_amount: Number(payload.remainingBalance || 0),
          payment_schedule: payload.paymentSchedule,
          expected_completion_date: payload.expectedCompletionDate,
          possession_terms: payload.possessionTerms,
          cancellation_refund: payload.cancellationRefund,
          dispute_resolution: payload.disputeResolution,
          additional_terms: payload.additionalTerms || '',
        },
      })
      if (response?.success) return ok(response.data, 'Sale agreement created.')
    } catch (error) {
      return fail(error.message || 'Could not create sale agreement.', error.code || 'CREATE_FAILED')
    }
  }
  await delay(400)
  return fail('Could not create sale agreement.', 'CREATE_FAILED')
}

export async function listSaleAgreements({ sellerId, buyerId } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/agreements/sale')
      if (response?.success) {
        return ok(response.data || [], 'Sale agreements loaded.')
      }
    } catch {
      return ok([], 'Sale agreements loaded.')
    }
  }
  await delay()
  const db = getDb()
  let items = [...(db.saleAgreements || [])]
  if (sellerId) items = items.filter((item) => item.sellerId === sellerId)
  if (buyerId) items = items.filter((item) => item.buyerId === buyerId)
  return ok(items, 'Sale agreements loaded.')
}

export async function recordSaleSignature(id, role, signatureDataUrl, expectedVersion = 1) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/agreements/sale/${id}/sign`, {
        signature_png: signatureDataUrl,
        expected_version: expectedVersion || 1,
      })
      if (response?.success) return ok(response.data, 'Sale agreement signature saved.')
    } catch (error) {
      return fail(error.message || 'Could not save signature.', error.code || 'SIGN_FAILED')
    }
  }
  await delay(300)
  return fail('Could not save signature.', 'SIGN_FAILED')
}

export async function getAgreementSignedUrl(id, { inline = true, isSale = false } = {}) {
  try {
    const endpoint = isSale ? `/agreements/sale/${id}/signed-url` : `/agreements/${id}/signed-url`
    const res = await apiClient.get(endpoint, { params: { inline } })
    if (res?.success && res?.data) {
      return ok(res.data, res.message)
    }
    return fail(res?.message || 'Could not resolve agreement URL.')
  } catch (error) {
    return fail(error.message || 'Could not resolve agreement URL.', error.code || 'SIGNED_URL_FAILED')
  }
}

export async function downloadAgreementFile(id, fileName = 'agreement.pdf', { inline = false, isSale = false } = {}) {
  try {
    const signedRes = await getAgreementSignedUrl(id, { inline, isSale })
    const signedUrl = signedRes?.success ? signedRes.data?.signed_url : null
    if (signedUrl) {
      if (inline) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer')
        return ok(true, 'Agreement PDF opened.')
      }
      const a = document.createElement('a')
      a.href = signedUrl
      a.download = signedRes.data?.filename || fileName || 'agreement.pdf'
      a.rel = 'noopener noreferrer'
      document.body.appendChild(a)
      a.click()
      a.remove()
      return ok(true, 'Agreement PDF downloaded.')
    }

    const endpoint = isSale ? `/agreements/sale/${id}/download` : `/agreements/${id}/download`
    const blob = await apiClient.get(endpoint, {
      params: inline ? { inline: true } : undefined,
      responseType: 'blob',
    })
    const url = URL.createObjectURL(blob)
    if (inline) {
      window.open(url, '_blank', 'noopener,noreferrer')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } else {
      const a = document.createElement('a')
      a.href = url
      a.download = fileName || 'agreement.pdf'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    }
    return ok(true, inline ? 'Agreement PDF opened.' : 'Agreement PDF downloaded.')
  } catch (error) {
    return fail(error.message || 'Could not download agreement PDF.', error.code || 'DOWNLOAD_FAILED')
  }
}

export async function activateAgreement(id) {
  try {
    const response = await apiClient.post(`/agreements/${id}/activate`)
    if (response?.success) return ok(mapBackendAgreement(response.data), 'Rental agreement activated.')
    return fail(response?.message || 'Could not activate agreement.')
  } catch (error) {
    return fail(error.message || 'Could not activate agreement.', error.code || 'ACTIVATE_FAILED')
  }
}

export async function requestAgreementRenewal(agreementId, payload = {}) {
  try {
    const response = await apiClient.post(`/agreements/${agreementId}/request-renewal`, {
      requested_rent: payload.requestedRent ? Number(payload.requestedRent) : undefined,
      security_deposit: payload.securityDeposit !== '' && payload.securityDeposit != null ? Number(payload.securityDeposit) : undefined,
      rental_duration_months: payload.rentalDurationMonths ? Number(payload.rentalDurationMonths) : undefined,
      proposed_start_date: payload.proposedStartDate || undefined,
      rent_due_day: payload.rentDueDay ? Number(payload.rentDueDay) : undefined,
      additional_message: payload.additionalMessage?.trim() || undefined,
    })
    if (response?.success) return ok(response.data, response.message || 'Renewal request sent to owner.')
    return fail(response?.message || 'Could not submit renewal request.')
  } catch (error) {
    return fail(error.message || 'Could not submit renewal request.', error.code || 'RENEWAL_FAILED')
  }
}

export async function initiateAgreementRenewal(agreementId, payload = {}) {
  try {
    const response = await apiClient.post(`/agreements/${agreementId}/initiate-renewal`, {
      requested_rent: payload.requestedRent ? Number(payload.requestedRent) : undefined,
      security_deposit: payload.securityDeposit !== '' && payload.securityDeposit != null ? Number(payload.securityDeposit) : undefined,
      rental_duration_months: payload.rentalDurationMonths ? Number(payload.rentalDurationMonths) : undefined,
      proposed_start_date: payload.proposedStartDate || undefined,
      rent_due_day: payload.rentDueDay ? Number(payload.rentDueDay) : undefined,
      owner_notes: payload.ownerNotes?.trim() || undefined,
    })
    if (response?.success) return ok(response.data, response.message || 'Renewal proposal sent to tenant.')
    return fail(response?.message || 'Could not initiate renewal.')
  } catch (error) {
    return fail(error.message || 'Could not initiate renewal.', error.code || 'RENEWAL_FAILED')
  }
}

export async function getAgreementStats(ownerId) {
  const res = await listAgreements({ ownerId })
  const items = res?.data || []
  return ok({
    total: items.length,
    active: items.filter((item) => item.status === 'Active').length,
    pendingReview: items.filter((item) => item.status === 'Pending Tenant Review').length,
    pendingSignatures: items.filter((item) => item.status === 'Pending Signatures').length,
    expiring: items.filter((item) => {
      const days = (new Date(item.endDate) - new Date()) / 86400000
      return days >= 0 && days <= 90
    }).length,
  })
}
