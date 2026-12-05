import React, { useState } from 'react'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Badge, StatusBadge } from '../components/ui/Badge'
import { ProgressBar, ProgressRing } from '../components/ui/ProgressRing'
import { Skeleton } from '../components/ui/LoadingScreen'
import { Calendar, Trash2, RotateCcw, ChevronLeft, ChevronRight, CheckCircle, XCircle, Coffee } from 'lucide-react'
import { cn, formatDate, getMonthDates, parseLocalDate, toLocalDateString } from '../lib/utils'
import { getPreMarkedHoliday } from '../lib/attendance'

export function HistoryPage() {
  const { semesterHistory, dailyRecords, loading, archiveSemester, resetSemester, logDailyAttendance, getOverallStats } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [viewMode, setViewMode] = useState('calendar') // 'calendar', 'semesters'
  const [selectedSemester, setSelectedSemester] = useState(null)
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [selectedCalDate, setSelectedCalDate] = useState(null)
  const [showArchiveModal, setShowArchiveModal] = useState(false)
  const [archiveName, setArchiveName] = useState('')
  const [archiving, setArchiving] = useState(false)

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

  const handleCalendarAction = async (date, status) => {
    const existing = dailyRecords.find(r => r.date === date)?.status
    const nextStatus = existing === status ? null : status
    const res = await logDailyAttendance(date, nextStatus)
    if (res.success) {
      toastSuccess(nextStatus ? `Marked ${formatDate(date)} as ${nextStatus}` : `Cleared ${formatDate(date)}`)
      setSelectedCalDate(null)
    } else {
      toastError(res.error)
    }
  }

  const getDayInfo = (date) => {
    const record = dailyRecords.find(r => r.date === date)
    const preHoliday = getPreMarkedHoliday(date)
    if (record?.status === 'present') return { status: 'present', holiday: preHoliday }
    if (record?.status === 'absent') return { status: 'absent', holiday: preHoliday }
    if (record?.status === 'holiday' || preHoliday) return { status: 'holiday', holiday: preHoliday || 'College Holiday' }
    return { status: null, holiday: null }
  }

  const monthDates = getMonthDates(calendarMonth.getFullYear(), calendarMonth.getMonth())
  const firstDayOfMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1).getDay()
  const adjustedFirstDay = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1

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
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Holiday Calendar & History</h1>
          <p className="text-dark-600 dark:text-dark-400">
            Pre-marked Sundays, 2nd Saturdays, Pongal (Jan 10–16, 2027), and public holidays excluded automatically
          </p>
        </div>
        <Button onClick={() => setShowArchiveModal(true)} leftIcon={<RotateCcw className="w-4 h-4" />} variant="outline">
          Semester Reset
        </Button>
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
              <p className={cn('text-2xl font-bold', currentPercentage >= 75 ? 'text-primary-600' : 'text-danger-600')}>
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
          { id: 'calendar', label: 'Holiday Calendar', icon: Calendar },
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
              const { status, holiday } = getDayInfo(date)
              const isToday = toLocalDateString(new Date()) === date
              const isSelected = selectedCalDate === date

              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelectedCalDate(isSelected ? null : date)}
                  className={cn(
                    'min-h-[64px] p-1.5 relative rounded-xl transition-all border text-left flex flex-col justify-between',
                    status === 'present' && 'bg-primary-100 dark:bg-primary-900/30 border-primary-300 dark:border-primary-800 text-primary-900 dark:text-primary-100',
                    status === 'absent' && 'bg-danger-100 dark:bg-danger-900/30 border-danger-300 dark:border-danger-800 text-danger-900 dark:text-danger-100',
                    status === 'holiday' && 'bg-info-50 dark:bg-info-900/20 border-info-200 dark:border-info-800 text-info-800 dark:text-info-200',
                    status === null && 'bg-dark-50 dark:bg-dark-800/60 border-dark-100 dark:border-dark-700 text-dark-700 dark:text-dark-300 hover:border-primary-400',
                    isToday && 'ring-2 ring-primary-500',
                    isSelected && 'ring-2 ring-warning-400'
                  )}
                  aria-label={`${formatDate(date)}: ${holiday || status || 'Not logged'}`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-bold">{parseLocalDate(date).getDate()}</span>
                    {status === 'present' && <span className="w-2 h-2 rounded-full bg-primary-500" />}
                    {status === 'absent' && <span className="w-2 h-2 rounded-full bg-danger-500" />}
                    {status === 'holiday' && <span className="w-2 h-2 rounded-full bg-info-500" />}
                  </div>
                  {holiday && (
                    <span className="text-[10px] leading-tight font-medium truncate w-full opacity-80">
                      {holiday}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Selected Date Action Bar */}
          {selectedCalDate && (
            <div className="mt-4 p-4 rounded-xl bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="font-semibold text-dark-900 dark:text-dark-100">
                  {formatDate(selectedCalDate, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </p>
                {getPreMarkedHoliday(selectedCalDate) && (
                  <p className="text-xs text-info-600 dark:text-info-400">
                    Pre-marked Holiday: {getPreMarkedHoliday(selectedCalDate)}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => handleCalendarAction(selectedCalDate, 'present')} leftIcon={<CheckCircle className="w-4 h-4" />}>
                  Present
                </Button>
                <Button size="sm" variant="danger" onClick={() => handleCalendarAction(selectedCalDate, 'absent')} leftIcon={<XCircle className="w-4 h-4" />}>
                  Absent
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleCalendarAction(selectedCalDate, 'holiday')} leftIcon={<Coffee className="w-4 h-4" />}>
                  Holiday
                </Button>
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap gap-4 mt-6 pt-4 border-t border-dark-100 dark:border-dark-800">
            <div className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-400">
              <div className="w-4 h-4 rounded bg-primary-200 dark:bg-primary-900/40" />
              Present (+1 Day)
            </div>
            <div className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-400">
              <div className="w-4 h-4 rounded bg-danger-200 dark:bg-danger-900/40" />
              Absent (+1 Working Day)
            </div>
            <div className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-400">
              <div className="w-4 h-4 rounded bg-info-100 dark:bg-info-900/30 border border-info-300 dark:border-info-700" />
              Pre-marked / College Holiday (Excluded)
            </div>
          </div>
        </Card>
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
                Use "Semester Reset" at the end of your semester to save a snapshot here.
              </p>
            </Card>
          ) : (
            semesterHistory.map(semester => (
              <SemesterCard
                key={semester.id}
                semester={semester}
                onView={() => setSelectedSemester(semester)}
              />
            ))
          )}
        </div>
      )}

      {/* Archive & Reset Modal */}
      <Modal
        isOpen={showArchiveModal}
        onClose={() => setShowArchiveModal(false)}
        title="Semester Reset"
      >
        <div className="space-y-4">
          <p className="text-dark-600 dark:text-dark-400 text-sm">
            Archive your current semester ({overallStats.presentDays}/{overallStats.workingDays} days, {currentPercentage.toFixed(2)}%) to history and reset counters to 0 for a new semester.
          </p>
          <Input
            label="Semester Name (Optional)"
            value={archiveName}
            onChange={(e) => setArchiveName(e.target.value)}
            placeholder="e.g., Sem 6 (2026–27)"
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

      {/* Semester Detail Modal */}
      {selectedSemester && (
        <SemesterDetailModal
          semester={selectedSemester}
          onClose={() => setSelectedSemester(null)}
        />
      )}
    </div>
  )
}

function SemesterCard({ semester, onView }) {
  return (
    <Card className="p-4 hover:shadow-card-hover transition-shadow cursor-pointer" onClick={onView}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-500 to-info-500 flex items-center justify-center">
            <Calendar className="w-7 h-7 text-white" />
          </div>
          <div>
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">{semester.name}</h3>
            <p className="text-sm text-dark-500 dark:text-dark-400">
              {formatDate(semester.startDate)} - {formatDate(semester.endDate)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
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
        </div>
      </div>
    </Card>
  )
}

function SemesterDetailModal({ semester, onClose }) {
  const attended = semester.totalAttended || 0
  const conducted = semester.totalConducted || 0
  const pct = semester.percentage || 0

  return (
    <Modal isOpen={true} onClose={onClose} title={semester.name} size="lg">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-dark-600 dark:text-dark-400">
            {formatDate(semester.startDate)} - {formatDate(semester.endDate)}
          </p>
          <StatusBadge percentage={pct} />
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
