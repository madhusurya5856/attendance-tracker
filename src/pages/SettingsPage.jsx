import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { useTheme } from '../contexts/ThemeContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Modal } from '../components/ui/Modal'
import { LoadingScreen } from '../components/ui/LoadingScreen'
import { Sun, Moon, Monitor, Bell, Shield, Trash2, Download, Upload, RotateCcw, Info, AlertTriangle, Calendar, Flame, Send, MessageCircle } from 'lucide-react'
import { cn, formatDate } from '../lib/utils'

export function SettingsPage() {
  const { user, userProfile, isAdmin, logout } = useAuth()
  const {
    subjects,
    archiveSemester,
    enablePushNotifications,
    notificationPrefs,
    updateNotificationPrefs,
    sendWeeklyReportNow,
    getWeeklySummaryData,
    refreshData
  } = useAttendance()
  const { darkMode, systemPreference, setLightMode, setDarkMode } = useTheme()
  const { success: toastSuccess, error: toastError } = useToast()

  const [enablingPush, setEnablingPush] = useState(false)
  const [sendingWeekly, setSendingWeekly] = useState(false)
  const [showWeeklyModal, setShowWeeklyModal] = useState(false)
  const [pushPerm, setPushPerm] = useState(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'))

  const notifications = notificationPrefs || {
    dailyReminder: true,
    streakAlert: true,
    condonationWarning: true,
    weeklyReport: false
  }

  const handleEnablePush = async () => {
    setEnablingPush(true)
    const res = await enablePushNotifications()
    setEnablingPush(false)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPerm(Notification.permission)
    }
    if (res.success) {
      toastSuccess(
        res.localOnly
          ? 'Browser notifications enabled for daily & condonation alerts!'
          : 'Phone push notifications enabled!'
      )
    } else {
      toastError(res.error || 'Could not enable push notifications')
    }
  }

  const handleToggleNotification = async (key, checked) => {
    const res = await updateNotificationPrefs({ [key]: checked })
    if (res.success) {
      if (key === 'weeklyReport' && checked) {
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted') {
          await handleEnablePush()
        }
        toastSuccess('Weekly Summary enabled! Reports trigger every Monday & can be sent anytime below.')
      } else {
        toastSuccess('Notification preference saved')
      }
    } else {
      toastError(res.error || 'Could not save notification preference')
    }
  }

  const handleSendWeeklyNow = async () => {
    setSendingWeekly(true)
    const res = await sendWeeklyReportNow()
    setSendingWeekly(false)
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushPerm(Notification.permission)
    }
    setShowWeeklyModal(true)
    if (res.notified) {
      toastSuccess('Weekly Summary notification sent!')
    }
  }

  const weeklySummary = getWeeklySummaryData()

  const [exportData, setExportData] = useState(null)
  const [showExportModal, setShowExportModal] = useState(false)
  const [showDangerZone, setShowDangerZone] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [archiveName, setArchiveName] = useState('')

  const handleArchive = async () => {
    if (!archiveName.trim()) {
      const now = new Date()
      setArchiveName(`Semester ${now.getMonth() < 6 ? 'Spring' : 'Fall'} ${now.getFullYear()}`)
      return
    }

    setArchiving(true)
    const result = await archiveSemester(archiveName.trim())
    setArchiving(false)

    if (result.success) {
      toastSuccess('Semester archived successfully!')
      setShowDangerZone(false)
      setArchiveName('')
      refreshData()
    } else {
      toastError(result.error)
    }
  }

  const handleExport = () => {
    const data = {
      user: {
        displayName: userProfile?.displayName,
        rollNumber: userProfile?.rollNumber,
        branch: userProfile?.branch,
        semester: userProfile?.semester,
        email: user?.email
      },
      subjects: subjects.map(s => ({
        name: s.name,
        color: s.color,
        attended: s.attended || 0,
        conducted: s.conducted || 0,
        percentage: s.conducted > 0 ? ((s.attended / s.conducted) * 100).toFixed(1) : '100.0'
      })),
      exportedAt: new Date().toISOString(),
      version: '1.0'
    }

    setExportData(JSON.stringify(data, null, 2))
    setShowExportModal(true)
  }

  const downloadExport = () => {
    if (!exportData) return
    const blob = new Blob([exportData], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-backup-${new Date().toISOString().split('T')[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
    toastSuccess('Data exported!')
    setShowExportModal(false)
  }

  const copyExport = () => {
    if (!exportData) return
    navigator.clipboard.writeText(exportData)
    toastSuccess('Copied to clipboard!')
  }

  if (!userProfile) {
    return <LoadingScreen message="Loading settings..." />
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Settings</h1>
        <p className="text-dark-600 dark:text-dark-400">Customize your experience and manage your data</p>
      </div>

      {/* Appearance */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-info-100 dark:bg-info-900/30 flex items-center justify-center">
              <Monitor className="w-5 h-5 text-info-600 dark:text-info-400" />
            </div>
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Appearance</h3>
              <p className="text-sm text-dark-500 dark:text-dark-400">Choose your preferred theme</p>
            </div>
          </div>
        </div>
        <div className="p-4 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'light', label: 'Light', icon: Sun, action: setLightMode },
              { id: 'dark', label: 'Dark', icon: Moon, action: setDarkMode },
              { id: 'system', label: 'System', icon: Monitor, action: () => {} }
            ].map(option => {
              const Icon = option.icon
              const isActive = darkMode === null ? option.id === 'system' : (darkMode ? option.id === 'dark' : option.id === 'light')

              return (
                <button
                  key={option.id}
                  onClick={() => {
                    if (option.id === 'system') {
                      localStorage.removeItem('darkMode')
                      // This would need a system preference listener
                    } else {
                      option.action()
                    }
                  }}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all text-center',
                    isActive
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                      : 'border-dark-200 dark:border-dark-700 hover:border-primary-300 dark:hover:border-primary-700'
                  )}
                >
                  <Icon className={cn('w-6 h-6 mx-auto mb-2', isActive ? 'text-primary-600' : 'text-dark-400 dark:text-dark-500')} />
                  <p className={cn('font-medium', isActive ? 'text-primary-700 dark:text-primary-300' : 'text-dark-700 dark:text-dark-300')}>
                    {option.label}
                  </p>
                  <p className="text-xs text-dark-500 dark:text-dark-400 mt-1">
                    {option.id === 'system' ? 'Follows OS' : option.id === 'light' ? 'Always light' : 'Always dark'}
                  </p>
                </button>
              )
            })}
          </div>

          <p className="text-sm text-dark-500 dark:text-dark-400">
            Current: <strong>{darkMode === null ? 'System' : darkMode ? 'Dark' : 'Light'}</strong>
            {systemPreference && darkMode === null && <span className="text-primary-600 dark:text-primary-400 ml-1">(System: {systemPreference ? 'Dark' : 'Light'})</span>}
          </p>
        </div>
      </Card>

      {/* Notifications */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-warning-100 dark:bg-warning-900/30 flex items-center justify-center">
              <Bell className="w-5 h-5 text-warning-600 dark:text-warning-400" />
            </div>
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Notifications</h3>
              <p className="text-sm text-dark-500 dark:text-dark-400">Configure push alerts and daily 8:00 PM reminders</p>
            </div>
          </div>
          <Button
            size="sm"
            variant={pushPerm === 'granted' ? 'outline' : 'primary'}
            loading={enablingPush}
            onClick={handleEnablePush}
          >
            {pushPerm === 'granted' ? 'Push Enabled (Refresh Token)' : 'Enable Phone Notifications'}
          </Button>
        </div>
        <div className="p-4 space-y-4">
          {[
            { key: 'dailyReminder', label: 'Daily Check-in Reminder', description: 'Remind me to mark attendance each evening', icon: Calendar },
            { key: 'streakAlert', label: 'Streak Alerts', description: 'Notify me when my streak is at risk', icon: Flame },
            { key: 'condonationWarning', label: 'Condonation Warnings', description: 'Alert me if attendance drops below 75%', icon: AlertTriangle },
            { key: 'weeklyReport', label: 'Weekly Summary', description: 'Get a weekly attendance report every Monday', icon: Calendar }
          ].map(item => (
            <div key={item.key} className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-warning-100 dark:bg-warning-900/30 flex items-center justify-center">
                  <item.icon className="w-4 h-4 text-warning-600 dark:text-warning-400" />
                </div>
                <div>
                  <p className="font-medium text-dark-900 dark:text-dark-100">{item.label}</p>
                  <p className="text-sm text-dark-500 dark:text-dark-400">{item.description}</p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer" aria-label={item.label}>
                <input
                  type="checkbox"
                  checked={Boolean(notifications[item.key])}
                  onChange={(e) => handleToggleNotification(item.key, e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-dark-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 dark:peer-focus:ring-primary-800 rounded-full peer dark:bg-dark-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-dark-600 peer-checked:bg-primary-600" />
              </label>
            </div>
          ))}

          {notifications.weeklyReport && (
            <div className="p-3.5 rounded-xl bg-primary-50/70 dark:bg-primary-900/15 border border-primary-200 dark:border-primary-800/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs sm:text-sm">
                <p className="font-semibold text-dark-900 dark:text-dark-100">
                  Weekly Summary Active ({weeklySummary.weekPoints}/{weeklySummary.weekWorking} days this week)
                </p>
                <p className="text-dark-600 dark:text-dark-400">
                  Sends every Monday automatically, or tap to preview & send now.
                </p>
              </div>
              <Button
                size="sm"
                variant="primary"
                loading={sendingWeekly}
                onClick={handleSendWeeklyNow}
                leftIcon={<Send className="w-4 h-4" />}
              >
                Send / View Weekly Report
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* Data Management */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Download className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Data Management</h3>
              <p className="text-sm text-dark-500 dark:text-dark-400">Export or backup your attendance data</p>
            </div>
          </div>
        </div>
        <div className="p-4 space-y-3">
          <Button variant="outline" onClick={handleExport} leftIcon={<Download className="w-4 h-4" />}>
            Export All Data (JSON)
          </Button>
          <Button variant="outline" leftIcon={<Upload className="w-4 h-4" />}>
            Import Data (Coming Soon)
          </Button>
          <p className="text-sm text-dark-500 dark:text-dark-400">
            Your data includes: profile, subjects, attendance records, and semester history.
          </p>
        </div>
      </Card>

      {/* Account */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-dark-100 dark:bg-dark-800 flex items-center justify-center">
              <Shield className="w-5 h-5 text-dark-600 dark:text-dark-400" />
            </div>
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Account</h3>
              <p className="text-sm text-dark-500 dark:text-dark-400">Manage your account settings</p>
            </div>
          </div>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-info-100 dark:bg-info-900/30 flex items-center justify-center">
                <Info className="w-4 h-4 text-info-600 dark:text-info-400" />
              </div>
              <div>
                <p className="font-medium text-dark-900 dark:text-dark-100">Signed in as</p>
                <p className="text-sm text-dark-500 dark:text-dark-400">{user?.email}</p>
              </div>
            </div>
            <Badge variant="outline">{userProfile?.groupId ? 'In a Squad' : 'No Squad'}</Badge>
          </div>

          <Button variant="outline" onClick={logout} leftIcon={<RotateCcw className="w-4 h-4" />} className="w-full justify-start">
            Sign Out
          </Button>
        </div>
      </Card>

      {/* Danger Zone (Admin Only) */}
      {isAdmin && (
        <Card className="border-danger-200 dark:border-danger-800">
          <div className="p-4 border-b border-danger-200 dark:border-danger-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-danger-100 dark:bg-danger-900/30 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-danger-600 dark:text-danger-400" />
              </div>
              <div>
                <h3 className="font-semibold text-danger-800 dark:text-danger-200">Danger Zone (Admin)</h3>
                <p className="text-sm text-danger-700 dark:text-danger-300">Semester reset & irreversible actions</p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setShowDangerZone(true)} className="text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20">
              View
            </Button>
          </div>
        </Card>
      )}

      {/* About */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <Info className="w-5 h-5 text-primary-600 dark:text-primary-400" />
          </div>
          <div>
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">About</h3>
            <p className="text-sm text-dark-500 dark:text-dark-400">App information and version</p>
          </div>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-dark-600 dark:text-dark-400">Version</span>
            <span className="font-mono text-dark-900 dark:text-dark-100">1.0.0</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-dark-600 dark:text-dark-400">Built with</span>
            <span className="font-medium text-dark-900 dark:text-dark-100">React + Vite + Tailwind + Firebase</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-dark-600 dark:text-dark-400">Attendance Threshold</span>
            <span className="font-mono text-dark-900 dark:text-dark-100">75%</span>
          </div>
        </div>
      </Card>

      {/* Export Modal */}
      <Modal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        title="Export Data"
        size="lg"
      >
        <div className="space-y-4">
          <p className="text-dark-600 dark:text-dark-400">
            Your attendance data has been prepared for export. You can download it as a JSON file or copy to clipboard.
          </p>
          <div className="bg-dark-100 dark:bg-dark-800 rounded-xl p-4 max-h-64 overflow-auto font-mono text-xs">
            <pre>{exportData}</pre>
          </div>
          <div className="flex gap-3">
            <Button onClick={downloadExport} leftIcon={<Download className="w-4 h-4" />}>
              Download JSON
            </Button>
            <Button variant="outline" onClick={copyExport} leftIcon={<Upload className="w-4 h-4" />}>
              Copy to Clipboard
            </Button>
          </div>
        </div>
      </Modal>

      {/* Danger Zone Modal */}
      <Modal
        isOpen={showDangerZone}
        onClose={() => setShowDangerZone(false)}
        title="Danger Zone"
        variant="danger"
        size="lg"
      >
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800">
            <p className="text-danger-800 dark:text-danger-200 font-medium flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              These actions are irreversible. Please be careful.
            </p>
          </div>

          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-danger-200 dark:border-danger-800">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="font-medium text-dark-900 dark:text-dark-100">Archive Current Semester</p>
                  <p className="text-sm text-dark-500 dark:text-dark-400">
                    Save current stats to history and reset all subjects for a fresh start.
                  </p>
                </div>
              </div>
              <Input
                label="Semester Name (Optional)"
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                placeholder="e.g., Fall 2024"
              />
              <Button variant="danger" onClick={handleArchive} loading={archiving} className="w-full">
                Archive Semester
              </Button>
            </div>

            <div className="p-4 rounded-xl border border-danger-200 dark:border-danger-800">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="font-medium text-dark-900 dark:text-dark-100">Delete Account</p>
                  <p className="text-sm text-dark-500 dark:text-dark-400">
                    Permanently delete your account and all data. This cannot be undone.
                  </p>
                </div>
              </div>
              <Button variant="danger" className="w-full">
                Delete Account
              </Button>
            </div>
          </div>
        </div>
      </Modal>
      {/* Weekly Summary Report Modal */}
      <Modal
        isOpen={showWeeklyModal}
        onClose={() => setShowWeeklyModal(false)}
        title="Weekly Attendance Summary"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-dark-600 dark:text-dark-400">
                {formatDate(weeklySummary.startStr, { day: 'numeric', month: 'short' })} – {formatDate(weeklySummary.todayStr, { day: 'numeric', month: 'short' })}
              </span>
              <Badge variant={weeklySummary.overall.percentage >= 75 ? 'success' : 'danger'}>
                Overall {weeklySummary.overall.percentage.toFixed(1)}%
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-center">
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/25">
                <p className="text-lg font-bold text-primary-700 dark:text-primary-400">{weeklySummary.presentCount}</p>
                <p className="text-xs text-dark-600 dark:text-dark-400">Present</p>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/25">
                <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{weeklySummary.halfCount}</p>
                <p className="text-xs text-dark-600 dark:text-dark-400">Half Day</p>
              </div>
              <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-900/25">
                <p className="text-lg font-bold text-danger-600 dark:text-danger-400">{weeklySummary.absentCount}</p>
                <p className="text-xs text-dark-600 dark:text-dark-400">Absent</p>
              </div>
            </div>
            <p className="text-xs text-dark-600 dark:text-dark-400 pt-1">
              Total Present / Working: <strong>{weeklySummary.overall.presentDays}/{weeklySummary.overall.workingDays} days</strong> • Streak: <strong>{weeklySummary.overall.streak} days</strong>
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const msg = encodeURIComponent(
                  `📊 Weekly Attendance Summary (${userProfile?.displayName || 'Student'})\n` +
                  `🗓 ${formatDate(weeklySummary.startStr, { day: 'numeric', month: 'short' })} - ${formatDate(weeklySummary.todayStr, { day: 'numeric', month: 'short' })}\n` +
                  `✅ Present: ${weeklySummary.presentCount} | ◐ Half Day: ${weeklySummary.halfCount} | ❌ Absent: ${weeklySummary.absentCount}\n` +
                  `📈 Overall: ${weeklySummary.overall.percentage.toFixed(1)}% (${weeklySummary.overall.presentDays}/${weeklySummary.overall.workingDays} days)\n` +
                  `🔥 Streak: ${weeklySummary.overall.streak} days`
                )
                window.open(`https://wa.me/?text=${msg}`, '_blank', 'noopener,noreferrer')
              }}
              leftIcon={<MessageCircle className="w-4 h-4 text-primary-700 dark:text-primary-400" />}
            >
              Share to WhatsApp
            </Button>
            <Button onClick={() => setShowWeeklyModal(false)}>Done</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

