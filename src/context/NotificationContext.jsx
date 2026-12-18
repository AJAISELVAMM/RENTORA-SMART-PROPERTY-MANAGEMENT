import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as notificationService from '../services/notificationService'
import { useAuth } from './AuthContext'
import { listenForForegroundMessages, refreshPushToken } from '../services/pushService'

const NotificationContext = createContext(null)

export function NotificationProvider({ children }) {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!user) {
      setNotifications([])
      return
    }
    setLoading(true)
    const response = await notificationService.listNotifications(user.id, { role: user.role })
    if (response.success) setNotifications(response.data)
    setLoading(false)
  }, [user])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const handler = () => refresh()
    window.addEventListener('spm:db-updated', handler)
    return () => window.removeEventListener('spm:db-updated', handler)
  }, [refresh])

  useEffect(() => {
    if (!user) return
    listenForForegroundMessages((payload) => {
      refresh()
      if (payload.notification?.title) {
        window.dispatchEvent(new CustomEvent('rentora:push', { detail: payload }))
      }
    })
    const interval = window.setInterval(() => {
      refreshPushToken().catch(() => null)
    }, 12 * 60 * 60 * 1000)
    return () => window.clearInterval(interval)
  }, [user, refresh])

  const markAsRead = async (id) => {
    await notificationService.markAsRead(id, user?.id)
    setNotifications((items) => items.map((item) => (item.id === id ? { ...item, read: true } : item)))
  }

  const markAllAsRead = async () => {
    await notificationService.markAllAsRead(user?.id)
    setNotifications((items) => items.map((item) => ({ ...item, read: true })))
  }

  const remove = async (id) => {
    await notificationService.deleteNotification(id, user?.id)
    setNotifications((items) => items.filter((item) => item.id !== id))
  }

  const unreadCount = notifications.filter((item) => !item.read).length

  const value = useMemo(
    () => ({ notifications, unreadCount, loading, refresh, markAsRead, markAllAsRead, remove }),
    [notifications, unreadCount, loading, refresh],
  )

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) throw new Error('useNotifications must be used inside NotificationProvider')
  return context
}
