import { delay, fail, getDb, ok } from './api'
import { nextId, writeDb } from '../utils/storage'
import apiClient from './http'

const MAINT_STATUS_FROM_BACKEND = {
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Reviewing',
  REVIEWING: 'Reviewing',
  WORKER_ASSIGNED: 'Assigned',
  ASSIGNED: 'Assigned',
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
}

const MAINT_STATUS_TO_BACKEND = {
  Submitted: 'SUBMITTED',
  Reviewing: 'UNDER_REVIEW',
  Assigned: 'WORKER_ASSIGNED',
  Scheduled: 'SCHEDULED',
  'In Progress': 'IN_PROGRESS',
  Completed: 'COMPLETED',
  Rejected: 'REJECTED',
}

function titleCase(value, fallback = 'Medium') {
  if (!value) return fallback
  const s = String(value).toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function mapBackendMaintenance(r) {
  const category = titleCase(r.category, 'Plumbing')
  const loc = r.problem_location || ''
  const title = loc ? `${category} — ${loc}` : (r.description || '').slice(0, 56) || `${category} request`
  const images = Array.isArray(r.public_images) && r.public_images.length ? r.public_images : []
  return {
    id: r.id,
    propertyId: r.property_id,
    ownerId: r.owner_id,
    tenantId: r.tenant_id,
    category,
    title,
    problemLocation: loc,
    description: r.problem_description || r.description || '',
    priority: titleCase(r.priority, 'Medium'),
    status: MAINT_STATUS_FROM_BACKEND[String(r.status || '').toUpperCase()] || r.status || 'Submitted',
    submittedAt: r.created_at || '',
    images,
    beforeImages: images,
    afterImages: Array.isArray(r.completion_images) ? r.completion_images : [],
    assignedProvider: r.worker_name || r.assigned_provider_name || '',
    providerPhone: r.worker_mobile || '',
    assignedServiceCategory: r.assigned_service_category || '',
    expectedVisitDate: r.expected_visit_date || '',
    expectedVisitTime: r.expected_visit_time || '',
    estimatedCost: Number(r.estimated_cost || 0),
    actualCost: Number(r.actual_cost || 0),
    workNotes: r.completion_notes || r.additional_notes || '',
    ownerResponse: r.owner_response || '',
    timeline: Array.isArray(r.timeline)
      ? r.timeline.map((t) => ({
          status: MAINT_STATUS_FROM_BACKEND[String(t.status || '').toUpperCase()] || t.status,
          at: t.at,
          by: 'System',
          note: t.note || '',
        }))
      : [],
    property: r.property_summary
      ? { id: r.property_summary.id, title: r.property_summary.title, location: { city: r.property_summary.city || '' } }
      : null,
    tenant: r.tenant_summary || null,
  }
}

function enrich(db, request) {
  const property = db.properties.find((item) => item.id === request.propertyId)
  const tenant = db.users.find((user) => user.id === request.tenantId)
  return {
    ...request,
    property: property ? { id: property.id, title: property.title, location: property.location } : null,
    tenant: tenant ? { id: tenant.id, name: tenant.name, phone: tenant.phone, email: tenant.email } : null,
  }
}

export async function listMaintenance({ ownerId, tenantId, propertyId, status = 'all', category = 'all', priority = 'all', search = '' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const endpoint = ownerId ? '/maintenance/owner' : tenantId ? '/maintenance/tenant' : '/maintenance'
      const response = await apiClient.get(endpoint)
      if (response?.success) {
        let items = (response.data || []).map(mapBackendMaintenance)
        if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
        if (status !== 'all') items = items.filter((item) => item.status === status)
        if (category !== 'all') items = items.filter((item) => item.category.toLowerCase() === category.toLowerCase())
        if (priority !== 'all') items = items.filter((item) => item.priority.toLowerCase() === priority.toLowerCase())
        if (search) {
          const q = search.toLowerCase()
          items = items.filter((item) => [item.title, item.description, item.category].join(' ').toLowerCase().includes(q))
        }
        items.sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
        return ok(items, `${items.length} maintenance requests loaded.`)
      }
    } catch {
      return ok([], 'Could not load maintenance requests.')
    }
  }
  await delay()
  const db = getDb()
  let items = [...db.maintenance]
  if (ownerId) items = items.filter((item) => item.ownerId === ownerId)
  if (tenantId) items = items.filter((item) => item.tenantId === tenantId)
  if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
  if (status !== 'all') items = items.filter((item) => item.status === status)
  if (category !== 'all') items = items.filter((item) => item.category === category)
  if (priority !== 'all') items = items.filter((item) => item.priority === priority)
  if (search) {
    const q = search.toLowerCase()
    items = items.filter((item) => [item.title, item.description, item.category].join(' ').toLowerCase().includes(q))
  }
  items = items.map((item) => enrich(db, item)).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))
  return ok(items, `${items.length} maintenance requests loaded.`)
}

export async function createMaintenance(tenantId, payload) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const filesToUpload = Array.isArray(payload.imageFiles) ? payload.imageFiles.filter((f) => f instanceof File) : []
      const initialPaths = filesToUpload.length
        ? filesToUpload.map((f, idx) => `pending:${idx}:${f.name}`)
        : Array.isArray(payload.images) && payload.images.length
        ? payload.images
        : []
      const response = await apiClient.post('/maintenance', {
        property_id: payload.propertyId,
        category: String(payload.category || 'PLUMBING').toUpperCase(),
        problem_location: payload.problemLocation?.trim() || 'General',
        problem_description: payload.description?.trim() || payload.title?.trim(),
        description: payload.description?.trim() || payload.title?.trim(),
        priority: String(payload.priority || 'MEDIUM').toUpperCase(),
        problem_image_paths: initialPaths,
        additional_notes: payload.additionalNotes || null,
      })
      if (response?.success) {
        let finalData = response.data
        const requestId = response.data.id
        for (const file of filesToUpload) {
          const fd = new FormData()
          fd.append('file', file)
          const upRes = await apiClient.post(`/maintenance/${requestId}/upload-image`, fd)
          if (!upRes?.success) {
            return fail(upRes?.message || `Failed to upload maintenance image "${file.name}".`, 'UPLOAD_FAILED')
          }
          if (upRes?.data?.request) {
            finalData = upRes.data.request
          }
        }
        return ok(mapBackendMaintenance(finalData), 'Complaint submitted. The owner has been notified.')
      }
    } catch (error) {
      return fail(error.message || 'Could not submit maintenance request.', error.code || 'CREATE_FAILED')
    }
  }
  await delay(400)
  const db = getDb()
  const tenant = db.users.find((user) => user.id === tenantId)
  if (!tenant) return fail('Account not found.', 'UNAUTHORIZED')
  const propertyId = payload.propertyId || tenant.activePropertyId
  const property = db.properties.find((item) => item.id === propertyId)
  if (!property) return fail('Choose a valid property.', 'INVALID_PROPERTY')
  const now = new Date().toISOString()
  const request = {
    id: nextId('m'),
    propertyId,
    ownerId: property.ownerId,
    tenantId,
    category: payload.category,
    title: payload.title.trim(),
    problemLocation: payload.problemLocation.trim(),
    description: payload.description.trim(),
    priority: payload.priority || 'Medium',
    status: 'Submitted',
    submittedAt: now,
    images: payload.images || [],
    timeline: [{ status: 'Submitted', at: now, by: tenant.name, note: 'Complaint submitted.' }],
  }
  writeDb({ ...db, maintenance: [request, ...db.maintenance] })
  return ok(enrich(getDb(), request), 'Complaint submitted. The owner has been notified.')
}

export async function updateMaintenanceStatus(id, status, note = '', actor = 'Owner') {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const backendStatus = MAINT_STATUS_TO_BACKEND[status] || String(status).toUpperCase().replace(/\s+/g, '_')
      const response = await apiClient.patch(`/maintenance/${id}/status`, null, {
        params: { status: backendStatus, completion_notes: note || undefined },
      })
      if (response?.success) return ok(mapBackendMaintenance(response.data), `Maintenance request marked ${status}.`)
    } catch (error) {
      return fail(error.message || 'Could not update status.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(220)
  const db = getDb()
  const request = db.maintenance.find((item) => item.id === id)
  if (!request) return fail('Maintenance request not found.', 'NOT_FOUND')
  const updated = { ...request, status }
  writeDb({ ...db, maintenance: db.maintenance.map((item) => (item.id === id ? updated : item)) })
  return ok(enrich(getDb(), updated), `Maintenance request marked ${status}.`)
}

export async function assignProvider(id, { provider, phone, serviceCategory = '', visitDate = '', visitTime = '', estimatedCost = 0, note = '' }) {
  if (!provider?.trim()) return fail('Enter a service provider name.', 'VALIDATION_ERROR')
  const digits = String(phone || '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(digits)) return fail('Enter a valid 10-digit Indian mobile number.', 'VALIDATION_ERROR')
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.post(`/maintenance/${id}/assign-worker`, {
        worker_name: provider.trim(),
        worker_mobile: digits,
        service_category: serviceCategory || 'General',
        expected_visit_date: visitDate,
        expected_visit_time: visitTime,
        estimated_cost: Number(estimatedCost) || 0,
        assignment_notes: note || null,
      })
      if (response?.success) return ok(mapBackendMaintenance(response.data), 'Service provider assigned.')
    } catch (error) {
      return fail(error.message || 'Could not assign provider.', error.code || 'ASSIGN_FAILED')
    }
  }
  await delay(260)
  return ok({}, 'Service provider assigned.')
}

export async function updateMaintenanceDetails(id, updates) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      if (updates.completionFile instanceof File) {
        const fd = new FormData()
        fd.append('files', updates.completionFile)
        const res = await apiClient.post(`/maintenance/${id}/completion-images`, fd)
        if (res?.success) {
          return ok(
            res.data?.request ? mapBackendMaintenance(res.data.request) : {},
            'Completion photograph uploaded.',
          )
        }
        return fail(res?.message || 'Could not upload completion photograph.', 'UPLOAD_FAILED')
      }
      if (updates.actualCost !== undefined) {
        const res = await apiClient.post(`/maintenance/${id}/add-expense`, {
          amount: Number(updates.actualCost) || 0,
          description: updates.workNotes || 'Maintenance cost',
        })
        if (res?.success) return ok(mapBackendMaintenance(res.data), 'Maintenance details updated.')
      }
      const res = await apiClient.put(`/maintenance/${id}`, {
        owner_response: updates.ownerResponse,
        completion_notes: updates.workNotes,
      })
      if (res?.success) return ok(mapBackendMaintenance(res.data), 'Maintenance details updated.')
    } catch (error) {
      return fail(error.message || 'Could not update maintenance details.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(230)
  return ok({}, 'Maintenance details updated.')
}

export async function addMaintenanceNote(id, text) {
  if (!text?.trim()) return fail('Enter a note.', 'VALIDATION_ERROR')
  return updateMaintenanceDetails(id, { ownerResponse: text.trim() })
}

export async function getMaintenanceStats(ownerId) {
  const res = await listMaintenance({ ownerId })
  const items = res?.data || []
  return ok({
    total: items.length,
    submitted: items.filter((item) => item.status === 'Submitted').length,
    reviewing: items.filter((item) => item.status === 'Reviewing').length,
    assigned: items.filter((item) => item.status === 'Assigned').length,
    inProgress: items.filter((item) => item.status === 'In Progress').length,
    completed: items.filter((item) => item.status === 'Completed').length,
    rejected: items.filter((item) => item.status === 'Rejected').length,
    totalExpenses: items.reduce((sum, item) => sum + (item.actualCost || 0), 0),
  })
}
