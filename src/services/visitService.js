import { fail, ok } from './api'
import apiClient from './http'

export async function schedulePropertyVisit({ propertyId, preferredVisitDate, preferredVisitTime, message }) {
  try {
    const res = await apiClient.post('/visits', {
      property_id: propertyId,
      preferred_visit_date: preferredVisitDate,
      preferred_visit_time: preferredVisitTime,
      message: message?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Visit request submitted')
    return fail(res?.message || 'Could not submit visit request')
  } catch (err) {
    return fail(err.message || 'Could not submit visit request', err.code)
  }
}

export async function getBuyerVisits() {
  try {
    const res = await apiClient.get('/visits/buyer')
    if (res?.success) return ok(res.data || [], res.message)
    return ok([], 'Could not load visits')
  } catch (err) {
    return fail(err.message || 'Could not load visits', err.code)
  }
}

export async function getOwnerVisits() {
  try {
    const res = await apiClient.get('/visits/owner')
    if (res?.success) return ok(res.data || [], res.message)
    return ok([], 'Could not load visit requests')
  } catch (err) {
    return fail(err.message || 'Could not load visit requests', err.code)
  }
}

export async function acceptVisit(visitId, { confirmedVisitDate, confirmedVisitTime, ownerMessage } = {}) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/accept`, {
      confirmed_visit_date: confirmedVisitDate || undefined,
      confirmed_visit_time: confirmedVisitTime || undefined,
      owner_message: ownerMessage?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Visit accepted')
    return fail(res?.message || 'Could not accept visit')
  } catch (err) {
    return fail(err.message || 'Could not accept visit', err.code)
  }
}

export async function rejectVisit(visitId, { rejectionReason } = {}) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/reject`, {
      rejection_reason: rejectionReason?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Visit declined')
    return fail(res?.message || 'Could not decline visit')
  } catch (err) {
    return fail(err.message || 'Could not decline visit', err.code)
  }
}

export async function rescheduleVisit(visitId, { proposedVisitDate, proposedVisitTime, ownerMessage }) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/reschedule`, {
      proposed_visit_date: proposedVisitDate,
      proposed_visit_time: proposedVisitTime,
      owner_message: ownerMessage?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Reschedule requested')
    return fail(res?.message || 'Could not reschedule visit')
  } catch (err) {
    return fail(err.message || 'Could not reschedule visit', err.code)
  }
}

export async function acceptReschedule(visitId, { buyerResponse } = {}) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/accept-reschedule`, {
      buyer_response: buyerResponse?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Schedule accepted')
    return fail(res?.message || 'Could not accept schedule')
  } catch (err) {
    return fail(err.message || 'Could not accept schedule', err.code)
  }
}

export async function rejectReschedule(visitId, { buyerResponse } = {}) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/reject-reschedule`, {
      buyer_response: buyerResponse?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'Schedule declined')
    return fail(res?.message || 'Could not decline schedule')
  } catch (err) {
    return fail(err.message || 'Could not decline schedule', err.code)
  }
}

export async function buyerRescheduleVisit(visitId, { preferredVisitDate, preferredVisitTime, message }) {
  try {
    const res = await apiClient.patch(`/visits/${visitId}/buyer-reschedule`, {
      preferred_visit_date: preferredVisitDate,
      preferred_visit_time: preferredVisitTime,
      message: message?.trim() || undefined,
    })
    if (res?.success) return ok(res.data, res.message || 'New schedule submitted')
    return fail(res?.message || 'Could not reschedule visit')
  } catch (err) {
    return fail(err.message || 'Could not reschedule visit', err.code)
  }
}
