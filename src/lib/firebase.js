import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { app, auth } from './firebaseAuth'

export { app, auth }
export const db = getFirestore(app)

if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') {
  connectFirestoreEmulator(db, 'localhost', 8080)
}

let swRegistrationPromise = null

export function getServiceWorkerUrl() {
  const params = new URLSearchParams({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
  })
  return `/firebase-messaging-sw.js?${params.toString()}`
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null)
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register(getServiceWorkerUrl(), { scope: '/', updateViaCache: 'none' })
      .catch((err) => {
        console.warn('Service worker registration failed:', err)
        return null
      })
  }
  return swRegistrationPromise
}

export async function getMessagingInstance() {
  try {
    const { isSupported, getMessaging } = await import('firebase/messaging')
    const supported = await isSupported()
    if (!supported) return null
    return getMessaging(app)
  } catch {
    return null
  }
}

export async function requestNotificationToken() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { success: false, error: 'Notifications are not supported in this browser.' }
  }

  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return { success: false, error: 'Notification permission was denied.' }
    }

    const registration = await registerServiceWorker()
    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
    if (!vapidKey) {
      return { success: true, token: null, localOnly: true }
    }

    const messaging = await getMessagingInstance()
    if (!messaging) {
      return { success: true, token: null, localOnly: true }
    }

    const { getToken } = await import('firebase/messaging')
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration || undefined
    })

    if (!token) {
      return { success: true, token: null, localOnly: true }
    }

    return { success: true, token, localOnly: false }
  } catch (err) {
    return { success: false, error: err?.message || 'Failed to enable notifications.' }
  }
}

export async function onForegroundMessage(callback) {
  const messaging = await getMessagingInstance()
  if (!messaging) return () => {}
  const { onMessage } = await import('firebase/messaging')
  return onMessage(messaging, callback)
}

export async function showLocalNotification({ title, body, url = '/', tag = 'attendance-local' }) {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false
  }

  try {
    const reg = await registerServiceWorker()
    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, {
        body,
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag,
        data: { url }
      })
      return true
    }
    new Notification(title, { body, icon: '/icon-192.png', tag })
    return true
  } catch {
    return false
  }
}

export default app
