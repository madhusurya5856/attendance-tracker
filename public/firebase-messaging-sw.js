/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js')

// Public Firebase client configuration (safe for client Service Worker; matches project attendance-tracker-66bf1)
const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAbZIKjprFCF1zWOzlZxHm3kUaJ4KYp-xc',
  authDomain: 'attendance-tracker-66bf1.firebaseapp.com',
  projectId: 'attendance-tracker-66bf1',
  storageBucket: 'attendance-tracker-66bf1.firebasestorage.app',
  messagingSenderId: '391897843576',
  appId: '1:391897843576:web:32fb27f04e67628fcaea8d'
}

if (!firebase.apps.length) {
  firebase.initializeApp(DEFAULT_FIREBASE_CONFIG)
}

const messaging = firebase.messaging()

// Handle background FCM push notifications when app/tab is closed
messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || payload?.data?.title || 'Attendance Tracker'
  const body = payload?.notification?.body || payload?.data?.body || 'You have a new squad update.'
  const clickUrl = payload?.fcmOptions?.link || payload?.data?.url || '/'

  self.registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload?.data?.tag || 'attendance-push',
    data: { url: clickUrl }
  })
})

// PWA lifecycle: activate immediately
self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Minimal fetch handler so browsers recognize the app as an installable PWA
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return

  // Only fall back to index.html for page navigations — never for .js/.css module chunks
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match('/index.html'))
    )
  }
})

// Open or focus app when user taps a lock-screen notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = event.notification?.data?.url || '/'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus()
          if ('navigate' in client) {
            return client.navigate(targetUrl)
          }
          return client
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
