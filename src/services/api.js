import { readDb } from '../utils/storage'

export const MOCK_DELAY = 180

export const delay = (ms = MOCK_DELAY) => new Promise((resolve) => setTimeout(resolve, ms))

export const ok = (data, message = '') => ({ success: true, data, message, meta: { mock: true, at: new Date().toISOString() } })

export const fail = (message = 'Something went wrong.', code = 'REQUEST_FAILED') => ({
  success: false,
  data: null,
  message,
  error: { code, message },
  meta: { mock: true, at: new Date().toISOString() },
})

export function sanitizeUser(user) {
  if (!user) return null
  const { password, ...safe } = user
  return safe
}

export function getDb() {
  return readDb()
}

export function findUser(db, id) {
  return db.users.find((user) => user.id === id)
}

export function findProperty(db, id) {
  return db.properties.find((property) => property.id === id)
}

export function safeUsers(users) {
  return users.map(sanitizeUser)
}

export function includesText(value, search) {
  return String(value || '').toLowerCase().includes(String(search || '').toLowerCase())
}

// Axios integration note:
// Replace the mock implementation inside each service with an apiClient call.
// All methods already return { success, data, message, error? }.
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'
