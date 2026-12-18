import { delay, getDb, ok } from './api'
import apiClient from './http'
import { loadPreferences, savePreferences } from '../utils/preferences'
import { writeDb } from '../utils/storage'

function resolveRoleFromToken(explicitRole) {
  if (explicitRole) return String(explicitRole).toLowerCase()
  try {
    const token = localStorage.getItem('rentora_access_token')
    if (!token) return ''
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return String(payload?.role || '').toLowerCase()
  } catch {
    return ''
  }
}

function notificationLink(n, roleHint = '') {
  const metaRoute = n.metadata_json?.primary_route
  if (metaRoute) return metaRoute

  const ref = String(n.reference_type || '').toLowerCase()
  const refId = n.reference_id || ''
  const role = resolveRoleFromToken(roleHint)

  if (role === 'owner') {
    if (ref === 'purchase') return refId ? `/owner/purchases?purchase=${refId}` : '/owner/purchases'
    if (ref === 'rental_request') return '/owner/rental-management?tab=requests'
    if (ref === 'billing' || ref === 'rental') return '/owner/rental-management?tab=tenants'
    if (ref === 'payment') return '/owner/rental-management?tab=payments'
    if (ref === 'maintenance') return '/owner/maintenance'
    if (ref === 'agreement') return refId ? `/owner/rental-management?tab=agreements&agreementId=${refId}` : '/owner/rental-management?tab=agreements'
    if (ref === 'sale_agreement') return '/owner/agreements'
    if (ref === 'visit') return refId ? `/owner/visits?visit=${refId}` : '/owner/visits'
    if (ref === 'enquiry') return refId ? `/owner/enquiries?enquiry=${refId}` : '/owner/enquiries'
    if (ref === 'property') return refId ? `/owner/properties/${refId}` : '/owner/properties'
    return '/owner/dashboard'
  }
  if (role === 'admin') {
    if (ref === 'property') return '/admin/properties'
    return '/admin/dashboard'
  }
  if (ref === 'purchase') return refId ? `/user/purchases?purchase=${refId}` : '/user/purchases'
  if (ref === 'rental_request') return '/user/rentals?tab=rentals'
  if (ref === 'billing' || ref === 'rental') return '/user/rentals?tab=pay-rent'
  if (ref === 'payment') return '/user/rentals?tab=history'
  if (ref === 'maintenance') return '/user/maintenance'
  if (ref === 'agreement') return refId ? `/user/rentals?tab=agreements&agreementId=${refId}` : '/user/rentals?tab=agreements'
  if (ref === 'sale_agreement') return '/user/documents'
  if (ref === 'visit') return refId ? `/user/visits?visit=${refId}` : '/user/visits'
  if (ref === 'enquiry') return refId ? `/user/enquiries?enquiry=${refId}` : '/user/enquiries'
  if (ref === 'property') return refId ? `/user/properties/${refId}` : '/user/discover'
  return ''
}

function mapCategory(notificationType) {
  const raw = String(notificationType || 'system').toUpperCase()
  if (raw === 'RENT_DUE' || raw === 'RENT') return 'rent'
  if (raw === 'EXPIRY' || raw === 'AGREEMENT_EXPIRY') return 'expiry'
  if (raw === 'RENTAL') return 'agreement'
  return raw.toLowerCase()
}

function mapBackendNotification(n, roleHint = '') {
  const meta = n.metadata_json && typeof n.metadata_json === 'object' ? n.metadata_json : {}
  return {
    id: n.id,
    userId: n.user_id,
    recipientRole: n.recipient_role || '',
    tenancyId: n.tenancy_id || '',
    propertyId: n.property_id || meta.property_id || '',
    agreementId: n.agreement_id || meta.agreement_id || '',
    billingPeriod: n.billing_period || meta.billing_period || '',
    eventKey: n.event_key || '',
    scheduledDate: n.scheduled_date || '',
    title: n.title,
    message: n.message,
    category: mapCategory(n.notification_type),
    referenceType: n.reference_type || '',
    referenceId: n.reference_id || '',
    read: Boolean(n.is_read),
    createdAt: n.created_at || '',
    link: notificationLink(n, roleHint),
    priority: meta.priority || 'normal',
    metadata: meta,
    actions: Array.isArray(meta.actions) ? meta.actions : [],
  }
}

export async function listNotifications(userId, { category = 'all', unreadOnly = false, role = '' } = {}) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/notifications')
      if (response?.success) {
        let items = (response.data || []).map((item) => mapBackendNotification(item, role))
        if (category !== 'all') items = items.filter((item) => item.category === category)
        if (unreadOnly) items = items.filter((item) => !item.read)
        items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        return ok(items, `${items.length} notifications loaded.`)
      }
    } catch {
      return ok([], 'Could not load notifications.')
    }
  }
  await delay(80)
  const db = getDb()
  let items = db.notifications.filter((item) => item.userId === userId)
  if (category !== 'all') items = items.filter((item) => item.category === category)
  if (unreadOnly) items = items.filter((item) => !item.read)
  items = items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  return ok(items, `${items.length} notifications loaded.`)
}

export async function getUnreadCount(userId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      const response = await apiClient.get('/notifications/unread-count')
      if (response?.success) return Number(response.data?.count || 0)
    } catch {
      return 0
    }
  }
  const db = getDb()
  return db.notifications.filter((item) => item.userId === userId && !item.read).length
}

export async function markAsRead(id, userId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      await apiClient.put(`/notifications/${id}/read`)
      return ok({ id }, 'Notification marked as read.')
    } catch {
      return ok(null)
    }
  }
  const db = getDb()
  const existing = db.notifications.find((item) => item.id === id && item.userId === userId)
  if (!existing) return ok(null)
  writeDb({
    ...db,
    notifications: db.notifications.map((item) =>
      item.id === id && item.userId === userId ? { ...item, read: true } : item,
    ),
  })
  return ok({ id }, 'Notification marked as read.')
}

export async function markAllAsRead(userId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      await apiClient.put('/notifications/read-all')
      return ok(null, 'All notifications marked as read.')
    } catch {
      return ok(null)
    }
  }
  await delay(100)
  const db = getDb()
  writeDb({
    ...db,
    notifications: db.notifications.map((item) => (item.userId === userId ? { ...item, read: true } : item)),
  })
  return ok(null, 'All notifications marked as read.')
}

export async function deleteNotification(id, userId) {
  if (localStorage.getItem('rentora_access_token')) {
    try {
      await apiClient.delete(`/notifications/${id}`)
      return ok(null, 'Notification removed.')
    } catch {
      return ok(null)
    }
  }
  await delay(100)
  const db = getDb()
  writeDb({
    ...db,
    notifications: db.notifications.filter((item) => !(item.id === id && item.userId === userId)),
  })
  return ok(null, 'Notification removed.')
}

export async function getNotificationPreferences(userId) {
  try {
    const backend = await apiClient.get('/notifications/preferences')
    if (backend?.success && backend.data) {
      const prefs = loadPreferences(userId)
      return ok({
        notifications: {
          ...prefs.notifications,
          payments: backend.data.payment_notifications,
          maintenance: backend.data.maintenance_notifications,
          agreements: backend.data.agreement_notifications,
          enquiries: backend.data.enquiry_notifications,
          rentReminders: backend.data.rent_due_reminders,
          productUpdates: backend.data.general_updates,
        },
        platform: prefs.platform,
        privacy: prefs.privacy,
      })
    }
  } catch {
    // Fallback to local preferences if backend is unavailable.
  }
  return ok(loadPreferences(userId))
}

export async function putNotificationPreferences(userId, preferences) {
  savePreferences(userId, preferences)
  try {
    const payload = {
      payment_notifications: Boolean(preferences.notifications?.payments),
      maintenance_notifications: Boolean(preferences.notifications?.maintenance),
      agreement_notifications: Boolean(preferences.notifications?.agreements),
      enquiry_notifications: Boolean(preferences.notifications?.enquiries),
      rent_due_reminders: Boolean(preferences.notifications?.rentReminders),
      general_updates: Boolean(preferences.notifications?.productUpdates),
    }
    const backend = await apiClient.put('/notifications/preferences', payload)
    if (backend?.success) return ok(preferences, 'Notification preferences saved.')
  } catch {
    // Local fallback
  }
  return ok(preferences, 'Notification preferences saved locally.')
}

export const pushService = {
  requestPermission: async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      return { supported: false, granted: false, reason: 'Browser push notifications are unavailable.' }
    }
    const permission = await Notification.requestPermission()
    return { supported: true, granted: permission === 'granted', reason: permission === 'denied' ? 'Notification permission was denied.' : '' }
  },
  registerToken: async () => ({ registered: false, reason: 'Firebase Web SDK is configured in the push service module.' }),
}
