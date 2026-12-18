import apiClient from './http'
import { firebaseVapidKey, getFirebaseMessaging } from '../config/firebase'

let messagingPromise = null

async function getMessaging() {
  if (!firebaseVapidKey) return null
  if (!messagingPromise) {
    messagingPromise = (async () => {
      const messaging = await getFirebaseMessaging()
      if (!messaging) return null
      const { getToken, onMessage } = await import('firebase/messaging')
      return { messaging, getToken, onMessage }
    })()
  }
  return messagingPromise
}

export async function requestPushPermission() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return { supported: false, granted: false, reason: 'Browser push notifications are unavailable.' }
  }
  const messaging = await getMessaging()
  if (!messaging) {
    return { supported: true, granted: false, reason: 'Firebase browser configuration is incomplete.' }
  }
  const permission = await Notification.requestPermission()
  return { supported: true, granted: permission === 'granted', reason: permission === 'denied' ? 'Notification permission was denied.' : '' }
}

export async function registerPushToken() {
  const messaging = await getMessaging()
  if (!messaging) return { registered: false, reason: 'Firebase browser configuration is incomplete.' }
  if (Notification.permission !== 'granted') return { registered: false, reason: 'Notification permission is not granted.' }
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
  const token = await messaging.getToken({
    vapidKey: firebaseVapidKey,
    serviceWorkerRegistration: registration,
  })
  if (!token) return { registered: false, reason: 'Firebase did not return a device token.' }
  await apiClient.post('/notifications/register-device', { token, platform: 'browser' })
  localStorage.setItem(PUSH_TOKEN_KEY, token)
  return { registered: true, token }
}

export function listenForForegroundMessages(handler) {
  getMessaging().then((messaging) => {
    if (messaging) messaging.onMessage(messaging.messaging, handler)
  })
}

const PUSH_TOKEN_KEY = 'rentora_fcm_token'

export async function refreshPushToken() {
  const messaging = await getMessaging()
  if (!messaging || Notification.permission !== 'granted') return { registered: false, reason: 'Push is not enabled.' }
  const registration = await navigator.serviceWorker.ready
  const token = await messaging.getToken({ vapidKey: firebaseVapidKey, serviceWorkerRegistration: registration })
  if (!token) return { registered: false, reason: 'Firebase did not return a token.' }
  const previous = localStorage.getItem(PUSH_TOKEN_KEY)
  if (previous !== token) {
    await apiClient.post('/notifications/register-device', { token, platform: 'WEB', device_id: navigator.userAgent })
    localStorage.setItem(PUSH_TOKEN_KEY, token)
  }
  return { registered: true, token }
}

export async function unregisterPushToken() {
  const token = localStorage.getItem(PUSH_TOKEN_KEY)
  if (token) {
    try {
      await apiClient.delete(`/notifications/devices/${encodeURIComponent(token)}`)
    } catch {}
  }
  localStorage.removeItem(PUSH_TOKEN_KEY)
  return { unregistered: Boolean(token) }
}
