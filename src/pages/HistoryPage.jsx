import React, { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Badge, StatusBadge } from '../components/ui/Badge'
import { ProgressRing } from '../components/ui/ProgressRing'
import { Skeleton } from '../components/ui/LoadingScreen'
import { Calendar, Trash2, RotateCcw, ChevronLeft, ChevronRight, CheckCircle, XCircle, Coffee, Clock, Plus, BookOpen, Bell, Check, Pencil } from 'lucide-react'
import { cn, formatDate, getMonthDates, parseLocalDate, toLocalDateString } from '../lib/utils'
import { getDateMetadata } from '../lib/attendance'

const EXAM_TYPES = ['I Mid', 'II Mid', 'Practicals', 'Sem End Exams']

export function HistoryPage() {
  const { user, isAdmin } = useAuth()
  const {
    semesterHistory,
    dailyRecords,
    sharedEvents,
    reminders,
    completedReminderIds,
    loading,
    archiveSemester,
    resetSemester,
    deleteArchivedSemester,
    addCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    logDailyAttendance,
    toggleReminderComplete,
    getOverallStats
  } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [viewMode, setViewMode] = useState('calendar') // 'calendar', 'semesters'
  const [selectedSemester, setSelectedSemester] = useState(null)
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [selectedCalDate, setSelectedCalDate] = useState(null)
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [showEventModal, setShowEventModal] = useState(false)
  const [editingEvent, setEditingEvent] = useState(null)
  const [archiveName, setArchiveName] = useState('')
  const [archiving, setArchiving] = useState(false)
  const [deleteConfirmId, setDeleteConfirmId] = useState(null)

  const [eventForm, setEventForm] = useState({
    date: toLocalDateString(new Date()),
    type: 'exam', // 'extra_working' | 'holiday' | 'exam' | 'notice'
    title: '',
    subject: '',
    examType: 'I Mid'
  })

  const canManageEvent = (ev) => {
    if (isAdmin) return true
    if (!user || !ev) return false
    if (ev.type === 'holiday' || ev._source === 'legacy') return false
    if (ev.createdByUid && ev.createdByUid === user.uid) return true
    if (ev.createdBy && user.email && ev.createdBy.toLowerCase() === user.email.toLowerCase()) return true
    return false
  }

  const getPosterLabel = (item) => {
    return item?.createdByName || item?.createdBy?.split('@')[0] || 'Admin'
  }

  const openNewEventModal = (defaultDate = null) => {
    setEditingEvent(null)
    setEventForm({
      date: defaultDate || toLocalDateString(new Date()),
      type: 'exam',
      title: '',
      subject: '',
      examType: 'I Mid'
    })
    setShowEventModal(true)
  }

  const openEditEventModal = (ev) => {
    setEditingEvent(ev)
    const strippedTitle = ev.type === 'exam' && ev.subject
      ? ev.subject
      : (ev.title || '')
    setEventForm({
      date: ev.date || toLocalDateString(new Date()),
      type: ev.type || 'exam',
      title: strippedTitle,
      subject: ev.subject || '',
      examType: ev.examType || 'I Mid'
    })
    setShowEventModal(true)
  }

  const overallStats = getOverallStats()
  const currentPercentage = overallStats.percentage

  const handleArchiveAndReset = async () => {
    const finalName = archiveName.trim() || `Semester ${new Date().getMonth() < 6 ? 'Spring' : 'Fall'} ${new Date().getFullYear()}`
    setArchiving(true)
    const result = await archiveSemester(finalName)
    setArchiving(false)

    if (result.success) {
      toastSuccess('Semester archived & reset for a fresh start!')
      setShowArchiveModal(false)
      setArchiveName('')
    } else {
      toastError(result.error)
    }
  }

  const handleQuickResetOnly = async () => {
    setArchiving(true)
    const result = await resetSemester(false)
    setArchiving(false)
    if (result.success) {
      toastSuccess('Semester reset to 0/0 working days!')
      setShowArchiveModal(false)
    } else {
      toastError(result.error)
    }
  }

  const [confirmClearCalDate, setConfirmClearCalDate] = useState(null)

  const handleCalendarAction = async (date, status, extra = {}) => {
    const existing = dailyRecords.find(r => r.date === date)?.status
    const isHalfSwitch = status === 'half' && extra?.session && existing === 'half'
    if (existing === status && !isHalfSwitch) {
      toastSuccess(`Already marked ${status === 'half' ? 'Half Day' : status}. Use "Clear Attendance" below to remove it.`)
      return
    }
    const res = await logDailyAttendance(date, status, extra)
    if (res.success) {
      const label = status === 'half'
        ? `Half Day (${extra?.session === 'afternoon' ? 'Afternoon' : 'Morning'})`
        : status
      toastSuccess(`Marked ${formatDate(date)} as ${label}`)
      setConfirmClearCalDate(null)
      setSelectedCalDate(null)
    } else {
      toastError(res.error)
    }
  }

  const handleConfirmClearCalendarDate = async () => {
    if (!confirmClearCalDate) return
    const res = await logDailyAttendance(confirmClearCalDate, null)
    if (res.success) {
      toastSuccess(`Cleared ${formatDate(confirmClearCalDate)}`)
      setConfirmClearCalDate(null)
      setSelectedCalDate(null)
    } else {
      toastError(res.error)
    }
  }

  const handleDeleteArchived = async () => {
    if (!deleteConfirmId) return
    setArchiving(true)
    const res = await deleteArchivedSemester(deleteConfirmId)
    setArchiving(false)
    if (res.success) {
      toastSuccess('Archived semester deleted')
      if (selectedSemester?.id === deleteConfirmId) setSelectedSemester(null)
      setDeleteConfirmId(null)
    } else {
      toastError(res.error)
    }
  }

  const handleAddSharedEvent = async (e) => {
    e.preventDefault()
    if (!eventForm.date) {
      toastError('Select a date')
      return
    }
    if (eventForm.type === 'exam' && !eventForm.subject.trim() && !eventForm.title.trim()) {
      toastError('Enter subject name for exam')
      return
    }

    const title = eventForm.type === 'exam'
      ? `${eventForm.examType}: ${eventForm.subject.trim() || eventForm.title.trim()}`
      : eventForm.title.trim() || (eventForm.type === 'extra_working' ? 'Special Class' : eventForm.type === 'notice' ? 'Notice' : 'Declared Holiday')

    const payload = {
      date: eventForm.date,
      type: eventForm.type,
      title,
      subject: eventForm.type === 'exam' ? eventForm.subject.trim() : '',
      examType: eventForm.type === 'exam' ? eventForm.examType : ''
    }

    setArchiving(true)
    const res = editingEvent
      ? await updateCalendarEvent(editingEvent.id, payload, editingEvent._source || 'collection')
      : await addCalendarEvent(payload)
    setArchiving(false)

    if (res.success) {
      toastSuccess(editingEvent ? 'Calendar event updated!' : 'Shared calendar updated for all members!')
      setShowEventModal(false)
      setEditingEvent(null)
      setEventForm({
        date: toLocalDateString(new Date()),
        type: 'exam',
        title: '',
        subject: '',
        examType: 'I Mid'
      })
    } else {
      toastError(res.error)
    }
  }

  const handleDeleteSharedEvent = async (ev) => {
    const res = await deleteCalendarEvent(ev.id, ev._source || 'collection')
    if (res.success) {
      toastSuccess('Calendar event removed')
    } else {
      toastError(res.error)
    }
  }

  const getDayInfo = (date) => {
    const record = dailyRecords.find(r => r.date === date)
    const meta = getDateMetadata(date, sharedEvents)
    const dayReminders = (reminders || []).filter(r => r.dueDate === date)

    let status = null
    if (record?.status === 'present') status = 'present'
    else if (record?.status === 'half' || record?.status === 'half_day') status = 'half'
    else if (record?.status === 'absent') status = 'absent'
    else if (record?.status === 'holiday' || meta.effectiveHolidayName) status = 'holiday'

    return {
      status,
      rawStatus: record?.status || null,
      session: record?.session || null,
      holiday: meta.effectiveHolidayName,
      declaredHoliday: meta.declaredHoliday,
      extraWorking: meta.extraWorking,
      exams: meta.exams,
      notices: meta.notices || [],
      reminders: dayReminders
    }
  }

  const monthDates = getMonthDates(calendarMonth.getFullYear(), calendarMonth.getMonth())
  const firstDayOfMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay()
  const adjustedFirstDay = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1

  const sortedEvents = [...sharedEvents].sort((a, b) => (a.date || '').localeCompare(b.date || ''))

  if (loading) {
    return (
      <div className="space-y-6">
        <HistorySkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Holiday & Exam Calendar</h1>
          <p className="text-dark-600 dark:text-dark-400">
            Sundays, 2nd Saturdays, Pongal (Jan 10–16, 2027), public holidays & shared schedule
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {user && (
            <Button onClick={() => openNewEventModal()} leftIcon={<Plus className="w-4 h-4" />}>
              Add Event / Exam
            </Button>
          )}
          {isAdmin && (
            <Button onClick={() => setShowArchiveModal(true)} leftIcon={<RotateCcw className="w-4 h-4" />} variant="outline">
              Semester Reset
            </Button>
          )}
        </div>
      </div>

      {/* Current Semester Overview */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <ProgressRing percentage={currentPercentage} size={56} strokeWidth={6} showPercentage={false} />
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Current Semester</h3>
              <p className="text-dark-500 dark:text-dark-400 text-sm">
                {overallStats.presentDays}/{overallStats.workingDays} working days • Target {overallStats.minDaysNeeded}/{overallStats.totalSemesterDays} • {Math.max(0, overallStats.remainingLeavesAllowed)} leaves left
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <StatusBadge percentage={currentPercentage} />
            <div className="text-right">
              <p className={cn('text-2xl font-bold', currentPercentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
                {currentPercentage.toFixed(2)}%
              </p>
              <p className="text-xs text-dark-500 dark:text-dark-400">
                {overallStats.remainingWorkingDays} sem days remaining
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* View Tabs */}
      <div className="flex gap-2 bg-dark-100 dark:bg-dark-800 p-1 rounded-xl w-fit">
        {[
          { id: 'calendar', label: 'Holiday & Exam Calendar', icon: Calendar },
          { id: 'semesters', label: 'Archived Semesters', icon: RotateCcw }
        ].map(tab => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={cn(
                'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                viewMode === tab.id
                  ? 'bg-white dark:bg-dark-900 text-primary-600 dark:text-primary-400 shadow-sm'
                  : 'text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100'
              )}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Calendar View */}
      {viewMode === 'calendar' && (
        <div className="space-y-6">
          <Card className="p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setCalendarMonth(d => new Date(d.getFullYear(), d.getMonth() - 1))} aria-label="Previous month">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <h3 className="font-semibold text-lg text-dark-900 dark:text-dark-100 min-w-[160px] text-center">
                  {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                </h3>
                <Button variant="ghost" size="sm" onClick={() => setCalendarMonth(d => new Date(d.getFullYear(), d.getMonth() + 1))} aria-label="Next month">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setCalendarMonth(new Date())}>
                  Today
                </Button>
                <Button variant="outline" size="sm" onClick={() => setCalendarMonth(new Date(2027, 0, 1))}>
                  Pongal (Jan 2027)
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                <div key={day} className="text-center text-xs font-semibold text-dark-500 dark:text-dark-400 py-2">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: adjustedFirstDay }, (_, i) => (
                <div key={i} className="min-h-[64px]" />
              ))}

              {monthDates.map(date => {
                const { status, holiday, extraWorking, exams, notices, reminders: dayReminders } = getDayInfo(date)
                const isToday = toLocalDateString(new Date()) === date
                const isSelected = selectedCalDate === date
                const hasAmberEvent = Boolean(extraWorking || notices.length > 0 || dayReminders.length > 0)
                const hasPurpleExam = exams.length > 0

                return (
                  <button
                    key={date}
                    type="button"
                    onClick={() => setSelectedCalDate(date)}
                    className={cn(
                      'min-h-[54px] sm:min-h-[64px] p-1.5 sm:p-2 relative rounded-xl transition-all border text-left flex flex-col items-center justify-between',
                      status === 'present' && 'bg-emerald-50 dark:bg-emerald-900/25 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100',
                      status === 'half' && 'bg-amber-50 dark:bg-amber-900/25 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100',
                      status === 'absent' && 'bg-red-50 dark:bg-red-900/25 border-red-300 dark:border-red-700 text-red-900 dark:text-red-100',
                      status === 'holiday' && 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200',
                      status === null && hasPurpleExam && 'bg-purple-50 dark:bg-purple-900/25 border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-100',
                      status === null && !hasPurpleExam && hasAmberEvent && 'bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100',
                      status === null && !hasPurpleExam && !hasAmberEvent && 'bg-white dark:bg-dark-800/60 border-dark-200 dark:border-dark-700 text-dark-800 dark:text-dark-200 hover:border-primary-400',
                      hasPurpleExam && status !== null && 'ring-2 ring-purple-500/70',
                      !hasPurpleExam && hasAmberEvent && status !== null && 'ring-2 ring-amber-500/70',
                      isToday && 'ring-2 ring-primary-500',
                      isSelected && 'ring-2 ring-warning-400'
                    )}
                    aria-label={`${formatDate(date)}: ${holiday || status || 'Tap for details'}`}
                  >
                    <span className="text-sm sm:text-base font-bold leading-none mt-0.5">
                      {parseLocalDate(date).getDate()}
                    </span>

                    {/* Color-coded indicator dots (no truncated text on mobile) */}
                    <div className="flex items-center justify-center gap-1 flex-wrap mt-1.5 min-h-[10px]">
                      {status === 'present' && <span className="w-2 h-2 rounded-full bg-emerald-500" title="Present" />}
                      {status === 'half' && <span className="w-2 h-2 rounded-full bg-amber-400" title="Half Day (+0.5)" />}
                      {status === 'absent' && <span className="w-2 h-2 rounded-full bg-red-500" title="Absent" />}
                      {status === 'holiday' && <span className="w-2 h-2 rounded-full bg-blue-500" title="Holiday" />}
                      {hasPurpleExam && <span className="w-2 h-2 rounded-full bg-purple-500" title="Exam" />}
                      {hasAmberEvent && <span className="w-2 h-2 rounded-full bg-amber-500" title="Extra Class / Deadline" />}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* 5-Color Legend */}
            <div className="flex flex-wrap gap-3 sm:gap-4 mt-6 pt-4 border-t border-dark-100 dark:border-dark-800">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-dark-700 dark:text-dark-300">
                <span className="w-3 h-3 rounded-full bg-emerald-500" />
                Present Day
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-dark-700 dark:text-dark-300">
                <span className="w-3 h-3 rounded-full bg-red-500" />
                Absent Day
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-dark-700 dark:text-dark-300">
                <span className="w-3 h-3 rounded-full bg-blue-500" />
                Sunday / 2nd Sat / Holiday
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-dark-700 dark:text-dark-300">
                <span className="w-3 h-3 rounded-full bg-purple-500" />
                Exam Date
              </div>
              <div className="flex items-center gap-2 text-xs sm:text-sm text-dark-700 dark:text-dark-300">
                <span className="w-3 h-3 rounded-full bg-amber-500" />
                Half Day / Extra Class / Deadline
              </div>
            </div>
          </Card>

          {/* Tap Any Date -> Full Details Modal */}
          <Modal
            isOpen={!!selectedCalDate}
            onClose={() => {
              setConfirmClearCalDate(null)
              setSelectedCalDate(null)
            }}
            title={selectedCalDate ? parseLocalDate(selectedCalDate).toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric'
            }) : 'Date Details'}
            size="md"
          >
            {selectedCalDate && (() => {
              const info = getDayInfo(selectedCalDate)
              const isNonWorking = Boolean(info.holiday && !info.extraWorking)
              const attendanceLabel = info.rawStatus === 'present'
                ? 'Present (+1)'
                : (info.rawStatus === 'half' || info.rawStatus === 'half_day')
                ? `Half Day (${info.session === 'afternoon' ? 'Afternoon' : 'Morning'} • +0.5)`
                : info.rawStatus === 'absent'
                ? 'Absent'
                : info.rawStatus === 'holiday' || isNonWorking
                ? 'Non-Working Day'
                : 'Not Logged'

              const holidayDisplayTitle = info.holiday
                ? (info.holiday === 'Sunday'
                  ? 'Sunday Holiday'
                  : info.holiday === '2nd Saturday'
                  ? '2nd Saturday Holiday'
                  : info.holiday.toLowerCase().includes('holiday') || info.holiday.toLowerCase().includes('pongal')
                  ? info.holiday
                  : `Public Holiday: ${info.holiday}`)
                : null

              return (
                <div className="space-y-4">
                  {/* Status & Event Titles */}
                  <div className="space-y-2">
                    <div className="p-3.5 rounded-xl bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-dark-500 dark:text-dark-400">Your Attendance</span>
                      <Badge
                        variant={
                          attendanceLabel.startsWith('Present')
                            ? 'success'
                            : attendanceLabel.startsWith('Half Day')
                            ? 'warning'
                            : attendanceLabel === 'Absent'
                            ? 'danger'
                            : attendanceLabel === 'Non-Working Day'
                            ? 'info'
                            : 'default'
                        }
                      >
                        {attendanceLabel}
                      </Badge>
                    </div>

                    {holidayDisplayTitle && (
                      <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
                        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                          Holiday
                        </p>
                        <p className="font-semibold text-sm text-blue-900 dark:text-blue-100 mt-0.5">
                          {holidayDisplayTitle}
                        </p>
                        {info.declaredHoliday && (
                          <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80 mt-1">
                            Posted by {getPosterLabel(info.declaredHoliday)}
                          </p>
                        )}
                      </div>
                    )}

                    {info.extraWorking && (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                            Extra Working Class
                          </p>
                          <p className="font-semibold text-sm text-amber-900 dark:text-amber-100 mt-0.5">
                            Extra Class: {info.extraWorking.title || 'Special Class'}
                          </p>
                          <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-1">
                            Posted by {getPosterLabel(info.extraWorking)}
                          </p>
                        </div>
                        {canManageEvent(info.extraWorking) && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditEventModal(info.extraWorking)}
                              className="p-1.5 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40"
                              aria-label="Edit extra class"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSharedEvent(info.extraWorking)}
                              className="p-1.5 rounded-lg text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/30"
                              aria-label="Delete extra class"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {info.exams.map(ex => (
                      <div key={ex.id} className="p-3.5 rounded-xl bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-purple-700 dark:text-purple-300">
                            Scheduled Exam
                          </p>
                          <p className="font-semibold text-sm text-purple-900 dark:text-purple-100 mt-0.5">
                            {ex.examType ? `${ex.examType} Exam: ` : ''}{ex.subject || ex.title}
                          </p>
                          <p className="text-[11px] text-purple-700/80 dark:text-purple-300/80 mt-1">
                            Posted by {getPosterLabel(ex)}
                          </p>
                        </div>
                        {canManageEvent(ex) && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditEventModal(ex)}
                              className="p-1.5 rounded-lg text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40"
                              aria-label="Edit exam"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSharedEvent(ex)}
                              className="p-1.5 rounded-lg text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/30"
                              aria-label="Delete exam"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                    {info.notices.map(notice => (
                      <div key={notice.id} className="p-3.5 rounded-xl bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold uppercase tracking-wide text-dark-600 dark:text-dark-300">
                            Notice
                          </p>
                          <p className="font-semibold text-sm text-dark-900 dark:text-dark-100 mt-0.5">
                            {notice.title}
                          </p>
                          <p className="text-[11px] text-dark-500 dark:text-dark-400 mt-1">
                            Posted by {getPosterLabel(notice)}
                          </p>
                        </div>
                        {canManageEvent(notice) && (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditEventModal(notice)}
                              className="p-1.5 rounded-lg text-dark-600 dark:text-dark-300 hover:bg-dark-200 dark:hover:bg-dark-700"
                              aria-label="Edit notice"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSharedEvent(notice)}
                              className="p-1.5 rounded-lg text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/30"
                              aria-label="Delete notice"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Reminders / Deadlines on this date */}
                  {info.reminders.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-dark-500 dark:text-dark-400 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-amber-500" />
                        Deadlines &amp; Reminders on This Date
                      </p>
                      {info.reminders.map(rem => {
                        const isDone = completedReminderIds.includes(rem.id)
                        return (
                          <div
                            key={rem.id}
                            className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <Badge variant={rem.priority === 'Exam' ? 'danger' : rem.priority === 'Deadline' ? 'warning' : 'info'} className="text-[10px]">
                                  {rem.priority}
                                </Badge>
                                {isDone && <Badge variant="success" className="text-[10px]">Done</Badge>}
                              </div>
                              <p className={cn('font-medium text-sm mt-1', isDone && 'line-through opacity-70')}>
                                {rem.title}
                              </p>
                              {rem.description && (
                                <p className="text-xs text-dark-600 dark:text-dark-400">{rem.description}</p>
                              )}
                              <p className="text-[11px] text-dark-500 dark:text-dark-400 mt-1">
                                Posted by {getPosterLabel(rem)}
                              </p>
                            </div>
                            <Button
                              size="sm"
                              variant={isDone ? 'outline' : 'primary'}
                              onClick={() => toggleReminderComplete(rem.id)}
                              leftIcon={<Check className="w-3.5 h-3.5" />}
                            >
                              {isDone ? 'Undo' : 'Done'}
                            </Button>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Quick Attendance Update Buttons */}
                  <div className="pt-2 border-t border-dark-100 dark:border-dark-800 space-y-2">
                    <p className="text-xs font-medium text-dark-500 dark:text-dark-400">
                      {isNonWorking
                        ? 'This is a non-working day. You can still override if college held an extra class:'
                        : 'Update attendance for this working day:'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <Button
                        size="sm"
                        variant={info.rawStatus === 'present' ? 'primary' : 'outline'}
                        onClick={() => handleCalendarAction(selectedCalDate, 'present')}
                        leftIcon={<CheckCircle className="w-4 h-4" />}
                      >
                        Present
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCalendarAction(selectedCalDate, 'half', { session: info.session || 'morning' })}
                        className={cn(
                          (info.rawStatus === 'half' || info.rawStatus === 'half_day')
                            ? 'bg-amber-400 text-dark-950 font-semibold border-amber-500 hover:bg-amber-500 dark:text-dark-950'
                            : 'border-amber-500/70 text-amber-800 dark:text-amber-300'
                        )}
                        leftIcon={<Clock className="w-4 h-4" />}
                      >
                        Half Day
                      </Button>
                      <Button
                        size="sm"
                        variant={info.rawStatus === 'absent' ? 'danger' : 'outline'}
                        onClick={() => handleCalendarAction(selectedCalDate, 'absent')}
                        leftIcon={<XCircle className="w-4 h-4" />}
                      >
                        Absent
                      </Button>
                      <Button
                        size="sm"
                        variant={info.rawStatus === 'holiday' ? 'secondary' : 'outline'}
                        onClick={() => handleCalendarAction(selectedCalDate, 'holiday')}
                        leftIcon={<Coffee className="w-4 h-4" />}
                      >
                        Holiday
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCalendarAction(selectedCalDate, 'half', { session: 'morning' })}
                        className="text-xs border-amber-300/70 text-amber-700 dark:text-amber-300"
                      >
                        Morning Only (+0.5)
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleCalendarAction(selectedCalDate, 'half', { session: 'afternoon' })}
                        className="text-xs border-amber-300/70 text-amber-700 dark:text-amber-300"
                      >
                        Afternoon Only (+0.5)
                      </Button>
                    </div>
                    {info.rawStatus && (
                      <div className="pt-2 border-t border-dark-100 dark:border-dark-800">
                        {confirmClearCalDate === selectedCalDate ? (
                          <div className="p-2.5 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800 flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-danger-700 dark:text-danger-300">
                              Confirm clearing this date?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => setConfirmClearCalDate(null)}>
                                Cancel
                              </Button>
                              <Button size="sm" variant="danger" onClick={handleConfirmClearCalendarDate}>
                                Yes, Clear
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            fullWidth
                            onClick={() => setConfirmClearCalDate(selectedCalDate)}
                            className="text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20"
                          >
                            Clear Attendance for This Date
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })()}
          </Modal>

          {/* Shared Exam Schedule, Extra Classes & Declared Holidays */}
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                <h3 className="font-semibold text-dark-900 dark:text-dark-100">
                  Shared Exam Schedule & Calendar Overrides
                </h3>
              </div>
              {user && (
                <Button size="sm" variant="outline" onClick={() => openNewEventModal()} leftIcon={<Plus className="w-4 h-4" />}>
                  Add
                </Button>
              )}
            </div>

            {sortedEvents.length === 0 ? (
              <div className="p-6 text-center text-sm text-dark-500 dark:text-dark-400">
                No exams, extra working days, notices, or declared holidays added yet.
              </div>
            ) : (
              <div className="divide-y divide-dark-100 dark:divide-dark-800">
                {sortedEvents.map(ev => (
                  <div key={ev.id} className="p-3 sm:p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Badge
                        variant={
                          ev.type === 'exam'
                            ? 'warning'
                            : ev.type === 'extra_working'
                            ? 'success'
                            : ev.type === 'notice'
                            ? 'default'
                            : 'info'
                        }
                      >
                        {ev.type === 'exam'
                          ? (ev.examType || 'Exam')
                          : ev.type === 'extra_working'
                          ? 'Extra Working Day'
                          : ev.type === 'notice'
                          ? 'Notice'
                          : 'Holiday'}
                      </Badge>
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-dark-900 dark:text-dark-100 truncate">
                          {ev.subject || ev.title}
                        </p>
                        <p className="text-xs text-dark-500 dark:text-dark-400">
                          {formatDate(ev.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                          {' • '}
                          Posted by {getPosterLabel(ev)}
                        </p>
                      </div>
                    </div>

                    {canManageEvent(ev) && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEventModal(ev)}
                          className="p-2 rounded-xl text-dark-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20"
                          aria-label="Edit event"
                          title="Edit event"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSharedEvent(ev)}
                          className="p-2 rounded-xl text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20"
                          aria-label="Delete event"
                          title="Delete event"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Semesters View */}
      {viewMode === 'semesters' && (
        <div className="space-y-4">
          {semesterHistory.length === 0 ? (
            <Card className="p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-dark-100 dark:bg-dark-800 flex items-center justify-center mx-auto mb-4">
                <Calendar className="w-8 h-8 text-dark-400 dark:text-dark-500" />
              </div>
              <h3 className="text-lg font-semibold text-dark-900 dark:text-dark-100 mb-2">No Archived Semesters</h3>
              <p className="text-dark-600 dark:text-dark-400 mb-4">
                Archived semester snapshots from Admin resets will appear here.
              </p>
            </Card>
          ) : (
            semesterHistory.map(semester => (
              <SemesterCard
                key={semester.id}
                semester={semester}
                isAdmin={isAdmin}
                onView={() => setSelectedSemester(semester)}
                onDelete={() => setDeleteConfirmId(semester.id)}
              />
            ))
          )}
        </div>
      )}

      {/* Add / Edit Shared Calendar Event / Exam Modal (Members: Exam, Extra Class, Notice; Admin: also Holiday) */}
      {user && (
        <Modal
          isOpen={showEventModal}
          onClose={() => {
            setShowEventModal(false)
            setEditingEvent(null)
          }}
          title={editingEvent ? 'Edit Calendar Event / Exam' : 'Add Calendar Event / Exam'}
        >
          <form onSubmit={handleAddSharedEvent} className="space-y-4">
            <Input
              label="Event Type"
              as="select"
              value={eventForm.type}
              onChange={(e) => setEventForm(prev => ({ ...prev, type: e.target.value }))}
              options={[
                { value: 'exam', label: 'Exam Schedule (I Mid, II Mid, Practicals, Sem End)' },
                { value: 'extra_working', label: 'Extra Working Day / Special Class (+1 Sem Day)' },
                { value: 'notice', label: 'Notice / Announcement' },
                ...(isAdmin ? [{ value: 'holiday', label: 'Declared Holiday (Admin Only — Excluded from Working Days)' }] : [])
              ]}
            />

            <Input
              label="Date"
              type="date"
              value={eventForm.date}
              onChange={(e) => setEventForm(prev => ({ ...prev, date: e.target.value }))}
            />

            {eventForm.type === 'exam' ? (
              <>
                <Input
                  label="Exam Category"
                  as="select"
                  value={eventForm.examType}
                  onChange={(e) => setEventForm(prev => ({ ...prev, examType: e.target.value }))}
                  options={EXAM_TYPES.map(t => ({ value: t, label: t }))}
                />
                <Input
                  label="Subject Name"
                  value={eventForm.subject}
                  onChange={(e) => setEventForm(prev => ({ ...prev, subject: e.target.value }))}
                  placeholder="e.g., Deep Learning (DL)"
                />
              </>
            ) : (
              <Input
                label="Title / Reason"
                value={eventForm.title}
                onChange={(e) => setEventForm(prev => ({ ...prev, title: e.target.value }))}
                placeholder={
                  eventForm.type === 'extra_working'
                    ? 'e.g., Saturday Extra Lab'
                    : eventForm.type === 'notice'
                    ? 'e.g., Lab record submission'
                    : 'e.g., Rain Holiday'
                }
              />
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setShowEventModal(false)
                  setEditingEvent(null)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" loading={archiving}>
                {editingEvent ? 'Save Changes' : 'Save to All Calendars'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Archive & Reset Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          isOpen={showArchiveModal}
          onClose={() => setShowArchiveModal(false)}
          title="Semester Reset (Admin)"
        >
          <div className="space-y-4">
            <p className="text-dark-600 dark:text-dark-400 text-sm">
              Archive your current semester ({overallStats.presentDays}/{overallStats.workingDays} days, {currentPercentage.toFixed(2)}%) to history and reset counters to 0 for a new semester.
            </p>
            <Input
              label="Semester Name (Optional)"
              value={archiveName}
              onChange={(e) => setArchiveName(e.target.value)}
              placeholder="e.g., III Year - II Sem"
              hint="Leave empty to auto-generate name"
            />
            <div className="p-3 rounded-xl bg-danger-50 dark:bg-danger-900/20 border border-danger-200 dark:border-danger-800">
              <p className="text-sm text-danger-700 dark:text-danger-300 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Current daily logs and synced counters will be cleared.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setShowArchiveModal(false)}>Cancel</Button>
              <Button variant="outline" onClick={handleQuickResetOnly} loading={archiving}>
                Reset Without Saving
              </Button>
              <Button variant="danger" onClick={handleArchiveAndReset} loading={archiving}>
                Archive & Reset
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Semester Detail Modal */}
      {selectedSemester && (
        <SemesterDetailModal
          semester={selectedSemester}
          isAdmin={isAdmin}
          onClose={() => setSelectedSemester(null)}
          onDelete={() => setDeleteConfirmId(selectedSemester.id)}
        />
      )}

      {/* Delete Archived Semester Confirm Modal (Admin Only) */}
      {isAdmin && (
        <Modal
          isOpen={!!deleteConfirmId}
          onClose={() => setDeleteConfirmId(null)}
          title="Delete Archived Semester"
        >
          <div className="space-y-4">
            <p className="text-sm text-dark-600 dark:text-dark-400">
              Are you sure you want to remove this archived semester record? This only deletes the saved snapshot from History.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDeleteConfirmId(null)}>Cancel</Button>
              <Button variant="danger" loading={archiving} onClick={handleDeleteArchived} leftIcon={<Trash2 className="w-4 h-4" />}>
                Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

function SemesterCard({ semester, isAdmin, onView, onDelete }) {
  return (
    <Card className="p-4 hover:shadow-card-hover transition-shadow cursor-pointer" onClick={onView}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-info-500 flex items-center justify-center flex-shrink-0">
              <Calendar className="w-7 h-7 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">{semester.name}</h3>
              <p className="text-sm text-dark-500 dark:text-dark-400">
                {formatDate(semester.startDate)} - {formatDate(semester.endDate)}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="sm:hidden p-2 rounded-xl text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20"
              aria-label={`Delete ${semester.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-4">
          <div className="text-center">
            <p className="text-2xl font-bold text-dark-900 dark:text-dark-100">{Number(semester.percentage || 0).toFixed(2)}%</p>
            <StatusBadge percentage={semester.percentage || 0} compact />
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-2 rounded-xl bg-dark-50 dark:bg-dark-800">
              <p className="text-lg font-bold text-dark-900 dark:text-dark-100">{semester.totalAttended}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Present</p>
            </div>
            <div className="p-2 rounded-xl bg-dark-50 dark:bg-dark-800">
              <p className="text-lg font-bold text-dark-900 dark:text-dark-100">{semester.totalConducted}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Working</p>
            </div>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              className="hidden sm:inline-flex p-2 rounded-xl text-danger-500 hover:bg-danger-50 dark:hover:bg-danger-900/20"
              aria-label={`Delete ${semester.name}`}
              title="Delete archived semester"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </Card>
  )
}

function SemesterDetailModal({ semester, isAdmin, onClose, onDelete }) {
  const attended = semester.totalAttended || 0
  const conducted = semester.totalConducted || 0
  const pct = semester.percentage || 0

  return (
    <Modal isOpen={true} onClose={onClose} title={semester.name} size="lg">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-dark-600 dark:text-dark-400">
            {formatDate(semester.startDate)} - {formatDate(semester.endDate)}
          </p>
          <div className="flex items-center gap-2">
            <StatusBadge percentage={pct} />
            {isAdmin && (
              <Button size="sm" variant="danger" onClick={onDelete} leftIcon={<Trash2 className="w-4 h-4" />}>
                Delete
              </Button>
            )}
          </div>
        </div>

        <div className="flex justify-center">
          <ProgressRing percentage={pct} size={160} strokeWidth={12} showPercentage showStatus />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <StatBox label="Days Present" value={attended} color="primary" />
          <StatBox label="Working Days" value={conducted} color="info" />
          <StatBox
            label={pct >= 75 ? 'Safe Leaves' : 'Days to 75%'}
            value={pct >= 75 ? Math.max(0, Math.floor((attended - 0.75 * conducted) / 0.75)) : Math.max(0, Math.ceil((0.75 * conducted - attended) / 0.25))}
            color={pct >= 75 ? 'success' : 'danger'}
          />
        </div>
      </div>
    </Modal>
  )
}

function StatBox({ label, value, color }) {
  const colors = {
    primary: 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400',
    info: 'bg-info-100 dark:bg-info-900/30 text-info-600 dark:text-info-400',
    success: 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400',
    danger: 'bg-danger-100 dark:bg-danger-900/30 text-danger-600 dark:text-danger-400'
  }

  return (
    <div className={cn('p-4 rounded-xl text-center', colors[color])}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs mt-1">{label}</p>
    </div>
  )
}

function HistorySkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton width="40%" height="28" />
        <Skeleton width="180" height="40" variant="rectangular" />
      </div>
      <Card className="p-4">
        <Skeleton width="100%" height="60" />
      </Card>
    </div>
  )
}
