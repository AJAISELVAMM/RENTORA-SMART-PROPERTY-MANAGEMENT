import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authService from '../services/authService'
import { AUTH_NOTICE_KEY } from '../services/http'
import { notify } from '../components/common/Toast'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sessionNotice, setSessionNotice] = useState(() => {
    if (typeof window === 'undefined') return ''
    return window.sessionStorage.getItem(AUTH_NOTICE_KEY) || ''
  })

  const clearSessionNotice = useCallback(() => {
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(AUTH_NOTICE_KEY)
    setSessionNotice('')
  }, [])

  const refreshUser = useCallback(async () => {
    const current = await authService.getCurrentUser()
    setUser(current)
    return current
  }, [])

  useEffect(() => {
    let active = true
    authService
      .getCurrentUser()
      .then((current) => {
        if (active) setUser(current)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handleSessionExpired = (event) => {
      const msg = event?.detail?.message || 'Your session has expired. Please sign in again.'
      setSessionNotice(msg)
      setUser((prev) => {
        if (prev) notify.error('Session expired', msg)
        return null
      })
    }
    window.addEventListener('rentora:session-expired', handleSessionExpired)
    return () => window.removeEventListener('rentora:session-expired', handleSessionExpired)
  }, [])

  const login = async (credentials, options) => {
    const response = await authService.login(credentials, options)
    if (response.success) {
      clearSessionNotice()
      setUser(response.data.user)
    }
    return response
  }

  const register = async (payload) => {
    return authService.register(payload)
  }

  const verifyEmail = async (payload) => {
    return authService.verifyEmail(payload)
  }

  const resendVerification = async (email) => {
    return authService.resendVerification(email)
  }

  const logout = async () => {
    await authService.logout()
    setUser(null)
  }

  const updateProfile = async (payload) => {
    if (!user) return { success: false, message: 'You are not signed in.' }
    const response = await authService.updateProfile(user.id, payload)
    if (response.success) setUser(response.data)
    return response
  }

  const uploadAvatar = async (file) => {
    if (!user) return { success: false, message: 'You are not signed in.' }
    const response = await authService.uploadAvatar(file)
    if (response.success) setUser(response.data)
    return response
  }

  const removeAvatar = async () => {
    if (!user) return { success: false, message: 'You are not signed in.' }
    const response = await authService.removeAvatar()
    if (response.success) setUser(response.data)
    return response
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      verifyEmail,
      resendVerification,
      logout,
      refreshUser,
      updateProfile,
      uploadAvatar,
      removeAvatar,
      sessionNotice,
      clearSessionNotice,
      role: user?.role || null,
      isAdmin: user?.role === 'admin',
      isOwner: user?.role === 'owner',
      isTenant: user?.role === 'tenant',
      isBuyer: user?.role === 'buyer',
    }),
    [user, loading, refreshUser, sessionNotice, clearSessionNotice],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
