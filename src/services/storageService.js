import { delay, getDb, ok, fail } from './api'
import { writeDb } from '../utils/storage'
import apiClient from './http'

export function storageStatus(percentUsed) {
  if (percentUsed >= 100) {
    return { level: 'critical', label: 'Uploads restricted', tone: 'danger', description: 'Storage is full. Uploads are restricted until files are removed.' }
  }
  if (percentUsed >= 95) {
    return { level: 'critical', label: 'Critical usage', tone: 'danger', description: 'Immediate cleanup is required. Uploads should be restricted at 100%.' }
  }
  if (percentUsed >= 85) {
    return { level: 'high', label: 'High usage', tone: 'warning', description: 'Storage is nearing capacity. Review large files and retention rules.' }
  }
  if (percentUsed >= 70) {
    return { level: 'warning', label: 'Warning', tone: 'warning', description: 'Usage has crossed the 70% warning threshold. Plan a cleanup soon.' }
  }
  return { level: 'healthy', label: 'Healthy', tone: 'success', description: 'Storage usage is within the healthy range.' }
}

const BUCKET_COLORS = {
  'property-images': '#0ea5e9',
  'owner-upi-qr': '#10b981',
  'property-documents': '#6366f1',
  'agreement-documents': '#8b5cf6',
  'payment-proofs': '#f59e0b',
  'maintenance-images': '#ef4444',
  'profile-images': '#14b8a6',
}

export async function getStorageOverview() {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const [sumRes, filesRes] = await Promise.all([
        apiClient.get('/storage/summary'),
        apiClient.get('/storage/files'),
      ])
      if (sumRes?.success && filesRes?.success) {
        const s = sumRes.data || {}
        const rows = filesRes.data || []
        const totalGB = Math.round(((s.quota_bytes || 10737418240) / (1024 ** 3)) * 10) / 10
        const usedGB = Math.round(((s.used_bytes || 0) / (1024 ** 3)) * 1000) / 1000
        const availableGB = Math.max(0, Math.round((totalGB - usedGB) * 1000) / 1000)
        const percentUsed = Number(s.usage_percent || 0)
        const bucketAgg = {}
        for (const r of rows) {
          const b = r.storage_bucket || 'other'
          if (!bucketAgg[b]) bucketAgg[b] = { name: b, bytes: 0, files: 0, color: BUCKET_COLORS[b] || '#64748b' }
          bucketAgg[b].bytes += Number(r.file_size || 0)
          bucketAgg[b].files += 1
        }
        const breakdown = Object.values(bucketAgg).map((item) => ({
          name: item.name,
          value: Math.round((item.bytes / (1024 ** 3)) * 10000) / 10000,
          files: item.files,
          color: item.color,
        }))
        const largeFiles = [...rows]
          .sort((a, b) => Number(b.file_size || 0) - Number(a.file_size || 0))
          .slice(0, 5)
          .map((r) => ({
            id: r.id,
            name: r.file_name || r.storage_path?.split('/').pop() || r.id,
            category: r.storage_bucket,
            type: r.file_type || 'application/octet-stream',
            sizeMB: Math.round((Number(r.file_size || 0) / (1024 * 1024)) * 100) / 100,
          }))
        return ok({
          totalGB,
          usedGB,
          availableGB,
          percentUsed,
          status: storageStatus(percentUsed),
          fileCount: Number(s.file_count || rows.length),
          breakdown,
          largeFiles,
        })
      }
    } catch {}
  }
  await delay(130)
  const db = getDb()
  const usedGB = db.storageFiles.reduce((sum, file) => sum + file.sizeMB, 0) / 1024
  const seedBase = db.storage.usedGB || usedGB
  const percentUsed = Math.min(100, Math.round((seedBase / db.storage.totalGB) * 1000) / 10)
  return ok({
    ...db.storage,
    usedGB: Math.round(seedBase * 10) / 10,
    availableGB: Math.round((db.storage.totalGB - seedBase) * 10) / 10,
    percentUsed,
    status: storageStatus(percentUsed),
    fileCount: db.storageFiles.length,
    largeFiles: [...db.storageFiles].sort((a, b) => b.sizeMB - a.sizeMB).slice(0, 5),
  })
}

export async function listStorageFiles({ category = 'all', search = '', sort = 'largest' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const res = await apiClient.get('/storage/files')
      if (res?.success) {
        let files = (res.data || []).map((r) => ({
          id: r.id,
          name: r.file_name || r.storage_path?.split('/').pop() || r.id,
          category: r.storage_bucket || 'other',
          type: r.file_type || 'application/octet-stream',
          sizeMB: Math.round((Number(r.file_size || 0) / (1024 * 1024)) * 1000) / 1000,
          visibility: ['property-images', 'profile-images', 'avatars'].includes(r.storage_bucket) ? 'Public' : 'Private',
          propertyId: r.property_id,
          ownerId: r.user_id,
          transactionId: r.transaction_id,
          storagePath: r.storage_path,
          uploadedAt: r.created_at,
        }))
        if (category !== 'all') files = files.filter((file) => file.category === category)
        if (search) {
          const q = search.toLowerCase()
          files = files.filter((file) =>
            [file.name, file.category, file.storagePath, file.propertyId].join(' ').toLowerCase().includes(q),
          )
        }
        const sorters = {
          largest: (a, b) => b.sizeMB - a.sizeMB,
          smallest: (a, b) => a.sizeMB - b.sizeMB,
          newest: (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt),
          oldest: (a, b) => new Date(a.uploadedAt) - new Date(b.uploadedAt),
          name: (a, b) => a.name.localeCompare(b.name),
        }
        files = [...files].sort(sorters[sort] || sorters.largest)
        return ok(files, `${files.length} files loaded.`)
      }
    } catch {}
  }
  await delay(120)
  const db = getDb()
  let files = [...db.storageFiles]
  if (category !== 'all') files = files.filter((file) => file.category === category)
  if (search) {
    const q = search.toLowerCase()
    files = files.filter((file) =>
      [file.name, file.category, file.storagePath, file.propertyId].join(' ').toLowerCase().includes(q),
    )
  }
  const sorters = {
    largest: (a, b) => b.sizeMB - a.sizeMB,
    smallest: (a, b) => a.sizeMB - b.sizeMB,
    newest: (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt),
    oldest: (a, b) => new Date(a.uploadedAt) - new Date(b.uploadedAt),
    name: (a, b) => a.name.localeCompare(b.name),
  }
  files = [...files].sort(sorters[sort] || sorters.largest)
  return ok(files, `${files.length} sample files loaded.`)
}

export async function deleteStorageFile(id) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const res = await apiClient.delete(`/storage/files/${id}`)
      if (res?.success) return ok(null, res.message || 'Storage file removed.')
      return fail(res?.message || 'Could not remove file.')
    } catch (error) {
      return fail(error.message || 'Could not remove file.', error.code)
    }
  }
  await delay(280)
  const db = getDb()
  const file = db.storageFiles.find((item) => item.id === id)
  if (!file) return ok(null, 'File not found.')
  const sizeGB = file.sizeMB / 1024
  const nextStorage = {
    ...db.storage,
    usedGB: Math.max(0, Math.round((db.storage.usedGB - sizeGB) * 10) / 10),
    totalFiles: Math.max(0, db.storage.totalFiles - 1),
  }
  writeDb({
    ...db,
    storage: nextStorage,
    storageFiles: db.storageFiles.filter((item) => item.id !== id),
  })
  return ok({ removed: file.name }, 'File deletion simulated in demo mode. No real storage object was deleted.')
}

export async function getStorageFile(id) {
  await delay(100)
  const db = getDb()
  return ok(db.storageFiles.find((item) => item.id === id) || null)
}
