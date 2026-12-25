import React, { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { ProgressRing, ProgressBar } from '../components/ui/ProgressRing'
import { Badge, StatusBadge, StreakBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Skeleton } from '../components/ui/LoadingScreen'
import { formatDate, getWeekDates, isPastDate, toLocalDateString, parseLocalDate } from '../lib/utils'
import { getDateMetadata } from '../lib/attendance'
const AdminFriendAttendancePanel = lazy(() =>
  import('../components/admin/AdminFriendAttendancePanel').then(m => ({ default: m.AdminFriendAttendancePanel }))
)
import { PwaInstallPushBanner } from '../components/pwa/PwaInstallPushBanner'
import {
  Calendar,
  Target,
  AlertTriangle,
  Crown,
  Flame,
  CheckCircle,
  XCircle,
  Share2,
  Download,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Sliders,
  RotateCcw,
  RefreshCw,
  Coffee,
  Clock,
  MessageCircle,
  Shield,
  Bell,
  ChevronDown,
  ChevronUp,
  X,
  Check
} from 'lucide-react'
import { cn } from '../lib/utils'

export function DashboardPage() {
  const navigate = useNavigate()
  const { userProfile, isAdmin } = useAuth()
  const {
    semesterConfig,
    sharedEvents,
    dailyRecords,
    reminders,
    completedReminderIds,
    loading,
    getOverallStats,
    getSimulatedStats,
    getChallengeProgress,
    logDailyAttendance,
    syncFromPortal,
    saveSemesterConfig,
    resetSemester,
    toggleReminderComplete
  } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [bannerCollapsed, setBannerCollapsed] = useState(false)
  const [showSimulator, setShowSimulator] = useState(false)
  const [showSemesterModal, setShowSemesterModal] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showResetModal, setShowResetModal] = useState(false)
  const [confirmClearDate, setConfirmClearDate] = useState(null)
  const [simulatorData, setSimulatorData] = useState({ attend: 1, miss: 0 })
  const [selectedDate, setSelectedDate] = useState(toLocalDateString(new Date()))
  const [weekOffset, setWeekOffset] = useState(0)
  const [savingAction, setSavingAction] = useState(false)
  const [syncing, setSyncing] = useState(false)

  const stats = getOverallStats()
  const challenges = getChallengeProgress()
  const simulated = getSimulatedStats(simulatorData.attend, simulatorData.miss)

  const [syncForm, setSyncForm] = useState({
    workingDays: String(stats.workingDays),
    presentDays: String(stats.presentDays)
  })

  const [semForm, setSemForm] = useState({
    semesterName: semesterConfig?.semesterName || 'Current Semester',
    totalDays: String(semesterConfig?.totalDays ?? 93)
  })

  const [resetName, setResetName] = useState('')
  const [archiveOnReset, setArchiveOnReset] = useState(true)

  useEffect(() => {
    setSyncForm({
      workingDays: String(stats.workingDays),
      presentDays: String(stats.presentDays)
    })
  }, [stats.workingDays, stats.presentDays])

  useEffect(() => {
    if (semesterConfig) {
      setSemForm({
        semesterName: semesterConfig.semesterName || 'Current Semester',
        totalDays: String(semesterConfig.totalDays ?? 93)
      })
    }
  }, [semesterConfig])

  const shareCardRef = useRef(null)

  const weekDates = getWeekDates(new Date(Date.now() + weekOffset * 7 * 24 * 60 * 60 * 1000))
  const selectedDayRecord = dailyRecords.find(r => r.date === selectedDate)
  const selectedStatus = selectedDayRecord?.status || null
  const selectedSession = selectedDayRecord?.session || null
  const selectedMeta = getDateMetadata(selectedDate, sharedEvents)
  const preMarkedHoliday = selectedMeta.effectiveHolidayName

  const handleDailyLog = async (status, sessionOverride = null) => {
    const isSessionSwitch = status === 'half' && sessionOverride && selectedStatus === 'half'
    if (selectedStatus === status && !isSessionSwitch) {
      toastSuccess(`Already marked ${status === 'half' ? 'Half Day' : status.toUpperCase()} — tap "Clear this date" if you want to remove it.`)
      return
    }

    const nextStatus = status
    const nextSession = nextStatus === 'half' ? (sessionOverride || selectedSession || 'morning') : null

    setSavingAction(true)
    const result = await logDailyAttendance(selectedDate, nextStatus, nextSession ? { session: nextSession } : {})
    setSavingAction(false)
    if (result.success) {
      if (nextStatus === 'present') {
        toastSuccess('Marked Present (+1 Working Day, +1 Present)')
      } else if (nextStatus === 'half') {
        const sessionText = nextSession === 'afternoon' ? 'Afternoon Only' : 'Morning Only'
        toastSuccess(`Marked Half Day (${sessionText}: +1 W, +0.5 P)`)
      } else if (nextStatus === 'absent') {
        toastSuccess('Marked Absent (+1 Working Day, 0 Present)')
      } else {
        toastSuccess('Marked College Holiday (No Change)')
      }
    } else {
      toastError(result.error)
    }
  }

  const handleConfirmClearDate = async () => {
    if (!confirmClearDate) return
    setSavingAction(true)
    const result = await logDailyAttendance(confirmClearDate, null)
    setSavingAction(false)
    if (result.success) {
      toastSuccess('Cleared check-in for ' + formatDate(confirmClearDate))
      setConfirmClearDate(null)
    } else {
      toastError(result.error)
    }
  }

  const handleQuickSync = async (e) => {
    e.preventDefault()
    const w = Math.round(parseFloat(syncForm.workingDays) * 10) / 10
    const p = Math.round(parseFloat(syncForm.presentDays) * 10) / 10
    if (Number.isNaN(w) || Number.isNaN(p) || w < 0 || p < 0) {
      toastError('Enter valid non-negative numbers')
      return
    }
    if (p > w) {
      toastError('Present days cannot exceed Working days')
      return
    }
    setSyncing(true)
    const result = await syncFromPortal(w, p)
    setSyncing(false)
    if (result.success) {
      toastSuccess(`Synced with college portal (${p}/${w} days)!`)
    } else {
      toastError(result.error)
    }
  }

  const handleSaveSemester = async (e) => {
    e.preventDefault()
    const totalDays = Math.max(1, parseInt(semForm.totalDays, 10) || 93)
    setSavingAction(true)
    const result = await saveSemesterConfig({
      semesterName: semForm.semesterName.trim() || 'Current Semester',
      totalDays
    })
    setSavingAction(false)
    if (result.success) {
      toastSuccess('Semester cap settings saved!')
      setShowSemesterModal(false)
    } else {
      toastError(result.error)
    }
  }

  const handleResetSemester = async () => {
    setSavingAction(true)
    const result = await resetSemester(archiveOnReset, resetName)
    setSavingAction(false)
    if (result.success) {
      toastSuccess(archiveOnReset ? 'Semester archived & reset for new semester!' : 'Semester reset to 0/0!')
      setShowResetModal(false)
      setResetName('')
    } else {
      toastError(result.error)
    }
  }

  const buildShareText = () => {
    const studentName = userProfile?.displayName || 'Student'
    const safeMsg = stats.percentage >= 75
      ? `✅ Safe Zone: Can take ${stats.safeLeaves} more leave${stats.safeLeaves === 1 ? '' : 's'} & stay ≥ 75%`
      : `🚨 Condonation Risk: Need ${stats.recoveryDays} consecutive working day${stats.recoveryDays === 1 ? '' : 's'} to reach 75%`

    return `👤 ${studentName} — Attendance Tracker (${semesterConfig?.semesterName || 'Semester'})
${stats.status.icon} ${stats.percentage.toFixed(2)}% (${stats.status.label})
📅 Present / Working: ${stats.presentDays} / ${stats.workingDays} days
🎯 75% Sem Target: ${stats.presentDays}/${stats.minDaysNeeded} days (of ${stats.totalSemesterDays})
🍃 Leaves Left: ${Math.max(0, stats.remainingLeavesAllowed)}/${stats.maxAllowedLeaves} • Days Left: ${stats.remainingWorkingDays}
${safeMsg}
🔥 Streak: ${stats.streak} day${stats.streak === 1 ? '' : 's'}`
  }

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(buildShareText())
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer')
  }

  const generateShareCard = async () => {
    if (!shareCardRef.current) return
    try {
      const { default: html2canvas } = await import('html2canvas')
      const canvas = await html2canvas(shareCardRef.current, {
        backgroundColor: null,
        scale: 2,
        logging: false,
        useCORS: true
      })
      const link = document.createElement('a')
      link.download = `attendance-${toLocalDateString(new Date())}.png`
      link.href = canvas.toDataURL('image/png')
      link.click()
      toastSuccess('Attendance card saved!')
    } catch {
      toastError('Failed to generate card')
    }
  }

  const copyShareText = () => {
    navigator.clipboard.writeText(buildShareText())
    toastSuccess('Summary copied to clipboard!')
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <DashboardSkeleton />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <CardSkeleton key={i} />)}
        </div>
      </div>
    )
  }

  if (!userProfile?.displayName) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 rounded-2xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center mx-auto mb-6">
          <Crown className="w-10 h-10 text-primary-600 dark:text-primary-400" />
        </div>
        <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100 mb-2">Complete Your Profile</h2>
        <p className="text-dark-600 dark:text-dark-400 mb-6">Set up your profile to start tracking attendance</p>
        <Button onClick={() => navigate('/onboarding')} size="lg" rightIcon={<ChevronRight className="w-5 h-5" />}>
          Complete Setup
        </Button>
      </div>
    )
  }

  const semTargetProgress = Math.min(100, (stats.presentDays / stats.minDaysNeeded) * 100)
  const formatDelta = (val) => `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`

  // Urgent Alerts & Exam Countdown Banner data
  const todayStr = toLocalDateString(new Date())
  const todayLocal = parseLocalDate(todayStr)

  const upcomingExams = [
    ...sharedEvents
      .filter(e => e.type === 'exam' && e.date >= todayStr)
      .map(e => ({
        id: e.id,
        date: e.date,
        label: e.examType ? `${e.examType}${e.subject ? ` (${e.subject})` : ''}` : (e.subject || e.title || 'Exam')
      })),
    ...reminders
      .filter(r => r.priority === 'Exam' && !completedReminderIds.includes(r.id) && r.dueDate >= todayStr)
      .map(r => ({
        id: r.id,
        date: r.dueDate,
        label: r.title
      }))
  ].sort((a, b) => (a.date || '').localeCompare(b.date || ''))

  const nextExam = upcomingExams[0] || null
  const nextExamDays = nextExam
    ? Math.round((parseLocalDate(nextExam.date) - todayLocal) / (1000 * 60 * 60 * 24))
    : null

  const activeReminders = reminders.filter(r => !completedReminderIds.includes(r.id))
  const hasAttendanceWarning = stats.workingDays > 0 && (stats.percentage < 75 || (stats.percentage >= 75 && stats.percentage <= 76.5))
  const showTopBanner = !bannerDismissed && (nextExam || activeReminders.length > 0 || hasAttendanceWarning)

  const getDeadlineBadgeText = (dueDate) => {
    const diff = Math.round((parseLocalDate(dueDate) - todayLocal) / (1000 * 60 * 60 * 24))
    if (diff < 0) return { text: `Overdue ${Math.abs(diff)}d`, variant: 'danger' }
    if (diff === 0) return { text: 'Due Today', variant: 'danger' }
    if (diff === 1) return { text: 'Due Tomorrow', variant: 'warning' }
    return { text: `${diff} Days Left`, variant: diff <= 3 ? 'warning' : 'info' }
  }

  return (
    <div className="space-y-6">
      {/* PWA Install & Phone Notifications Prompt */}
      <PwaInstallPushBanner />

      {/* Top-of-Dashboard Urgent Alerts & Exam Countdown Banner */}
      {showTopBanner && (
        <Card className="overflow-hidden border-primary-200 dark:border-primary-800/80 bg-gradient-to-r from-primary-50/70 via-white to-info-50/70 dark:from-dark-900 dark:via-dark-900 dark:to-primary-950/30">
          <div className="p-3.5 sm:p-4 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
              <div className="w-8 h-8 rounded-xl bg-primary-100 dark:bg-primary-900/40 flex items-center justify-center flex-shrink-0">
                <Bell className="w-4 h-4 text-primary-600 dark:text-primary-400" />
              </div>
              <span className="font-semibold text-sm text-dark-900 dark:text-dark-100">
                Important Reminders &amp; Exam Countdown
              </span>
              {nextExam && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border border-purple-200 dark:border-purple-700/60">
                  📝 {nextExam.label}{' '}
                  {nextExamDays === 0 ? 'Today!' : nextExamDays === 1 ? 'Tomorrow' : `in ${nextExamDays} Days`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={() => setBannerCollapsed(c => !c)}
                className="p-1.5 rounded-lg text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800"
                aria-label={bannerCollapsed ? 'Expand banner' : 'Collapse banner'}
              >
                {bannerCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="p-1.5 rounded-lg text-dark-600 dark:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800"
                aria-label="Dismiss banner"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!bannerCollapsed && (
            <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 space-y-2.5 border-t border-dark-100 dark:border-dark-800 pt-3">
              {/* Smart Attendance Warning Strip */}
              {hasAttendanceWarning && (
                <div className={cn(
                  'px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2',
                  stats.percentage < 75
                    ? 'bg-danger-50 dark:bg-danger-900/25 border-danger-200 dark:border-danger-800 text-danger-800 dark:text-danger-200'
                    : 'bg-warning-50 dark:bg-warning-900/25 border-warning-200 dark:border-warning-800 text-warning-800 dark:text-warning-200'
                )}>
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>
                    {stats.percentage < 75
                      ? `Condonation Alert (${stats.percentage.toFixed(2)}%): Attend the next ${stats.recoveryDays} working day${stats.recoveryDays === 1 ? '' : 's'} continuously to reach 75%!`
                      : `Borderline Warning (${stats.percentage.toFixed(2)}%): 1 absent day tomorrow drops you to ${stats.ifAbsentPct.toFixed(2)}% (below 75%)!`}
                  </span>
                </div>
              )}

              {/* Active Deadlines & Notices with 1-tap Done */}
              {activeReminders.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-2">
                  {activeReminders.slice(0, 4).map(item => {
                    const countdown = getDeadlineBadgeText(item.dueDate)
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-dark-800/80 border border-dark-200/80 dark:border-dark-700 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge variant={item.priority === 'Exam' ? 'danger' : item.priority === 'Deadline' ? 'warning' : item.priority === 'Fee' ? 'info' : 'default'} className="text-[10px]">
                              {item.priority}
                            </Badge>
                            <Badge variant={countdown.variant} className="text-[10px]">
                              {countdown.text}
                            </Badge>
                          </div>
                          <p className="font-medium text-xs sm:text-sm text-dark-900 dark:text-dark-100 truncate mt-1">
                            {item.title}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleReminderComplete(item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-primary-50 hover:bg-primary-100 dark:bg-primary-900/30 dark:hover:bg-primary-900/50 text-primary-700 dark:text-primary-300 flex-shrink-0 transition-colors"
                          aria-label={`Mark ${item.title} done`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          Done
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Semester Bar & Quick Actions */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-semibold text-dark-900 dark:text-dark-100">
                  {semesterConfig?.semesterName || 'Current Semester'}
                </h2>
                <Badge variant="info">
                  {stats.totalSemesterDays} Working Days Cap
                </Badge>
                <Badge variant="outline">
                  75% Min = {stats.minDaysNeeded} Days
                </Badge>
              </div>
              <p className="text-xs text-dark-500 dark:text-dark-400 mt-0.5">
                {stats.remainingWorkingDays} working days left in semester
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button variant="outline" size="sm" onClick={() => setShowSemesterModal(true)} leftIcon={<Sliders className="w-4 h-4" />}>
                Sem Cap ({stats.totalSemesterDays})
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handleShareWhatsApp} leftIcon={<MessageCircle className="w-4 h-4 text-primary-600" />}>
              Share to WhatsApp
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowShareModal(true)} leftIcon={<Share2 className="w-4 h-4" />}>
              Card
            </Button>
            {isAdmin && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowResetModal(true)}
                leftIcon={<RotateCcw className="w-4 h-4" />}
                className="text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20 hover:text-danger-700 dark:hover:text-danger-300 border border-danger-200/80 dark:border-danger-800/50"
              >
                Reset Sem
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Top KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Current Attendance"
          value={`${stats.percentage.toFixed(2)}%`}
          icon={<ProgressRing percentage={stats.percentage} size={64} strokeWidth={6} showPercentage={false} />}
          subtitle={`${stats.presentDays} / ${stats.workingDays} working days`}
          badge={<StatusBadge percentage={stats.percentage} compact />}
        />

        <StatCard
          title={`${stats.minDaysNeeded}-Day Minimum Target`}
          value={`${stats.presentDays} / ${stats.minDaysNeeded}`}
          icon={
            <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Target className="w-6 h-6 text-primary-600 dark:text-primary-400" />
            </div>
          }
          subtitle={
            stats.daysRemainingToMin > 0
              ? `${stats.daysRemainingToMin} more days needed for 75% sem`
              : '70-day target reached!'
          }
          badge={
            <Badge variant={stats.daysRemainingToMin === 0 ? 'success' : 'info'}>
              {semTargetProgress.toFixed(0)}%
            </Badge>
          }
        />

        <StatCard
          title="Leaves Allowed Left"
          value={stats.remainingLeavesAllowed >= 0 ? `${stats.remainingLeavesAllowed} / ${stats.maxAllowedLeaves}` : `0 / ${stats.maxAllowedLeaves}`}
          icon={
            <div className={cn(
              'w-12 h-12 rounded-xl flex items-center justify-center',
              stats.remainingLeavesAllowed > 3
                ? 'bg-primary-100 dark:bg-primary-900/30'
                : 'bg-danger-100 dark:bg-danger-900/30'
            )}>
              <Shield className={cn(
                'w-6 h-6',
                stats.remainingLeavesAllowed > 3
                  ? 'text-primary-600 dark:text-primary-400'
                  : 'text-danger-600 dark:text-danger-400'
              )} />
            </div>
          }
          subtitle={`${stats.absentDays} absent • ${stats.remainingWorkingDays} sem days left`}
          badge={
            stats.remainingLeavesAllowed >= 0
              ? <Badge variant="success">{stats.maxAllowedLeaves} - {stats.absentDays}</Badge>
              : <Badge variant="danger">Exceeded by {Math.abs(stats.remainingLeavesAllowed)}</Badge>
          }
        />

        <StatCard
          title="Present Streak"
          value={`${stats.streak} day${stats.streak === 1 ? '' : 's'}`}
          icon={
            <div className="w-12 h-12 rounded-xl bg-warning-100 dark:bg-warning-900/30 flex items-center justify-center">
              <Flame className="w-6 h-6 text-warning-600 dark:text-warning-400" />
            </div>
          }
          subtitle={`Longest: ${stats.longestStreak} days`}
          badge={
            stats.streak > 0
              ? <StreakBadge streak={stats.streak} />
              : <Badge variant="default">0 Day Streak</Badge>
          }
        />
      </div>

      {/* 1-Tap Daily Check-In (Right after Present Streak for easy daily access) */}
      <Card className="p-0 overflow-hidden">
          <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">1-Tap Daily Check-In</h3>
              <p className="text-xs text-dark-500 dark:text-dark-400">
                Present (+1 P / +1 W), Half Day (+0.5 P / +1 W), Absent (+1 W), or Holiday (No Change)
              </p>
            </div>
            <Badge variant="outline">{formatDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'short' })}</Badge>
          </div>

          <div className="p-3 sm:p-4 space-y-4">
            {/* Week Strip */}
            <div className="flex items-center justify-between gap-1 sm:gap-2">
              <Button variant="ghost" size="sm" className="px-1.5 sm:px-2 flex-shrink-0" onClick={() => setWeekOffset(w => w - 1)} aria-label="Previous week">
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5 flex-1 min-w-0 py-1">
                {weekDates.map(date => {
                  const dObj = parseLocalDate(date)
                  const rec = dailyRecords.find(r => r.date === date)
                  const meta = getDateMetadata(date, sharedEvents)
                  const holidayName = meta.effectiveHolidayName
                  const dotColor = rec?.status === 'present'
                    ? 'bg-primary-400'
                    : (rec?.status === 'half' || rec?.status === 'half_day')
                      ? 'bg-warning-400'
                      : rec?.status === 'absent'
                        ? 'bg-danger-400'
                        : (rec?.status === 'holiday' || holidayName)
                          ? 'bg-info-400'
                          : meta.exams.length > 0
                            ? 'bg-warning-400'
                            : null

                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className={cn(
                        'w-full min-w-0 overflow-hidden h-14 sm:h-16 rounded-xl flex flex-col items-center justify-center transition-all relative text-[11px] sm:text-xs font-medium px-0.5',
                        date === selectedDate
                          ? 'bg-primary-700 text-white shadow-lg shadow-primary-500/25'
                          : holidayName && !rec
                            ? 'bg-info-50 dark:bg-info-900/20 text-info-800 dark:text-info-300 border border-info-200 dark:border-info-800'
                            : isPastDate(date)
                              ? 'bg-dark-100 dark:bg-dark-800 text-dark-700 dark:text-dark-300 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                              : 'bg-dark-50 dark:bg-dark-900 text-dark-700 dark:text-dark-300 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                      )}
                      aria-pressed={date === selectedDate}
                    >
                      <span className="truncate">{dObj.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                      <span className="text-base sm:text-xl font-bold leading-tight">{dObj.getDate()}</span>
                      {dotColor && <span className={cn('w-1.5 h-1.5 rounded-full mt-0.5', dotColor)} />}
                    </button>
                  )
                })}
              </div>
              <Button variant="ghost" size="sm" className="px-1.5 sm:px-2 flex-shrink-0" onClick={() => setWeekOffset(w => w + 1)} aria-label="Next week">
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>

            {preMarkedHoliday && (
              <div className="p-3 rounded-xl bg-info-50 dark:bg-info-900/20 border border-info-200 dark:border-info-800 flex items-center justify-between text-xs sm:text-sm text-info-800 dark:text-info-200">
                <span className="flex items-center gap-2">
                  <Coffee className="w-4 h-4 flex-shrink-0" />
                  <span>Holiday: <strong>{preMarkedHoliday}</strong> (excluded automatically unless you log attendance)</span>
                </span>
              </div>
            )}

            {selectedMeta.extraWorking && (
              <div className="p-3 rounded-xl bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 flex items-center justify-between text-xs sm:text-sm text-primary-800 dark:text-primary-200">
                <span>
                  📅 Extra Working Day / Special Class: <strong>{selectedMeta.extraWorking.title || 'Special Class'}</strong>
                </span>
              </div>
            )}

            {selectedMeta.exams.length > 0 && (
              <div className="p-3 rounded-xl bg-warning-50 dark:bg-warning-900/20 border border-warning-200 dark:border-warning-800 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-warning-800 dark:text-warning-200">
                <span>📝 Exam Scheduled:</span>
                {selectedMeta.exams.map(ex => (
                  <Badge key={ex.id} variant="warning">
                    {ex.examType ? `${ex.examType}: ` : ''}{ex.subject || ex.title}
                  </Badge>
                ))}
              </div>
            )}

            {/* 1-Tap Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              <Button
                size="lg"
                variant={selectedStatus === 'present' ? 'primary' : 'outline'}
                disabled={savingAction}
                onClick={() => handleDailyLog('present')}
                leftIcon={<CheckCircle className="w-5 h-5" />}
                className="justify-center text-sm sm:text-base"
              >
                Present (+1)
              </Button>

              <Button
                size="lg"
                variant="outline"
                disabled={savingAction}
                onClick={() => handleDailyLog('half')}
                leftIcon={<Clock className="w-5 h-5" />}
                className={cn(
                  'justify-center text-sm sm:text-base',
                  (selectedStatus === 'half' || selectedStatus === 'half_day') &&
                    'bg-amber-400 text-dark-950 font-semibold border-amber-500 hover:bg-amber-500 dark:bg-amber-400 dark:text-dark-950 dark:border-amber-400 dark:hover:bg-amber-300'
                )}
              >
                Half Day (+0.5)
              </Button>

              <Button
                size="lg"
                variant={selectedStatus === 'absent' ? 'danger' : 'outline'}
                disabled={savingAction}
                onClick={() => handleDailyLog('absent')}
                leftIcon={<XCircle className="w-5 h-5" />}
                className="justify-center text-sm sm:text-base"
              >
                Absent (+1 W)
              </Button>

              <Button
                size="lg"
                variant={selectedStatus === 'holiday' ? 'secondary' : 'outline'}
                disabled={savingAction}
                onClick={() => handleDailyLog('holiday')}
                leftIcon={<Coffee className="w-5 h-5" />}
                className="justify-center text-sm sm:text-base"
              >
                Holiday
              </Button>
            </div>

            {(selectedStatus === 'half' || selectedStatus === 'half_day') && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-amber-900 dark:text-amber-200">
                  Which half did you attend?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleDailyLog('half', 'morning')}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-medium transition-all',
                      (!selectedSession || selectedSession === 'morning')
                        ? 'bg-amber-400 text-dark-950 font-semibold shadow-sm'
                        : 'bg-white/70 dark:bg-dark-800 text-dark-700 dark:text-dark-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
                    )}
                  >
                    Morning Only
                  </button>
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleDailyLog('half', 'afternoon')}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-medium transition-all',
                      selectedSession === 'afternoon'
                        ? 'bg-amber-400 text-dark-950 font-semibold shadow-sm'
                        : 'bg-white/70 dark:bg-dark-800 text-dark-700 dark:text-dark-300 hover:bg-amber-100 dark:hover:bg-amber-900/30'
                    )}
                  >
                    Afternoon Only
                  </button>
                </div>
              </div>
            )}

            {selectedStatus && (
              <div className="flex items-center justify-between text-xs text-dark-500 dark:text-dark-400 pt-1">
                <span>
                  Current status for {formatDate(selectedDate)}:{' '}
                  <strong className="uppercase">
                    {selectedStatus === 'half'
                      ? `HALF DAY (${selectedSession === 'afternoon' ? 'Afternoon' : 'Morning'})`
                      : selectedStatus}
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={savingAction}
                  onClick={() => setConfirmClearDate(selectedDate)}
                  className="text-danger-600 dark:text-danger-400 hover:underline font-medium"
                >
                  Clear this date
                </button>
              </div>
            )}
          </div>
        </Card>

      {/* Semester 70/93 Progress Bar + Live Tomorrow's Impact Card */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Live Tomorrow's Impact Card */}
        <Card className="p-5">
          <div className="flex items-start sm:items-center justify-between flex-wrap gap-2 mb-4">
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Live "Tomorrow's Impact"</h3>
              <p className="text-xs text-dark-500 dark:text-dark-400">
                Real-time +1% / -3% effect on your {stats.presentDays}/{stats.workingDays} record
              </p>
            </div>
            <StatusBadge percentage={stats.percentage} />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-primary-700 dark:text-primary-300 uppercase tracking-wide">
                  If Present Tomorrow
                </span>
                <TrendingUp className="w-4 h-4 text-primary-600 dark:text-primary-400" />
              </div>
              <p className="text-2xl font-bold text-primary-700 dark:text-primary-300">
                {stats.ifPresentPct.toFixed(2)}%
              </p>
              <p className="text-sm font-semibold text-primary-600 dark:text-primary-400 mt-1">
                {formatDelta(stats.gainIfPresent)} ({stats.presentDays + 1}/{stats.workingDays + 1})
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-danger-700 dark:text-danger-300 uppercase tracking-wide">
                  If Absent Tomorrow
                </span>
                <TrendingDown className="w-4 h-4 text-danger-600 dark:text-danger-400" />
              </div>
              <p className="text-2xl font-bold text-danger-700 dark:text-danger-300">
                {stats.ifAbsentPct.toFixed(2)}%
              </p>
              <p className="text-sm font-semibold text-danger-600 dark:text-danger-400 mt-1">
                {formatDelta(stats.dropIfAbsent)} ({stats.presentDays}/{stats.workingDays + 1})
              </p>
            </div>
          </div>
        </Card>

        {/* Semester Cap 70/93 Progress + 75% Safe-Zone / Recovery */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">
                Semester Cap Progress ({stats.totalSemesterDays} Days)
              </h3>
              <span className="text-sm font-bold text-primary-600 dark:text-primary-400">
                {stats.presentDays} / {stats.minDaysNeeded} min days
              </span>
            </div>
            <ProgressBar
              percentage={semTargetProgress}
              height={10}
              showLabel
              label={`Working days conducted: ${stats.workingDays}/${stats.totalSemesterDays} • Remaining: ${stats.remainingWorkingDays}`}
            />
          </div>

          {stats.percentage >= 75 ? (
            <div className="p-3.5 rounded-xl bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle className="w-5 h-5 text-primary-600 dark:text-primary-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm font-medium text-primary-800 dark:text-primary-200">
                  <strong>Safe Zone:</strong> You can take{' '}
                  <strong>{stats.safeLeaves} consecutive leave{stats.safeLeaves === 1 ? '' : 's'}</strong> and stay at 75%.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setShowSimulator(true)} className="flex-shrink-0">
                Simulate
              </Button>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-danger-600 dark:text-danger-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm font-medium text-danger-800 dark:text-danger-200">
                  <strong>Condonation / Fine Risk:</strong> Attend the next{' '}
                  <strong>{stats.recoveryDays} working day{stats.recoveryDays === 1 ? '' : 's'}</strong> continuously to reach 75%.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setShowSimulator(true)} className="flex-shrink-0">
                Plan
              </Button>
            </div>
          )}
        </Card>
      </div>

      {/* Semester Challenges */}
      <Card>
        <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <h3 className="font-semibold text-dark-900 dark:text-dark-100 flex items-center gap-2">
            <Flame className="w-5 h-5 text-warning-500" />
            Semester & Squad Challenges
          </h3>
          <Button variant="ghost" size="sm" onClick={() => navigate('/history')}>
            Open Holiday Calendar →
          </Button>
        </div>
        <div className="p-4 space-y-3">
          {challenges.map(challenge => (
            <div key={challenge.id} className="flex items-center gap-4 p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                style={{ backgroundColor: challenge.completed ? 'rgba(34, 197, 94, 0.12)' : 'rgba(148, 163, 184, 0.12)' }}
              >
                {challenge.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-dark-900 dark:text-dark-100">{challenge.name}</p>
                  {challenge.completed && <CheckCircle className="w-5 h-5 text-primary-500" />}
                </div>
                <p className="text-sm text-dark-500 dark:text-dark-400">{challenge.description}</p>
                <ProgressBar percentage={challenge.progress} height={4} />
              </div>
              <div className="text-right">
                <p className="text-sm font-medium text-dark-900 dark:text-dark-100">
                  {Math.round(challenge.current * 10) / 10}/{challenge.target}
                </p>
                <p className="text-xs text-dark-500 dark:text-dark-400">{challenge.reward}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Admin Controls — Mark Attendance for Friend */}
      {isAdmin && (
        <Suspense fallback={null}>
          <AdminFriendAttendancePanel />
        </Suspense>
      )}

      {/* Quick Sync Input from College Portal */}
      <Card className="p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <RefreshCw className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">Quick Portal Sync</h3>
          </div>
          <p className="text-xs text-dark-500 dark:text-dark-400 mb-4">
            Match your exact college portal numbers anytime.
          </p>

          <form onSubmit={handleQuickSync} className="grid sm:grid-cols-3 gap-3 items-end">
            <Input
              label="Working Days Conducted (W)"
              type="number"
              min="0"
              max="365"
              step="0.5"
              value={syncForm.workingDays}
              onChange={(e) => setSyncForm(prev => ({ ...prev, workingDays: e.target.value }))}
            />
            <Input
              label="Days Present (P)"
              type="number"
              min="0"
              max="365"
              step="0.5"
              value={syncForm.presentDays}
              onChange={(e) => setSyncForm(prev => ({ ...prev, presentDays: e.target.value }))}
            />
            <Button type="submit" fullWidth loading={syncing} leftIcon={<RefreshCw className="w-4 h-4" />}>
              Sync Portal Numbers
            </Button>
          </form>
        </div>
      </Card>

      {/* Semester Cap Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          isOpen={showSemesterModal}
          onClose={() => setShowSemesterModal(false)}
          title="Semester Cap Settings (Global)"
        >
          <form onSubmit={handleSaveSemester} className="space-y-4">
            <Input
              label="Semester Title"
              value={semForm.semesterName}
              onChange={(e) => setSemForm(prev => ({ ...prev, semesterName: e.target.value }))}
              placeholder="e.g., III Year - II Sem"
              autoFocus
            />
            <Input
              label="Total Working Days Cap"
              type="number"
              min="1"
              max="365"
              value={semForm.totalDays}
              onChange={(e) => setSemForm(prev => ({ ...prev, totalDays: e.target.value }))}
              hint={`Syncs across all users in real time (75% min = ${Math.ceil((parseInt(semForm.totalDays, 10) || 93) * 0.75)} days)`}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setShowSemesterModal(false)}>Cancel</Button>
              <Button type="submit" loading={savingAction}>Save Global Cap</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* What-If Simulator Modal */}
      <Modal
        isOpen={showSimulator}
        onClose={() => setShowSimulator(false)}
        title="What-If Attendance Simulator"
      >
        <div className="space-y-4">
          <p className="text-sm text-dark-600 dark:text-dark-400">
            Simulate future working days using strict day-based math: ((P + attend) / (W + attend + miss)) × 100.
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input
              label="Future Working Days Present"
              type="number"
              min="0"
              max={stats.remainingWorkingDays || 180}
              value={simulatorData.attend}
              onChange={(e) => setSimulatorData(prev => ({ ...prev, attend: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
            />
            <Input
              label="Future Working Days Absent"
              type="number"
              min="0"
              max={stats.remainingWorkingDays || 180}
              value={simulatorData.miss}
              onChange={(e) => setSimulatorData(prev => ({ ...prev, miss: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
            />
          </div>

          <div className="p-4 rounded-2xl bg-dark-50 dark:bg-dark-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-dark-500 dark:text-dark-400">
                Projected ({simulated.presentDays}/{simulated.workingDays} days)
              </p>
              <p className={cn('text-3xl font-bold', simulated.percentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
                {simulated.percentage.toFixed(2)}%
              </p>
              <p className="text-xs text-dark-500 dark:text-dark-400 mt-1">
                {simulated.percentage >= 75
                  ? `Safe Zone: Can take ${simulated.safeLeaves} consecutive leaves`
                  : `Need ${simulated.recoveryDays} consecutive working days for 75%`}
              </p>
            </div>
            <StatusBadge percentage={simulated.percentage} compact />
          </div>

          <div className="flex justify-end">
            <Button onClick={() => setShowSimulator(false)}>Done</Button>
          </div>
        </div>
      </Modal>

      {/* Semester Reset Modal */}
      <Modal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        title="Reset Semester"
      >
        <div className="space-y-4">
          <p className="text-sm text-dark-600 dark:text-dark-400">
            Start fresh for a new semester. Your current progress ({stats.presentDays}/{stats.workingDays} days, {stats.percentage.toFixed(2)}%) can be archived to History first.
          </p>
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-dark-50 dark:bg-dark-800 cursor-pointer">
            <input
              type="checkbox"
              checked={archiveOnReset}
              onChange={(e) => setArchiveOnReset(e.target.checked)}
              className="w-4 h-4 rounded text-primary-600"
            />
            <span className="text-sm font-medium text-dark-800 dark:text-dark-200">
              Archive current semester to History before resetting
            </span>
          </label>
          {archiveOnReset && (
            <Input
              label="Archive Name (Optional)"
              value={resetName}
              onChange={(e) => setResetName(e.target.value)}
              placeholder="e.g., Odd Sem 2026"
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setShowResetModal(false)}>Cancel</Button>
            <Button variant="danger" loading={savingAction} onClick={handleResetSemester}>
              Reset Semester
            </Button>
          </div>
        </div>
      </Modal>

      {/* Share Card Modal */}
      <Modal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Share Attendance Summary"
        size="lg"
      >
        <div className="space-y-4">
          <div ref={shareCardRef} className="p-6 bg-white dark:bg-dark-900 rounded-2xl border border-dark-100 dark:border-dark-800 max-w-md mx-auto text-center">
            <h2 className="text-xl font-bold text-dark-900 dark:text-dark-100 mb-0.5">
              {userProfile?.displayName || 'Student'}
            </h2>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-600 dark:text-primary-400 mb-1">
              Attendance Tracker
            </p>
            <p className="text-dark-500 dark:text-dark-400 text-sm mb-4">
              {semesterConfig?.semesterName || 'Semester Stats'} • {stats.totalSemesterDays}-Day Cap
            </p>

            <div className="flex justify-center mb-4">
              <ProgressRing percentage={stats.percentage} size={140} strokeWidth={10} showPercentage showStatus />
            </div>

            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
                <p className="text-lg font-bold text-dark-900 dark:text-dark-100">{stats.presentDays}/{stats.workingDays}</p>
                <p className="text-xs text-dark-500 dark:text-dark-400">Days (P/W)</p>
              </div>
              <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
                <p className="text-lg font-bold text-dark-900 dark:text-dark-100">{Math.max(0, stats.remainingLeavesAllowed)}</p>
                <p className="text-xs text-dark-500 dark:text-dark-400">Leaves Left</p>
              </div>
              <div className="p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
                <p className="text-lg font-bold text-dark-900 dark:text-dark-100">{stats.streak}d</p>
                <p className="text-xs text-dark-500 dark:text-dark-400">Streak</p>
              </div>
            </div>

            <p className="text-xs text-dark-500 dark:text-dark-400">
              {stats.presentDays}/{stats.minDaysNeeded} min days target • {stats.remainingWorkingDays} sem days left
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={handleShareWhatsApp} leftIcon={<MessageCircle className="w-4 h-4" />}>
              Share to WhatsApp
            </Button>
            <Button variant="outline" onClick={generateShareCard} leftIcon={<Download className="w-4 h-4" />}>
              Save Image
            </Button>
            <Button variant="outline" onClick={copyShareText} leftIcon={<Share2 className="w-4 h-4" />}>
              Copy Text
            </Button>
          </div>
        </div>
      </Modal>

      {/* Confirm Clear Date Modal (Prevents accidental 1-tap deletion) */}
      <Modal
        isOpen={!!confirmClearDate}
        onClose={() => !savingAction && setConfirmClearDate(null)}
        title="Clear Attendance Record?"
      >
        <div className="space-y-4">
          <p className="text-sm text-dark-600 dark:text-dark-300">
            Are you sure you want to remove the attendance entry for{' '}
            <strong className="text-dark-900 dark:text-dark-100">
              {confirmClearDate ? formatDate(confirmClearDate, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) : ''}
            </strong>
            ? This cannot be undone automatically.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={savingAction} onClick={() => setConfirmClearDate(null)}>
              Keep Attendance
            </Button>
            <Button type="button" variant="danger" loading={savingAction} onClick={handleConfirmClearDate}>
              Yes, Clear Date
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function StatCard({ title, value, icon, subtitle, badge }) {
  return (
    <Card className="p-4 relative overflow-hidden h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-dark-500 dark:text-dark-400 mb-1">{title}</p>
          <p className="text-2xl font-bold text-dark-900 dark:text-dark-100">{value}</p>
        </div>
        <div className="text-dark-500 dark:text-dark-400 flex-shrink-0">{icon}</div>
      </div>
      <div className="mt-4 pt-3 border-t border-dark-100 dark:border-dark-800/70 flex items-center justify-between gap-2 min-h-[28px]">
        <span className="text-xs text-dark-600 dark:text-dark-400 truncate">{subtitle}</span>
        {badge && <div className="flex-shrink-0">{badge}</div>}
      </div>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map(i => (
        <Card key={i} className="p-4">
          <Skeleton width="40%" />
          <Skeleton className="mt-2" width="60%" height="32" />
          <Skeleton className="mt-4" width="80%" />
        </Card>
      ))}
    </div>
  )
}

function CardSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <Skeleton width="100%" />
      <Skeleton width="80%" />
      <Skeleton width="60%" />
    </Card>
  )
}
