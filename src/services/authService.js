import { delay, fail, getDb, ok, sanitizeUser } from './api'
import { getSessionUserId, resetDb, setSessionUserId } from '../utils/storage'
import { API_BASE_URL } from './apiConfig'
import { ensureBackendReady } from './backendHealth'
import apiClient, {
  ACCESS_TOKEN_KEY as ACCESS_KEY,
  AUTH_NOTICE_KEY,
  REFRESH_TOKEN_KEY as REFRESH_KEY,
  clearStoredAuth,
  refreshAccessToken,
  setStoredTokens,
} from './http'

function mapBackendUser(user) {
  if (!user) return null
  return {
    ...user,
    id: user.id,
    name: user.full_name || user.name || '',
    role: String(user.role || '').toLowerCase(),
    verified: Boolean(user.is_verified),
    activePropertyId: user.active_property_id || null,
    activePropertyIds: Array.isArray(user.active_property_ids) ? user.active_property_ids : [],
    activeRentalCount: Number(user.active_rental_count || 0),
    savedPropertyIds: Array.isArray(user.saved_property_ids) ? user.saved_property_ids : [],
    avatarUrl: user.avatar_url || '',
    address: user.address || '',
    city: user.city || user.address || '',
    landmark: user.landmark || '',
    bio: user.bio || '',
    joinedAt: user.created_at ? String(user.created_at).slice(0, 10) : '',
  }
}

function setBackendTokens(tokens) {
  if (!tokens) return
  if (typeof window !== 'undefined') window.sessionStorage.removeItem(AUTH_NOTICE_KEY)
  setStoredTokens(tokens)
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_KEY)
}

const roleRedirects = {
  admin: '/admin/dashboard',
  owner: '/owner/dashboard',
  tenant: '/user/dashboard',
  buyer: '/user/dashboard',
}

export async function login({ email, password, remember = true }, options = {}) {
  const { onWaking, checkBackend = ensureBackendReady, postLogin = apiClient.post.bind(apiClient), fetchMe = apiClient.get.bind(apiClient) } = options

  try {
    await checkBackend({ onWaking })
  } catch (wakeError) {
    console.error('[Rentora] Login aborted because backend readiness check failed', {
      endpoint: `${API_BASE_URL}/auth/login`,
      code: wakeError?.code || 'BACKEND_UNAVAILABLE',
      status: wakeError?.status ?? 0,
      message: wakeError?.message,
    })
    return fail(
      wakeError?.message || 'Unable to connect to the Rentora server right now. Please try again in a moment.',
      wakeError?.code || 'BACKEND_UNAVAILABLE',
    )
  }

  try {
    const loginResponse = await postLogin('/auth/login', { email, password })
    if (loginResponse?.success) {
      setBackendTokens(loginResponse.data)
      const me = await fetchMe('/auth/me')
      const user = mapBackendUser(me?.data)
      if (user) {
        setSessionUserId(user.id, remember)
        return ok({ user, redirectTo: roleRedirects[user.role] || '/user/dashboard' }, 'Signed in successfully.')
      }
    }
  } catch (error) {
    const status = Number(error?.status || 0)
    console.warn('[Rentora] Login request failed', {
      endpoint: `${API_BASE_URL}/auth/login`,
      status,
      code: error?.code || 'LOGIN_FAILED',
      isNetworkError: Boolean(error?.isNetworkError),
      isTimeout: Boolean(error?.isTimeout),
      message: error?.message,
    })
    if (status === 401 || status === 403) {
      const msg = error.message || 'The email or password is incorrect.'
      const code = status === 403 && msg.toLowerCase().includes('not verified')
        ? 'EMAIL_NOT_VERIFIED'
        : error.code || 'LOGIN_FAILED'
      return fail(msg, code)
    }
    if (error?.isNetworkError || error?.isTimeout || status >= 500) {
      return fail(
        'Unable to reach the Rentora server right now. Please try again in a moment.',
        error?.isTimeout ? 'REQUEST_TIMEOUT' : 'BACKEND_UNAVAILABLE',
      )
    }
    const msg = error.message || 'The email or password is incorrect.'
    return fail(msg, error.code || 'LOGIN_FAILED')
  }
  return fail('The email or password is incorrect.', 'INVALID_CREDENTIALS')
}

export async function register({ name, email, phone, password, confirmPassword, role }) {
  try {
    const response = await apiClient.post('/auth/register', {
      full_name: name,
      email,
      phone,
      password,
      confirm_password: confirmPassword,
      role: String(role).toUpperCase(),
    })
    if (response?.success) {
      return ok(
        {
          user: mapBackendUser(response.data),
          requiresVerification: Boolean(response.meta?.requires_verification ?? false),
          devOtp: response.meta?.dev_otp || '',
          redirectTo: '/login',
        },
        response.message || 'Account created successfully.',
      )
    }
  } catch (error) {
    return fail(error.message || 'Registration failed.', error.code || 'REGISTER_FAILED')
  }
  return fail('Registration failed.', 'REGISTER_FAILED')
}

export async function verifyEmail({ email, otp }) {
  try {
    const response = await apiClient.post('/auth/verify-email', { email, otp })
    if (response?.success) {
      return ok(mapBackendUser(response.data), response.message || 'Email verified successfully.')
    }
  } catch (error) {
    return fail(error.message || 'Invalid or expired verification code.', error.code || 'VERIFY_FAILED')
  }
  return fail('Verification failed.', 'VERIFY_FAILED')
}

export async function resendVerification(email) {
  try {
    const response = await apiClient.post('/auth/resend-verification', { email })
    if (response?.success) {
      return ok(
        { sent: true, devOtp: response.meta?.dev_otp || '' },
        response.message || 'Verification code sent.',
      )
    }
  } catch (error) {
    return fail(error.message || 'Could not resend verification code.', error.code || 'RESEND_FAILED')
  }
  return fail('Could not resend verification code.', 'RESEND_FAILED')
}

export async function forgotPassword(email) {
  try {
    const response = await apiClient.post('/auth/forgot-password', { email })
    if (response?.success) return ok(response.data || null, response.message)
    return fail(response?.message || 'Could not process the reset request.', 'REQUEST_FAILED')
  } catch (error) {
    return fail(error.message || 'Could not process the reset request.', error.code || 'REQUEST_FAILED')
  }
}

export async function resetPassword({ token, password, confirmPassword }) {
  try {
    const response = await apiClient.post('/auth/reset-password', {
      token,
      password,
      confirm_password: confirmPassword,
    })
    if (response?.success) return ok(null, response.message)
  } catch (error) {
    return fail(error.message || 'Could not reset the password.', error.code || 'RESET_FAILED')
  }
  return fail('Could not reset the password.', 'RESET_FAILED')
}

export async function logout() {
  try {
    const { unregisterPushToken } = await import('./pushService')
    await unregisterPushToken()
  } catch {}
  const refreshToken = localStorage.getItem(REFRESH_KEY)
  if (refreshToken) {
    try {
      await apiClient.post('/auth/logout', { refresh_token: refreshToken }, { _skipAuthRefresh: true })
    } catch {}
  }
  clearStoredAuth()
  await delay(120)
  return ok(null, 'You have been signed out.')
}

export async function getCurrentUser() {
  let accessToken = getAccessToken()
  if (!accessToken && localStorage.getItem(REFRESH_KEY)) {
    accessToken = await refreshAccessToken()
  }
  if (accessToken) {
    apiClient.defaults.headers.Authorization = `Bearer ${accessToken}`
    try {
      const response = await apiClient.get('/auth/me')
      if (response?.success) return mapBackendUser(response.data)
    } catch {
      clearStoredAuth()
      return null
    }
  }
  const id = getSessionUserId()
  if (!id) return null
  const user = getDb().users.find((item) => item.id === id)
  return sanitizeUser(user)
}

export async function updateProfile(userId, payload) {
  if (getAccessToken()) {
    try {
      const body = {
        full_name: payload.name,
        phone: payload.phone,
        address: payload.address ?? payload.city ?? '',
        city: payload.city,
        landmark: payload.landmark ?? '',
        bio: payload.bio ?? '',
      }
      if (payload.email) body.email = payload.email
      const response = await apiClient.put('/users/me', body)
      if (response?.success) {
        const me = await apiClient.get('/auth/me').catch(() => null)
        return ok(mapBackendUser(me?.data || response.data), 'Profile updated successfully.')
      }
      return fail(response?.message || 'Profile could not be saved.', 'UPDATE_FAILED')
    } catch (error) {
      return fail(error.message || 'Profile could not be saved.', error.code || 'UPDATE_FAILED')
    }
  }
  await delay(220)
  const db = getDb()
  const user = db.users.find((item) => item.id === userId)
  if (!user) return fail('Account not found.', 'NOT_FOUND')
  const allowed = ['name', 'email', 'phone', 'address', 'city', 'landmark', 'bio', 'avatarColor', 'avatarUrl']
  const updates = Object.fromEntries(Object.entries(payload).filter(([key]) => allowed.includes(key)))
  const updated = { ...user, ...updates }
  const { writeDb } = await import('../utils/storage')
  writeDb({ ...db, users: db.users.map((item) => (item.id === userId ? updated : item)) })
  return ok(sanitizeUser(updated), 'Profile updated successfully.')
}

export async function uploadAvatar(file) {
  if (!getAccessToken()) {
    return fail('Please sign in to upload a profile image.', 'UNAUTHORIZED')
  }
  try {
    const formData = new FormData()
    formData.append('file', file)
    const response = await apiClient.post('/users/me/avatar', formData)
    if (response?.success) {
      return ok(mapBackendUser(response.data), response.message || 'Profile image saved.')
    }
    return fail(response?.message || 'Could not save profile image.', 'UPLOAD_FAILED')
  } catch (error) {
    return fail(error.message || 'Could not save profile image.', error.code || 'UPLOAD_FAILED')
  }
}

export async function removeAvatar() {
  if (!getAccessToken()) {
    return fail('Please sign in to remove your profile image.', 'UNAUTHORIZED')
  }
  try {
    const response = await apiClient.delete('/users/me/avatar')
    if (response?.success) {
      return ok(mapBackendUser(response.data), response.message || 'Profile image removed.')
    }
    return fail(response?.message || 'Could not remove profile image.', 'DELETE_FAILED')
  } catch (error) {
    return fail(error.message || 'Could not remove profile image.', error.code || 'DELETE_FAILED')
  }
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  try {
    const response = await apiClient.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
      confirm_password: newPassword,
    })
    if (response?.success) return ok(null, response.message)
  } catch (error) {
    return fail(error.message || 'Could not change password.', error.code || 'PASSWORD_CHANGE_FAILED')
  }
  return fail('Could not change password.', 'PASSWORD_CHANGE_FAILED')
}

export async function resetDemoData() {
  await delay(260)
  resetDb()
  return ok(null, 'Workspace cache cleared. Please sign in again.')
}

export const AUTH_REDIRECTS = roleRedirects
