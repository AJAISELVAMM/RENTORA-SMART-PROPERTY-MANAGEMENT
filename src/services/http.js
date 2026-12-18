import axios from 'axios'
import { setSessionUserId } from '../utils/storage'
import { API_BASE_URL, resolveMediaUrl } from './apiConfig'
import { markBackendReady, markBackendUnready } from './backendHealth'

export const ACCESS_TOKEN_KEY = 'rentora_access_token'
export const REFRESH_TOKEN_KEY = 'rentora_refresh_token'
export const AUTH_NOTICE_KEY = 'rentora_auth_notice'

const AUTH_SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/forgot-password',
  '/auth/reset-password',
]

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

export function setStoredTokens(tokens) {
  if (!tokens || typeof window === 'undefined') return
  if (tokens.access_token) {
    window.localStorage.setItem(ACCESS_TOKEN_KEY, tokens.access_token)
    apiClient.defaults.headers.Authorization = `Bearer ${tokens.access_token}`
  }
  if (tokens.refresh_token) {
    window.localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refresh_token)
  }
}

export function clearStoredAuth(noticeMessage = '') {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(ACCESS_TOKEN_KEY)
    window.localStorage.removeItem(REFRESH_TOKEN_KEY)
    if (noticeMessage) {
      window.sessionStorage.setItem(AUTH_NOTICE_KEY, noticeMessage)
    }
  }
  delete apiClient.defaults.headers.Authorization
  setSessionUserId(null)
}

function shouldSkipRefresh(url = '') {
  return AUTH_SKIP_REFRESH_PATHS.some((path) => String(url).includes(path))
}

let refreshPromise = null

export async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    if (typeof window === 'undefined') return null
    const refreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY)
    if (!refreshToken) {
      clearStoredAuth('Your session has expired. Please sign in again.')
      window.dispatchEvent(
        new CustomEvent('rentora:session-expired', {
          detail: { message: 'Your session has expired. Please sign in again.' },
        }),
      )
      return null
    }
    try {
      const response = await axios.post(
        `${API_BASE_URL}/auth/refresh`,
        { refresh_token: refreshToken },
        {
          timeout: 20000,
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
        },
      )
      const tokens = response?.data?.data
      if (response?.data?.success && tokens?.access_token) {
        setStoredTokens(tokens)
        return tokens.access_token
      }
      throw new Error('Token refresh returned an invalid response.')
    } catch {
      const msg = 'Your session has expired. Please sign in again.'
      clearStoredAuth(msg)
      window.dispatchEvent(new CustomEvent('rentora:session-expired', { detail: { message: msg } }))
      return null
    } finally {
      refreshPromise = null
    }
  })()

  return refreshPromise
}

apiClient.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(ACCESS_TOKEN_KEY) : null
  if (token && !config._skipAuthHeader) {
    config.headers.Authorization = `Bearer ${token}`
  }
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type']
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => {
    markBackendReady()
    return response.data
  },
  async (error) => {
    const originalConfig = error.config
    const status = error.response?.status || 0

    if (!error.response || status >= 502) {
      markBackendUnready()
    } else if (status > 0 && status < 500) {
      markBackendReady()
    }

    if (
      status === 401 &&
      originalConfig &&
      !originalConfig._retry &&
      !originalConfig._skipAuthRefresh &&
      !shouldSkipRefresh(originalConfig.url)
    ) {
      const hadSessionToken =
        typeof window !== 'undefined' &&
        Boolean(window.localStorage.getItem(ACCESS_TOKEN_KEY) || window.localStorage.getItem(REFRESH_TOKEN_KEY))
      if (hadSessionToken) {
        originalConfig._retry = true
        const nextAccessToken = await refreshAccessToken()
        if (nextAccessToken) {
          originalConfig.headers = originalConfig.headers || {}
          originalConfig.headers.Authorization = `Bearer ${nextAccessToken}`
          return apiClient.request(originalConfig)
        }
        return Promise.reject({
          status: 401,
          message: 'Your session has expired. Please sign in again.',
          code: 'SESSION_EXPIRED',
        })
      }
    }

    return Promise.reject({
      status,
      isNetworkError: !error.response,
      isTimeout: error.code === 'ECONNABORTED' || String(error.message || '').toLowerCase().includes('timeout'),
      message: error.response?.data?.detail || error.response?.data?.message || error.message || 'Network request failed.',
      code: error.response?.data?.code || (error.response ? 'REQUEST_ERROR' : 'NETWORK_ERROR'),
    })
  },
)

export async function fetchAuthorizedBlobUrl(pathOrUrl) {
  if (!pathOrUrl) return ''
  if (/^(https?:|data:|blob:)/i.test(pathOrUrl) || pathOrUrl.startsWith('/images/')) {
    return pathOrUrl
  }
  if (pathOrUrl.startsWith('/uploads/')) {
    return resolveMediaUrl(pathOrUrl)
  }
  let token = localStorage.getItem(ACCESS_TOKEN_KEY)
  if (!token && localStorage.getItem(REFRESH_TOKEN_KEY)) {
    token = await refreshAccessToken()
  }
  const baseUrl = API_BASE_URL.replace(/\/$/, '')
  let normalized = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`
  if (normalized.startsWith('/api/v1/')) {
    normalized = normalized.slice('/api/v1'.length)
  }
  const targetUrl = `${baseUrl}${normalized}`
  let res = await fetch(targetUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (res.status === 401 && (token || localStorage.getItem(REFRESH_TOKEN_KEY))) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      token = refreshed
      res = await fetch(targetUrl, {
        headers: { Authorization: `Bearer ${token}` },
      })
    }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.detail || err?.message || 'Could not load protected file')
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}

export default apiClient
