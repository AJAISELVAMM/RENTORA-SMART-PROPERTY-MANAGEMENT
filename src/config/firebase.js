import { getApps, initializeApp } from 'firebase/app'

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
}

export const firebaseVapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || ''

export const firebaseApp = getApps().length
  ? getApps()[0]
  : firebaseConfig.apiKey
    ? initializeApp(firebaseConfig)
    : null

let analyticsPromise

export async function getFirebaseAnalytics() {
  if (typeof window === 'undefined' || !firebaseApp) return null
  if (!firebaseConfig.measurementId) return null
  if (!analyticsPromise) {
    analyticsPromise = import('firebase/analytics')
      .then(({ isSupported, getAnalytics }) =>
        isSupported().then((supported) => (supported ? getAnalytics(firebaseApp) : null)),
      )
      .catch(() => null)
  }
  return analyticsPromise
}

let messagingPromise

export async function getFirebaseMessaging() {
  if (typeof window === 'undefined' || !firebaseApp) return null
  if (!('serviceWorker' in navigator) || !('Notification' in window)) return null
  if (!messagingPromise) {
    messagingPromise = import('firebase/messaging')
      .then(({ getMessaging }) => getMessaging(firebaseApp))
      .catch(() => null)
  }
  return messagingPromise
}
