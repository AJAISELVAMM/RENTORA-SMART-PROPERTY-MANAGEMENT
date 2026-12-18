import axios from 'axios'
import { BACKEND_HEALTH_URL } from './apiConfig.js'

export const DEFAULT_STARTUP_TIMEOUT_MS = 105_000
export const DEFAULT_ATTEMPT_TIMEOUT_MS = 10_000
export const DEFAULT_RETRY_DELAYS_MS = [1500, 2000, 3000, 4500, 6000]
export const DEFAULT_READY_TTL_MS = 60_000
export const DEFAULT_WAKING_NOTICE_DELAY_MS = 350
export const DEFAULT_MAX_ATTEMPTS = 30

export class BackendWakeError extends Error {
  constructor(message, { code = 'BACKEND_UNAVAILABLE', status = 0, retryable = true } = {}) {
    super(message)
    this.name = 'BackendWakeError'
    this.code = code
    this.status = status
    this.retryable = retryable
    this.isBackendUnavailable = true
  }
}

let lastReadyAt = 0
let inFlightWakePromise = null
let isCurrentlyWaking = false
const wakingSubscribers = new Set()

function notifyWakingSubscribers(waking) {
  isCurrentlyWaking = Boolean(waking)
  for (const listener of wakingSubscribers) {
    try {
      listener(isCurrentlyWaking)
    } catch {
      // Ignore listener errors so wake-up continues cleanly.
    }
  }
}

export function markBackendReady(now = Date.now()) {
  lastReadyAt = now
  if (isCurrentlyWaking) {
    notifyWakingSubscribers(false)
  }
}

export function markBackendUnready() {
  lastReadyAt = 0
}

export function isBackendRecentlyReady(readyTtlMs = DEFAULT_READY_TTL_MS, now = Date.now()) {
  return lastReadyAt > 0 && now - lastReadyAt < readyTtlMs
}

export function resetBackendHealthState() {
  lastReadyAt = 0
  inFlightWakePromise = null
  isCurrentlyWaking = false
  wakingSubscribers.clear()
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function defaultHealthRequester(healthUrl, timeoutMs) {
  const response = await axios.get(healthUrl, {
    timeout: timeoutMs,
    withCredentials: false,
    headers: {
      Accept: 'application/json',
    },
  })
  return { status: response.status, data: response.data }
}

function isRetryableStartupError(error) {
  const status = Number(error?.response?.status ?? error?.status ?? 0)
  if (status >= 500 || status === 429 || status === 0) return true
  return false
}

export function isHealthyPayload(status, data) {
  if (status < 200 || status >= 300) return false
  if (typeof data === 'string' && data.trim().startsWith('<')) return false
  if (data && typeof data === 'object' && 'success' in data && data.success === false) {
    return false
  }
  return true
}

/**
 * Ensures the backend health endpoint is reachable before sensitive actions like login.
 * Shares a single in-flight promise across app startup, login page mount, and login submit.
 */
export async function ensureBackendReady(options = {}) {
  const {
    onWaking,
    healthUrl = BACKEND_HEALTH_URL,
    timeoutMs = DEFAULT_STARTUP_TIMEOUT_MS,
    attemptTimeoutMs = DEFAULT_ATTEMPT_TIMEOUT_MS,
    retryDelaysMs = DEFAULT_RETRY_DELAYS_MS,
    readyTtlMs = DEFAULT_READY_TTL_MS,
    wakingNoticeDelayMs = DEFAULT_WAKING_NOTICE_DELAY_MS,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    requester = defaultHealthRequester,
    sleep = defaultSleep,
    now = () => Date.now(),
  } = options

  if (isBackendRecentlyReady(readyTtlMs, now())) {
    onWaking?.(false)
    return { ready: true, waitedMs: 0, attempts: 0, cached: true }
  }

  let noticeTimer = null
  const handleWaking = (active) => {
    onWaking?.(active)
  }

  if (onWaking) {
    wakingSubscribers.add(handleWaking)
    if (isCurrentlyWaking) {
      handleWaking(true)
    } else if (wakingNoticeDelayMs >= 0) {
      noticeTimer = setTimeout(() => {
        if (inFlightWakePromise) {
          notifyWakingSubscribers(true)
        }
      }, wakingNoticeDelayMs)
    }
  }

  if (!inFlightWakePromise) {
    inFlightWakePromise = (async () => {
      const startedAt = now()
      const deadline = startedAt + timeoutMs
      let attempt = 0
      let lastError = null

      try {
        while (attempt < maxAttempts) {
          const currentTime = now()
          const remainingMs = deadline - currentTime
          if (attempt > 0 && remainingMs <= 0) break

          attempt += 1
          const requestTimeout = Math.min(attemptTimeoutMs, Math.max(1000, remainingMs))

          try {
            const result = await requester(healthUrl, requestTimeout)
            if (isHealthyPayload(result?.status ?? 0, result?.data)) {
              const waitedMs = Math.max(0, now() - startedAt)
              markBackendReady(now())
              if (attempt > 1) {
                console.info('[Rentora] Backend ready after wake-up', { url: healthUrl, attempts: attempt, waitedMs })
              }
              return { ready: true, waitedMs, attempts: attempt, cached: false }
            }
            console.warn('[Rentora] Unexpected backend health response', {
              url: healthUrl,
              attempt,
              status: result?.status ?? 0,
            })
            lastError = new BackendWakeError('Rentora server returned an unexpected health response.', {
              status: result?.status ?? 503,
              retryable: Number(result?.status ?? 503) >= 500,
            })
          } catch (error) {
            const status = Number(error?.response?.status ?? error?.status ?? 0)
            const retryable = isRetryableStartupError(error)
            console.warn('[Rentora] Backend health check failed', {
              url: healthUrl,
              attempt,
              status,
              code: error?.code || 'HEALTH_CHECK_ERROR',
              retryable,
              message: error?.message || 'Health check failed',
            })
            lastError = new BackendWakeError(
              error?.message || 'Unable to reach Rentora server.',
              { status, retryable },
            )
            if (!retryable) {
              throw lastError
            }
          }

          const remainingAfterAttempt = deadline - now()
          if (remainingAfterAttempt <= 0 || attempt >= maxAttempts) {
            break
          }

          notifyWakingSubscribers(true)
          const baseDelay = retryDelaysMs[Math.min(attempt - 1, retryDelaysMs.length - 1)] ?? 2000
          const waitMs = Math.min(baseDelay, remainingAfterAttempt)
          if (waitMs > 0) {
            await sleep(waitMs)
          }
        }

        console.error('[Rentora] Backend health check timed out', {
          url: healthUrl,
          attempts: attempt,
          timeoutMs,
          lastStatus: lastError?.status ?? 0,
        })
        throw new BackendWakeError(
          'Unable to connect to the Rentora server right now. The server may still be starting up—please try signing in again in a moment.',
          {
            code: 'BACKEND_UNAVAILABLE',
            status: lastError?.status ?? 0,
            retryable: true,
          },
        )
      } finally {
        notifyWakingSubscribers(false)
        inFlightWakePromise = null
      }
    })()
  }

  try {
    return await inFlightWakePromise
  } finally {
    if (noticeTimer) clearTimeout(noticeTimer)
    if (onWaking) {
      wakingSubscribers.delete(handleWaking)
      handleWaking(false)
    }
  }
}

/**
 * Initiates a non-blocking background health check to wake a sleeping Render instance.
 */
export function wakeBackend(options = {}) {
  return ensureBackendReady(options).catch(() => null)
}
