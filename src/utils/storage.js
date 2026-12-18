import { buildSeedDatabase } from '../data/mock'

const DB_KEY = 'spm_demo_db_v3'
const SESSION_KEY = 'spm_demo_session_v3'
const SETTINGS_KEY = 'spm_demo_settings_v3'

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function readDb() {
  if (!canUseStorage()) return buildSeedDatabase()
  try {
    const raw = window.localStorage.getItem(DB_KEY)
    if (!raw) {
      const seed = buildSeedDatabase()
      window.localStorage.setItem(DB_KEY, JSON.stringify(seed))
      return seed
    }
    const db = JSON.parse(raw)
    if (!db?.version || db.version !== 3) {
      const seed = buildSeedDatabase()
      window.localStorage.setItem(DB_KEY, JSON.stringify(seed))
      return seed
    }
    return db
  } catch {
    return buildSeedDatabase()
  }
}

export function writeDb(db) {
  if (!canUseStorage()) return db
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db))
    window.dispatchEvent(new CustomEvent('spm:db-updated'))
  } catch (error) {
    console.warn('Demo data could not be saved. Local storage may be full.', error)
  }
  return db
}

export function updateDb(updater) {
  const db = readDb()
  const next = updater(db) || db
  writeDb(next)
  return next
}

export function resetDb() {
  if (!canUseStorage()) return
  const seed = buildSeedDatabase()
  window.localStorage.setItem(DB_KEY, JSON.stringify(seed))
  window.localStorage.removeItem(SESSION_KEY)
}

export function getSessionUserId() {
  if (!canUseStorage()) return null
  return window.localStorage.getItem(SESSION_KEY) || window.sessionStorage.getItem(SESSION_KEY)
}

export function setSessionUserId(id, remember = true) {
  if (!canUseStorage()) return
  if (!id) {
    window.localStorage.removeItem(SESSION_KEY)
    window.sessionStorage.removeItem(SESSION_KEY)
    return
  }
  if (remember) {
    window.localStorage.setItem(SESSION_KEY, id)
    window.sessionStorage.removeItem(SESSION_KEY)
  } else {
    window.sessionStorage.setItem(SESSION_KEY, id)
    window.localStorage.removeItem(SESSION_KEY)
  }
}

export function readSettings() {
  if (!canUseStorage()) return null
  try {
    return JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null')
  } catch {
    return null
  }
}

export function writeSettings(settings) {
  if (!canUseStorage()) return
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

export function nextId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}
