export function normalizeApiBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '')
  if (!trimmed) return '/api/v1'
  if (trimmed.endsWith('/api/v1')) return trimmed
  if (trimmed.endsWith('/api')) return `${trimmed}/v1`
  return `${trimmed}/api/v1`
}

export function resolveBackendHealthUrl(apiBaseUrl) {
  const normalized = normalizeApiBaseUrl(apiBaseUrl)
  const origin = normalized.replace(/\/api\/v1$/, '')
  return origin ? `${origin}/api/health` : '/api/health'
}

const rawEnvBaseUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE_URL : ''

export const API_BASE_URL = normalizeApiBaseUrl(rawEnvBaseUrl)
export const BACKEND_HEALTH_URL = resolveBackendHealthUrl(API_BASE_URL)
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '')

export function resolveMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return ''
  let trimmed = rawUrl.trim()
  if (!trimmed) return ''
  if (/^(data:|blob:)/i.test(trimmed)) return trimmed
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.endsWith('?') ? trimmed.slice(0, -1) : trimmed
  }
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/api/v1/')) {
    return BACKEND_ORIGIN ? `${BACKEND_ORIGIN}${trimmed}` : trimmed
  }
  return trimmed
}
