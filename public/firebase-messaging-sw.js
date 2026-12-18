importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/11.0.0/firebase-messaging-compat.js')

async function initializeMessaging() {
  try {
    const response = await fetch('/api/v1/firebase-config', { credentials: 'same-origin' })
    if (!response.ok) return
    const result = await response.json()
    const config = result.data
    if (!config?.apiKey || !config?.projectId || !config?.messagingSenderId || !config?.appId) return
    firebase.initializeApp(config)
    firebase.messaging().onBackgroundMessage((payload) => {
      const notification = payload.notification || {}
      const data = payload.data || {}
      return self.registration.showNotification(notification.title || 'Rentora', {
        body: notification.body || '',
        icon: '/favicon.svg',
        badge: '/favicon.svg',
        data: { link: data.link || '/login' },
      })
    })
  } catch {
    // Push remains unavailable until valid Firebase configuration is provided.
  }
}

initializeMessaging()

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data?.link || '/'
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.navigate(target)
          return client.focus()
        }
      }
      return clients.openWindow(target)
    }),
  )
})
