import { delay, fail, getDb, ok } from './api'
import { resolveMediaUrl } from './apiConfig'
import { nextId, writeDb } from '../utils/storage'
import apiClient from './http'

const STATUS_FROM_BACKEND = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  VISIT_SCHEDULED: 'Visit Scheduled',
  VISIT_ACCEPTED: 'Visit Accepted',
  NEGOTIATION: 'Negotiation',
  REQUESTED_INFO: 'Information Requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
}

const STATUS_TO_BACKEND = {
  New: 'NEW',
  Contacted: 'CONTACTED',
  'Visit Scheduled': 'VISIT_SCHEDULED',
  'Visit Accepted': 'VISIT_ACCEPTED',
  Negotiation: 'NEGOTIATION',
  'Information Requested': 'REQUESTED_INFO',
  Approved: 'APPROVED',
  Rejected: 'REJECTED',
  Closed: 'CLOSED',
}

function mapBackendEnquiry(e) {
  const prop = e.property_summary
  const user = e.user_summary
  const isRent = String(prop?.purpose || '').toUpperCase() === 'RENT'
  return {
    id: e.id,
    propertyId: e.property_id,
    userId: e.user_id,
    name: user?.name || 'Applicant',
    email: user?.email || '',
    phone: user?.phone || '',
    type: isRent ? 'Rental enquiry' : 'Buyer enquiry',
    adultCount: e.adult_count ?? undefined,
    childCount: e.child_count ?? undefined,
    totalMembers: e.total_members ?? undefined,
    occupancyType: e.occupancy_type || undefined,
    expectedMoveInDate: e.expected_move_in_date || '',
    additionalRequirements: e.additional_requirements || '',
    message: e.message || '',
    status: STATUS_FROM_BACKEND[String(e.status || '').toUpperCase()] || e.status || 'New',
    visitDate: e.visit_date || '',
    ownerNotes: e.owner_notes || '',
    notes: e.owner_notes ? [{ id: 'owner-note', text: e.owner_notes, author: 'Owner', at: e.updated_at || e.created_at }] : [],
    history: [{ status: STATUS_FROM_BACKEND[String(e.status || '').toUpperCase()] || 'New', at: e.created_at }],
    createdAt: e.created_at || '',
    updatedAt: e.updated_at || '',
    purchaseId: e.purchase_id || null,
    owner: e.owner_summary || null,
    property: prop
      ? {
          id: prop.id,
          title: prop.title,
          purpose: isRent ? 'Rent' : 'Sale',
          location: {
            address: prop.locality || prop.city || '',
            city: prop.city || '',
            state: prop.state || '',
          },
          coverImage: resolveMediaUrl(prop.cover_image) || '/images/apartment-2.jpg',
          monthlyRent: Number(prop.monthly_rent || 0),
          sellingPrice: Number(prop.selling_price || 0),
        }
      : null,
  }
}

function enrich(db, enquiry) {
  const property = db.properties.find((item) => item.id === enquiry.propertyId)
  return {
    ...enquiry,
    property: property
      ? {
          id: property.id,
          title: property.title,
          purpose: property.purpose,
          location: property.location,
          coverImage: property.images?.find((image) => image.isCover)?.url || property.images?.[0]?.url,
          monthlyRent: property.monthlyRent,
          sellingPrice: property.sellingPrice,
        }
      : null,
  }
}

export async function listEnquiries({ ownerId, userId, status = 'all', type = 'all', search = '', sort = 'newest' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/enquiries')
      if (response?.success) {
        let items = (response.data || []).map(mapBackendEnquiry)
        if (status !== 'all') items = items.filter((item) => item.status === status)
        if (type !== 'all') items = items.filter((item) => item.type === type)
        if (search) {
          const q = search.toLowerCase()
          items = items.filter((item) =>
            [item.name, item.email, item.phone, item.message, item.property?.title, item.propertyId]
              .join(' ')
              .toLowerCase()
              .includes(q),
          )
        }
        items.sort((a, b) =>
          sort === 'oldest' ? new Date(a.createdAt) - new Date(b.createdAt) : new Date(b.createdAt) - new Date(a.createdAt),
        )
        return ok(items, `${items.length} enquiries loaded.`)
      }
    } catch {
      return ok([], 'Could not load enquiries.')
    }
  }
  await delay()
  const db = getDb()
  let items = db.enquiries.filter((enquiry) => (ownerId ? enquiry.ownerId === ownerId : true))
  if (userId) items = items.filter((enquiry) => enquiry.userId === userId)
  if (status !== 'all') items = items.filter((enquiry) => enquiry.status === status)
  if (type !== 'all') items = items.filter((enquiry) => enquiry.type === type)
  if (search) {
    const q = search.toLowerCase()
    items = items.filter((item) =>
      [item.name, item.email, item.phone, item.message, item.propertyId].join(' ').toLowerCase().includes(q),
    )
  }
  items = items
    .map((enquiry) => enrich(db, enquiry))
    .sort((a, b) =>
      sort === 'oldest' ? new Date(a.createdAt) - new Date(b.createdAt) : new Date(b.createdAt) - new Date(a.createdAt),
    )
  return ok(items, `${items.length} enquiries loaded.`)
}

export async function createEnquiry(userId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const isRent = payload.adultCount !== undefined && payload.adultCount !== null && payload.adultCount !== ''
      const response = await apiClient.post('/enquiries', {
        property_id: payload.propertyId,
        message: payload.message || 'I would like more information about this property.',
        preferred_visit_date: payload.preferredDate || null,
        ...(isRent
          ? {
              adult_count: Number(payload.adultCount),
              child_count: Number(payload.childCount || 0),
              occupancy_type: payload.occupancyType || 'Other',
              expected_move_in_date: payload.expectedMoveInDate || null,
              additional_requirements: payload.additionalRequirements?.trim() || null,
            }
          : {}),
      })
      if (response?.success) {
        return ok(mapBackendEnquiry(response.data), 'Enquiry sent. The owner can respond from their dashboard.')
      }
    } catch (error) {
      return fail(error.message || 'Could not send enquiry.', error.code || 'ENQUIRY_FAILED')
    }
  }
  await delay(450)
  const db = getDb()
  const property = db.properties.find((item) => item.id === payload.propertyId)
  if (!property) return fail('Property not found.', 'NOT_FOUND')
  if (property.purpose === 'Rent') {
    const adults = Number(payload.adultCount)
    const children = Number(payload.childCount)
    if (!Number.isInteger(adults) || adults < 1 || !Number.isInteger(children) || children < 0) {
      return fail('Rental enquiries require at least one adult and a non-negative child count.', 'VALIDATION_ERROR')
    }
    const totalMembers = adults + children
    if (property.maximumOccupancy && totalMembers > property.maximumOccupancy) {
      return fail(`This property allows up to ${property.maximumOccupancy} members.`, 'OCCUPANCY_LIMIT')
    }
  }
  const user = db.users.find((item) => item.id === userId)
  const existing = db.enquiries.find(
    (item) => item.userId === userId && item.propertyId === payload.propertyId && !['Closed', 'Rejected'].includes(item.status),
  )
  if (existing) return fail('You already have an active enquiry for this property.', 'DUPLICATE_ENQUIRY')
  const enquiry = {
    id: nextId('e'),
    propertyId: property.id,
    ownerId: property.ownerId,
    userId,
    name: user?.name || payload.name || 'Guest',
    email: user?.email || payload.email || '',
    phone: user?.phone || payload.phone || '',
    type: property.purpose === 'Rent' ? 'Rental enquiry' : 'Buyer enquiry',
    message: payload.message || 'I would like more information about this property.',
    status: 'New',
    createdAt: new Date().toISOString(),
    visitDate: '',
    notes: [],
    history: [{ status: 'New', at: new Date().toISOString() }],
  }
  writeDb({ ...db, enquiries: [enquiry, ...db.enquiries] })
  return ok(enrich(getDb(), enquiry), 'Enquiry sent. The owner can respond from their dashboard.')
}

export async function updateEnquiryStatus(id, status, note = '') {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.put(`/enquiries/${id}`, {
        status: STATUS_TO_BACKEND[status] || String(status).toUpperCase(),
        ...(note ? { owner_notes: note } : {}),
      })
      if (response?.success) return ok(mapBackendEnquiry(response.data), `Enquiry marked ${status}.`)
    } catch (error) {
      return fail(error.message || 'Could not update enquiry.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(220)
  const db = getDb()
  const enquiry = db.enquiries.find((item) => item.id === id)
  if (!enquiry) return fail('Enquiry not found.', 'NOT_FOUND')
  const now = new Date().toISOString()
  const updated = { ...enquiry, status, history: [...(enquiry.history || []), { status, at: now, note }] }
  writeDb({ ...db, enquiries: db.enquiries.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), `Enquiry marked ${status}.`)
}

export async function updateRentalDetails(id, userId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.put(`/enquiries/${id}`, {
        adult_count: Number(payload.adultCount),
        child_count: Number(payload.childCount),
        occupancy_type: payload.occupancyType || undefined,
        expected_move_in_date: payload.expectedMoveInDate || null,
        additional_requirements: payload.additionalRequirements?.trim() || null,
      })
      if (response?.success) return ok(mapBackendEnquiry(response.data), 'Rental occupancy details updated.')
    } catch (error) {
      return fail(error.message || 'Could not update occupancy details.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(240)
  const db = getDb()
  const enquiry = db.enquiries.find((item) => item.id === id && item.userId === userId && item.type === 'Rental enquiry')
  if (!enquiry) return fail('Rental enquiry not found.', 'NOT_FOUND')
  const updated = {
    ...enquiry,
    adultCount: Number(payload.adultCount),
    childCount: Number(payload.childCount),
    totalMembers: Number(payload.adultCount) + Number(payload.childCount),
    occupancyType: payload.occupancyType || enquiry.occupancyType,
    expectedMoveInDate: payload.expectedMoveInDate || '',
    additionalRequirements: payload.additionalRequirements?.trim() || '',
  }
  writeDb({ ...db, enquiries: db.enquiries.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Rental occupancy details updated.')
}

export async function addEnquiryNote(id, text, author) {
  if (!text?.trim()) return fail('Enter a note before saving.', 'VALIDATION_ERROR')
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.put(`/enquiries/${id}`, { owner_notes: text.trim() })
      if (response?.success) return ok(mapBackendEnquiry(response.data), 'Note added.')
    } catch (error) {
      return fail(error.message || 'Could not save note.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(180)
  const db = getDb()
  const enquiry = db.enquiries.find((item) => item.id === id)
  if (!enquiry) return fail('Enquiry not found.', 'NOT_FOUND')
  const note = { id: nextId('en'), text: text.trim(), author, at: new Date().toISOString() }
  const updated = { ...enquiry, notes: [...(enquiry.notes || []), note] }
  writeDb({ ...db, enquiries: db.enquiries.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Note added.')
}

export async function respondToVisit(id, { action, ownerNotes = '', visitDate = null }) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/enquiries/${id}/respond-visit`, {
        action,
        owner_notes: ownerNotes || null,
        visit_date: visitDate || null,
      })
      if (response?.success) return ok(mapBackendEnquiry(response.data), response.message || 'Visit updated.')
    } catch (error) {
      return fail(error.message || 'Could not update visit request.', error.code || 'VISIT_RESPONSE_FAILED')
    }
  }
  return updateEnquiryStatus(id, action === 'accept' ? 'Visit Scheduled' : 'Rejected', ownerNotes)
}

export async function scheduleVisit(id, { date, notes = '' }) {
  if (!date) return fail('Choose a visit date and time.', 'VALIDATION_ERROR')
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/enquiries/${id}/schedule-visit`, { visit_date: date })
      if (notes.trim()) {
        await apiClient.put(`/enquiries/${id}`, { owner_notes: notes.trim() })
      }
      if (response?.success) return ok(mapBackendEnquiry(response.data), 'Visit scheduled.')
    } catch (error) {
      return fail(error.message || 'Could not schedule visit.', error.code || 'SCHEDULE_FAILED')
    }
  }
  await delay(280)
  const db = getDb()
  const enquiry = db.enquiries.find((item) => item.id === id)
  if (!enquiry) return fail('Enquiry not found.', 'NOT_FOUND')
  const updated = { ...enquiry, visitDate: date, status: 'Visit Scheduled' }
  writeDb({ ...db, enquiries: db.enquiries.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Visit scheduled.')
}

export async function cancelEnquiry(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/enquiries/${id}/cancel`)
      if (response?.success) return ok(mapBackendEnquiry(response.data), 'Enquiry cancelled.')
    } catch (error) {
      return fail(error.message || 'Could not cancel enquiry.', error.code || 'CANCEL_FAILED')
    }
  }
  await delay(180)
  const db = getDb()
  const enquiry = db.enquiries.find((item) => item.id === id)
  if (!enquiry) return fail('Enquiry not found.', 'NOT_FOUND')
  const updated = { ...enquiry, status: 'Closed' }
  writeDb({ ...db, enquiries: db.enquiries.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), 'Enquiry cancelled.')
}

export async function listReports({ status = 'all', search = '' } = {}) {
  await delay()
  const db = getDb()
  let reports = [...db.reports]
  if (status !== 'all') reports = reports.filter((report) => report.status === status)
  if (search) {
    const q = search.toLowerCase()
    reports = reports.filter((report) =>
      [report.subject, report.description, report.reporterName, report.kind].join(' ').toLowerCase().includes(q),
    )
  }
  const enriched = reports.map((report) => ({
    ...report,
    property: db.properties.find((item) => item.id === report.propertyId)
      ? { id: report.propertyId, title: db.properties.find((item) => item.id === report.propertyId).title }
      : null,
  }))
  return ok(enriched, `${enriched.length} reports loaded.`)
}

export async function updateReport(id, updates) {
  await delay(200)
  const db = getDb()
  const report = db.reports.find((item) => item.id === id)
  if (!report) return fail('Report not found.', 'NOT_FOUND')
  const updated = {
    ...report,
    ...updates,
    ...(updates.status === 'Resolved' || updates.status === 'Closed' ? { resolvedAt: new Date().toISOString() } : {}),
  }
  writeDb({ ...db, reports: db.reports.map((item) => (item.id === id ? updated : item)) })
  return ok(updated, 'Report updated.')
}
