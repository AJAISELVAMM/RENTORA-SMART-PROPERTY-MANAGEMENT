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
