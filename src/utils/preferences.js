const PREFIX = 'spm_user_preferences_'

export const defaultNotificationPrefs = {
  enquiries: true,
  payments: true,
  agreements: true,
  maintenance: true,
  rentReminders: true,
  agreementExpiry: true,
  productUpdates: false,
  emailDigest: true,
}

export const defaultPlatformPrefs = {
  timezone: 'Asia/Kolkata',
  currency: 'INR',
  dateFormat: 'DD MMM YYYY',
  language: 'English (India)',
  aiPreviews: true,
  reportSlaDays: 3,
  requireOwnerVerification: true,
}

export const defaultPrivacyPrefs = {
  showPhoneToContacts: true,
  allowProfileDiscovery: false,
  emailReceipts: true,
}

export function loadPreferences(userId) {
  if (!userId) return { notifications: { ...defaultNotificationPrefs }, platform: { ...defaultPlatformPrefs }, privacy: { ...defaultPrivacyPrefs } }
  try {
    const raw = localStorage.getItem(`${PREFIX}${userId}`)
    const parsed = raw ? JSON.parse(raw) : {}
    return {
      notifications: { ...defaultNotificationPrefs, ...(parsed.notifications || {}) },
      platform: { ...defaultPlatformPrefs, ...(parsed.platform || {}) },
      privacy: { ...defaultPrivacyPrefs, ...(parsed.privacy || {}) },
    }
  } catch {
    return { notifications: { ...defaultNotificationPrefs }, platform: { ...defaultPlatformPrefs }, privacy: { ...defaultPrivacyPrefs } }
  }
}

export function savePreferences(userId, preferences) {
  if (!userId) return
  localStorage.setItem(`${PREFIX}${userId}`, JSON.stringify(preferences))
}
