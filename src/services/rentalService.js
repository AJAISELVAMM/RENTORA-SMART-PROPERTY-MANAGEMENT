import { delay, fail, getDb, ok, sanitizeUser } from './api'
import { resolveMediaUrl } from './apiConfig'
import apiClient from './http'
import { getProperty } from './propertyService'
import { listAgreements } from './agreementService'
import { listPayments } from './paymentService'

export async function submitRentalRequest(payload) {
  try {
    const res = await apiClient.post('/rentals/requests', {
      visit_request_id: payload.visitRequestId || undefined,
      property_id: payload.propertyId || undefined,
      requested_rent: Number(payload.requestedRent),
      security_deposit: Number(payload.securityDeposit || 0),
      rental_duration_months: Number(payload.rentalDurationMonths),
      expected_move_in_date: payload.expectedMoveInDate,
      rent_due_day: Number(payload.rentDueDay || 5),
      additional_message: payload.additionalMessage?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Rental request submitted')
    return fail(res?.message || 'Could not submit rental request')
  } catch (error) {
    return fail(error.message || 'Could not submit rental request', error.code)
  }
}

export async function listRentalRequests() {
  try {
    const res = await apiClient.get('/rentals/requests')
    if (res?.success) return ok(res.data || [], res.message)
    return ok([])
  } catch (error) {
    return fail(error.message || 'Could not load rental requests', error.code)
  }
}

export async function acceptRentalRequest(requestId, payload = {}) {
  try {
    const res = await apiClient.post(`/rentals/requests/${requestId}/accept`, {
      owner_notes: payload.ownerNotes?.trim() || undefined,
      maintenance_responsibility: payload.maintenanceResponsibility || 'Tenant',
      notice_period_days: Number(payload.noticePeriodDays ?? 60),
      payment_terms: payload.paymentTerms?.trim() || undefined,
      additional_conditions: payload.additionalConditions?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Rental request accepted')
    return fail(res?.message || 'Could not accept rental request')
  } catch (error) {
    return fail(error.message || 'Could not accept rental request', error.code)
  }
}

export async function rejectRentalRequest(requestId, rejectionReason) {
  try {
    const res = await apiClient.post(`/rentals/requests/${requestId}/reject`, {
      rejection_reason: String(rejectionReason || '').trim(),
    })
    if (res?.success) return ok(res.data, res.message || 'Rental request rejected')
    return fail(res?.message || 'Could not reject rental request')
  } catch (error) {
    return fail(error.message || 'Could not reject rental request', error.code)
  }
}

export async function modifyRentalRequestTerms(requestId, payload) {
  try {
    const res = await apiClient.post(`/rentals/requests/${requestId}/modify-terms`, {
      requested_rent: Number(payload.requestedRent),
      security_deposit: Number(payload.securityDeposit || 0),
      rental_duration_months: Number(payload.rentalDurationMonths),
      expected_move_in_date: payload.expectedMoveInDate,
      rent_due_day: Number(payload.rentDueDay || 5),
      owner_notes: payload.ownerNotes?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Updated rental terms sent to tenant')
    return fail(res?.message || 'Could not update rental terms')
  } catch (error) {
    return fail(error.message || 'Could not update rental terms', error.code)
  }
}

export async function tenantAcceptRentalTerms(requestId, payload = {}) {
  try {
    const res = await apiClient.post(`/rentals/requests/${requestId}/tenant-accept`, {
      maintenance_responsibility: payload.maintenanceResponsibility || 'Tenant',
      notice_period_days: Number(payload.noticePeriodDays ?? 60),
    })
    if (res?.success) return ok(res.data, res.message || 'Rental terms accepted')
    return fail(res?.message || 'Could not accept rental terms')
  } catch (error) {
    return fail(error.message || 'Could not accept rental terms', error.code)
  }
}

export async function tenantRejectRentalTerms(requestId, rejectionReason) {
  try {
    const res = await apiClient.post(`/rentals/requests/${requestId}/tenant-reject`, {
      rejection_reason: String(rejectionReason || '').trim(),
    })
    if (res?.success) return ok(res.data, res.message || 'Updated terms rejected')
    return fail(res?.message || 'Could not reject rental terms')
  } catch (error) {
    return fail(error.message || 'Could not reject rental terms', error.code)
  }
}

export async function listMyRentals() {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const res = await apiClient.get('/rentals/my-rentals')
      if (res?.success) {
        const normalized = (res.data || []).map((item) => ({
          ...item,
          property_summary: item.property_summary
            ? {
                ...item.property_summary,
                cover_image: resolveMediaUrl(item.property_summary.cover_image) || '/images/apartment-2.jpg',
              }
            : item.property_summary,
        }))
        return ok(normalized, res.message)
      }
      return ok([])
    } catch (error) {
      return fail(error.message || 'Could not load rentals', error.code)
    }
  }
  return ok([])
}

export async function getRentalPaymentContext(rentalId) {
  try {
    const res = await apiClient.get(`/rentals/my-rentals/${rentalId}/payment-context`)
    if (res?.success) {
      const ctx = res.data || {}
      if (ctx.property?.cover_image) {
        ctx.property = {
          ...ctx.property,
          cover_image: resolveMediaUrl(ctx.property.cover_image) || '/images/apartment-2.jpg',
        }
      }
      return ok(ctx, res.message)
    }
    return fail(res?.message || 'Could not load payment details')
  } catch (error) {
    return fail(error.message || 'Could not load payment details', error.code)
  }
}

export async function listBillingRecords(params = {}) {
  try {
    const res = await apiClient.get('/rentals/billing-records', { params })
    if (res?.success) return ok(res.data || [])
    return ok([])
  } catch {
    return ok([])
  }
}

export async function terminateRental(rentalId) {
  try {
    const res = await apiClient.post(`/rentals/${rentalId}/terminate`)
    if (res?.success) return ok(res.data, res.message || 'Rental terminated')
    return fail(res?.message || 'Could not terminate rental')
  } catch (error) {
    return fail(error.message || 'Could not terminate rental', error.code)
  }
}

export async function renewRental(rentalId, newEndDate) {
  try {
    const res = await apiClient.post(`/rentals/${rentalId}/renew`, null, {
      params: { new_end_date: newEndDate },
    })
    if (res?.success) return ok(res.data, res.message || 'Rental renewed')
    return fail(res?.message || 'Could not renew rental')
  } catch (error) {
    return fail(error.message || 'Could not renew rental', error.code)
  }
}

export async function getActiveTenancy(tenantId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const res = await apiClient.get('/rentals/my-rentals')
      const contracts = res?.data || []
      const active = contracts.find((c) => c.contract_status === 'ACTIVE') || contracts[0]
      if (!active) return ok(null)
      const [propRes, agRes] = await Promise.all([
        getProperty(active.property_id),
        listAgreements({ propertyId: active.property_id }),
      ])
      const agreement = (agRes?.data || []).find((a) => a.rentalContractId === active.id) || agRes?.data?.[0] || null
      return ok({
        contract: active,
        property: propRes?.data || active.property_summary || null,
        agreement,
        owner: active.owner_summary || null,
      })
    } catch {
      return ok(null)
    }
  }
  await delay(120)
  const db = getDb()
  const user = db.users.find((item) => item.id === tenantId)
  if (!user?.activePropertyId) return ok(null)
  const property = db.properties.find((item) => item.id === user.activePropertyId)
  const agreement = db.agreements.find(
    (item) => item.tenantId === tenantId && ['Active', 'Pending Signatures', 'Pending Tenant Review'].includes(item.status),
  )
  const owner = sanitizeUser(db.users.find((item) => item.id === property?.ownerId))
  return ok({ property, agreement, owner })
}

export async function getRentalSummary(tenantId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [active, payRes] = await Promise.all([getActiveTenancy(tenantId), listPayments({ tenantId })])
      const payments = payRes?.data || []
      return ok({
        tenancy: active.data,
        currentRent: active.data?.contract?.monthly_rent ? Number(active.data.contract.monthly_rent) : active.data?.property?.monthlyRent || 0,
        deposit: active.data?.contract?.security_deposit ? Number(active.data.contract.security_deposit) : active.data?.agreement?.securityDeposit || 0,
        lastPayment: payments.sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate))[0] || null,
      })
    } catch {
      return ok({ tenancy: null, currentRent: 0, deposit: 0, lastPayment: null })
    }
  }
  await delay(140)
  const db = getDb()
  const active = await getActiveTenancy(tenantId)
  const payments = db.payments.filter((payment) => payment.tenantId === tenantId)
  return ok({
    tenancy: active.data,
    currentRent: active.data?.property?.monthlyRent || active.data?.agreement?.monthlyRent || 0,
    deposit: active.data?.agreement?.securityDeposit || 0,
    lastPayment: payments.sort((a, b) => new Date(b.dueDate) - new Date(a.dueDate))[0] || null,
  })
}

export async function listTenanciesForOwner(ownerId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [rentalsRes, agRes] = await Promise.all([apiClient.get('/rentals'), listAgreements({ ownerId })])
      const rentals = rentalsRes?.data || []
      const agreements = agRes?.data || []
      const items = rentals.map((r) => {
        const ag = agreements.find((a) => a.rentalContractId === r.id) || {}
        return {
          ...ag,
          id: ag.id || r.id,
          rentalContractId: r.id,
          contractStatus: r.contract_status,
          propertyId: r.property_id,
          ownerId: r.owner_id,
          tenantId: r.tenant_id,
          monthlyRent: Number(r.monthly_rent || 0),
          securityDeposit: Number(r.security_deposit || 0),
          rentalDurationMonths: r.rental_duration_months || ag.rentalDurationMonths || null,
          startDate: r.start_date,
          endDate: r.end_date,
          rentDueDay: r.rent_due_day,
          nextDueDate: r.next_due_date,
          nextBillingPeriod: r.next_billing_period || null,
          nextBillingMonth: r.next_billing_month || null,
          nextBillingStatus: r.next_billing_status || null,
          nextBillingAmount: Number(r.next_billing_amount || 0),
          outstandingAmount: Number(r.outstanding_amount || 0),
          status: ag.status || (r.contract_status === 'ACTIVE' ? 'Active' : r.contract_status),
          property: r.property_summary
            ? {
                id: r.property_summary.id,
                title: r.property_summary.title,
                coverImage: resolveMediaUrl(r.property_summary.cover_image) || '/images/apartment-2.jpg',
                location: { city: r.property_summary.city || '', address: r.property_summary.address || '' },
              }
            : null,
          tenant: r.tenant_summary || null,
          agreementSummary: r.agreement_summary || null,
        }
      })
      return ok(items)
    } catch {
      return ok([])
    }
  }
  await delay(140)
  const db = getDb()
  const agreements = db.agreements.filter((agreement) => agreement.ownerId === ownerId)
  const items = agreements.map((agreement) => ({
    ...agreement,
    property: db.properties.find((property) => property.id === agreement.propertyId),
    tenant: sanitizeUser(db.users.find((user) => user.id === agreement.tenantId)),
  }))
  return ok(items)
}

export async function getTenancy(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const res = await apiClient.get(`/rentals/${id}`)
      if (res?.success) return ok(res.data)
    } catch {
      return fail('Tenancy not found.', 'NOT_FOUND')
    }
  }
  await delay(100)
  const db = getDb()
  const agreement = db.agreements.find((item) => item.id === id)
  if (!agreement) return fail('Tenancy not found.', 'NOT_FOUND')
  return ok({
    ...agreement,
    property: db.properties.find((property) => property.id === agreement.propertyId),
    tenant: sanitizeUser(db.users.find((user) => user.id === agreement.tenantId)),
    owner: sanitizeUser(db.users.find((user) => user.id === agreement.ownerId)),
  })
}
