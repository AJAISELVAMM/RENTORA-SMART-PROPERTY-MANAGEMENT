import { delay, fail, getDb, ok } from './api'
import { nextId, writeDb } from '../utils/storage'
import apiClient, { fetchAuthorizedBlobUrl } from './http'

function mapBackendDocument(d) {
  return {
    id: d.id,
    name: d.file_name,
    type: d.document_type,
    propertyId: d.property_id,
    ownerId: d.owner_id,
    tenantId: null,
    visibility: d.is_private ? 'Private' : 'Shared',
    fileName: d.file_name,
    fileSize: Number(d.file_size || 0),
    mimeType: d.mime_type || 'application/pdf',
    uploadedAt: d.created_at ? String(d.created_at).slice(0, 10) : '',
    uploadedBy: d.uploaded_by_name || d.uploaded_by || 'Authorized user',
    expiryDate: d.expiry_date ? String(d.expiry_date).slice(0, 10) : '',
    status: 'Active',
    notes: '',
    versions: Array.isArray(d.versions) ? d.versions : [],
    accessHistory: Array.isArray(d.access_history) ? d.access_history : [],
    property: d.property_summary || (d.property_id ? { id: d.property_id, title: 'Property' } : null),
  }
}

function enrich(db, document) {
  const property = db.properties.find((item) => item.id === document.propertyId)
  return {
    ...document,
    property: property ? { id: property.id, title: property.title } : null,
  }
}

export async function listDocuments({ ownerId, tenantId, propertyId, type = 'all', status = 'all', search = '' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/documents')
      if (response?.success) {
        let items = (response.data || []).map(mapBackendDocument)
        if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
        if (type !== 'all') items = items.filter((item) => item.type === type)
        if (status !== 'all') items = items.filter((item) => item.status === status)
        if (search) {
          const q = search.toLowerCase()
          items = items.filter((item) => [item.name, item.fileName, item.type].join(' ').toLowerCase().includes(q))
        }
        items.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
        return ok(items, `${items.length} documents loaded.`)
      }
    } catch {
      return ok([], 'Could not load documents.')
    }
  }
  await delay()
  const db = getDb()
  let items = [...db.documents]
  if (ownerId) items = items.filter((item) => item.ownerId === ownerId)
  if (tenantId) items = items.filter((item) => item.tenantId === tenantId)
  if (propertyId) items = items.filter((item) => item.propertyId === propertyId)
  if (type !== 'all') items = items.filter((item) => item.type === type)
  if (status !== 'all') items = items.filter((item) => item.status === status)
  if (search) {
    const q = search.toLowerCase()
    items = items.filter((item) => [item.name, item.fileName, item.type].join(' ').toLowerCase().includes(q))
  }
  items = items.map((item) => enrich(db, item)).sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
  return ok(items, `${items.length} documents loaded.`)
}

export async function uploadDocument({ ownerId, tenantId = null, propertyId, type, name, fileName, fileSize, mimeType, expiryDate = '', notes = '', uploadedBy = '', file = null }) {
  if (localStorage.getItem('rentora_access_token')) {
    if (!(file instanceof File)) {
      return fail('Please select a valid PDF or scanned image file.', 'VALIDATION_ERROR')
    }
    try {
      const formData = new FormData()
      formData.append('document_type', type)
      if (propertyId) formData.append('property_id', propertyId)
      if (name?.trim()) formData.append('document_name', name.trim())
      if (expiryDate) formData.append('expiry_date', expiryDate)
      formData.append('is_private', 'true')
      formData.append('file', file)
      const response = await apiClient.post('/documents/upload', formData)
      if (response?.success) return ok(mapBackendDocument(response.data), 'Document uploaded and saved securely.')
    } catch (error) {
      return fail(error.message || 'Could not upload document.', error.code || 'UPLOAD_FAILED')
    }
  }
  await delay(450)
  if (!fileName) return fail('Choose a file to upload.', 'VALIDATION_ERROR')
  if (!type) return fail('Choose a document type.', 'VALIDATION_ERROR')
  if (!propertyId) return fail('Choose the related property.', 'VALIDATION_ERROR')
  const db = getDb()
  const document = {
    id: nextId('d'),
    name: name || fileName,
    type,
    propertyId,
    ownerId,
    tenantId,
    visibility: 'Private',
    fileName,
    fileSize: Number(fileSize) || 0,
    mimeType: mimeType || 'application/pdf',
    uploadedAt: new Date().toISOString().slice(0, 10),
    uploadedBy,
    expiryDate,
    status: 'Active',
    notes,
    versions: [{ version: 1, fileName, uploadedAt: new Date().toISOString().slice(0, 10), size: Number(fileSize) || 0, uploadedBy }],
    accessHistory: [{ user: uploadedBy, action: 'Uploaded', at: new Date().toISOString() }],
  }
  writeDb({ ...db, documents: [document, ...db.documents] })
  return ok(enrich(getDb(), document), 'Document metadata saved.')
}

export async function deleteDocument(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      await apiClient.delete(`/documents/${id}`)
      return ok(null, 'Document record removed.')
    } catch (error) {
      return fail(error.message || 'Could not delete document.', error.code || 'DELETE_FAILED')
    }
  }
  await delay(240)
  const db = getDb()
  writeDb({ ...db, documents: db.documents.filter((item) => item.id !== id) })
  return ok(null, 'Document record removed.')
}

export async function downloadDocumentFile(id, fileName = 'document', { inline = false } = {}) {
  try {
    const blob = await apiClient.get(`/documents/${id}/download`, {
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
      a.download = fileName || 'document'
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
    }
    return ok(true, 'Document downloaded.')
  } catch (error) {
    return fail(error.message || 'Could not download document.', error.code || 'DOWNLOAD_FAILED')
  }
}

export async function fetchDocumentPreviewBlobUrl(id) {
  try {
    const url = await fetchAuthorizedBlobUrl(`/documents/${id}/download?inline=true`)
    return ok(url)
  } catch (error) {
    return fail(error.message || 'Could not load document preview.', error.code || 'PREVIEW_FAILED')
  }
}

export async function replaceDocumentFile(id, file) {
  if (!(file instanceof File)) return fail('Choose a valid file to upload.', 'VALIDATION_ERROR')
  try {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post(`/documents/${id}/replace`, formData)
    if (response?.success) return ok(mapBackendDocument(response.data), 'Document updated.')
  } catch (error) {
    return fail(error.message || 'Could not update document.', error.code || 'UPLOAD_FAILED')
  }
  return fail('Could not update document.', 'UPLOAD_FAILED')
}

export async function recordDocumentAccess(id, user, action = 'Viewed') {
  if (localStorage.getItem('rentora_access_token')) return
  const db = getDb()
  const document = db.documents.find((item) => item.id === id)
  if (!document) return
  writeDb({
    ...db,
    documents: db.documents.map((item) =>
      item.id === id
        ? { ...item, accessHistory: [{ user, action, at: new Date().toISOString() }, ...(item.accessHistory || [])].slice(0, 12) }
        : item,
    ),
  })
}

export async function getDocumentStats({ ownerId, tenantId } = {}) {
  const res = await listDocuments({ ownerId, tenantId })
  const items = res?.data || []
  return ok({
    total: items.length,
    private: items.filter((item) => item.visibility === 'Private').length,
    expiring: items.filter((item) => item.status === 'Expiring Soon').length,
    pendingReview: items.filter((item) => item.status === 'Pending Review').length,
    totalBytes: items.reduce((sum, item) => sum + (item.fileSize || 0), 0),
  })
}
