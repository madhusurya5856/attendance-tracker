import React, { useState, useEffect } from 'react'
import { useAttendance } from '../../contexts/AttendanceContext'
import { useToast } from '../../contexts/ToastContext'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { BellRing, Smartphone, Download, X, Share } from 'lucide-react'

export function PwaInstallPushBanner() {
  const { enablePushNotifications } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [deferredPrompt, setDeferredPrompt] = useState(null)
  const [isStandalone, setIsStandalone] = useState(false)
  const [isIos, setIsIos] = useState(false)
  const [permState, setPermState] = useState(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission
    }
    return 'unsupported'
  })
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('pwa_banner_dismissed') === '1'
    }
    return false
  })
  const [enabling, setEnabling] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true
    setIsStandalone(standalone)

    const ua = window.navigator.userAgent || ''
    setIsIos(/iPad|iPhone|iPod/.test(ua) && !window.MSStream)

    const handleBeforeInstall = (e) => {
      e.preventDefault()
      setDeferredPrompt(e)
    }
    const handleAppInstalled = () => {
      setIsStandalone(true)
      setDeferredPrompt(null)
      toastSuccess('App installed on your Home Screen!')
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstall)
    window.addEventListener('appinstalled', handleAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [toastSuccess])

  const handleEnablePush = async () => {
    setEnabling(true)
    const res = await enablePushNotifications()
    setEnabling(false)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermState(Notification.permission)
    }
    if (res.success) {
      toastSuccess(
        res.localOnly
          ? 'Browser notifications enabled for daily & condonation alerts!'
          : 'Phone push notifications enabled!'
      )
    } else {
      toastError(res.error || 'Could not enable notifications')
    }
  }

  const handleInstallClick = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') {
      setDeferredPrompt(null)
    }
  }

  const handleDismiss = () => {
    setDismissed(true)
    localStorage.setItem('pwa_banner_dismissed', '1')
  }

  const needsPush = permState === 'default'
  const needsInstall = !isStandalone && (Boolean(deferredPrompt) || isIos)

  if (dismissed || (!needsPush && !needsInstall)) return null

  return (
    <Card className="p-3.5 sm:p-4 border-info-200 dark:border-info-800/80 bg-gradient-to-r from-info-50/70 via-white to-primary-50/70 dark:from-dark-900 dark:via-dark-900 dark:to-info-950/30">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-info-100 dark:bg-info-900/30 flex items-center justify-center flex-shrink-0 mt-0.5">
            {needsPush ? (
              <BellRing className="w-5 h-5 text-info-600 dark:text-info-400" />
            ) : (
              <Smartphone className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            )}
          </div>
          <div>
            <p className="font-semibold text-sm text-dark-900 dark:text-dark-100">
              {needsPush ? 'Enable Phone Notifications' : 'Install Attendance Tracker App'}
            </p>
            <p className="text-xs text-dark-600 dark:text-dark-400 mt-0.5">
              {needsPush
                ? 'Get instant exam alerts, 8:00 PM check-in reminders & <76% condonation warnings.'
                : isIos
                ? 'Tap Share and select "Add to Home Screen" for full-screen app mode.'
                : 'Install to your Home Screen for faster 1-tap daily check-ins.'}
            </p>
            {isIos && !isStandalone && (
              <p className="text-[11px] text-info-700 dark:text-info-300 mt-1 flex items-center gap-1">
                <Share className="w-3.5 h-3.5" />
                iOS Safari: Tap Share → Add to Home Screen
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {needsPush && (
            <Button size="sm" loading={enabling} onClick={handleEnablePush} leftIcon={<BellRing className="w-4 h-4" />}>
              Enable Notifications
            </Button>
          )}
          {deferredPrompt && !isStandalone && (
            <Button size="sm" variant="outline" onClick={handleInstallClick} leftIcon={<Download className="w-4 h-4" />}>
              Install App
            </Button>
          )}
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg text-dark-400 hover:text-dark-600 dark:hover:text-dark-200 hover:bg-dark-100 dark:hover:bg-dark-800"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </Card>
  )
}
