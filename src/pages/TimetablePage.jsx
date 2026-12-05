import React, { useState, useEffect } from 'react'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Badge } from '../components/ui/Badge'
import { Skeleton } from '../components/ui/LoadingScreen'
import { Plus, Edit, Trash2, Save, X, Clock, Grid, Sparkles, Sun, Moon } from 'lucide-react'
import { cn, getColorFromString } from '../lib/utils'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const FULL_DAYS = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday'
}
const PERIOD_OPTIONS = [6, 7, 8]
const DEFAULT_PERIOD_TIMES = {
  1: '9:30 TO 10:30 AM',
  2: '10:30 TO 11:30 AM',
  3: '11:30 TO 12:30 PM',
  4: '1:30 TO 2:30 PM',
  5: '2:30 TO 3:30 PM',
  6: '3:30 TO 4:30 PM',
  7: '4:30 TO 5:30 PM',
  8: '5:30 TO 6:30 PM'
}

const REFERENCE_SCHEDULE = {
  'Mon-1': { label: 'DL' },
  'Mon-2': { label: 'IM' },
  'Mon-3': { label: 'NPTEL' },
  'Mon-4': { label: 'R&A/NPTEL' },
  'Mon-5': { label: 'OS' },
  'Mon-6': { label: 'DV' },
  'Tue-1': { label: 'OS' },
  'Tue-2': { label: 'CC' },
  'Tue-3': { label: 'DL' },
  'Tue-4': { label: 'SS' },
  'Tue-5': { label: 'DV' },
  'Tue-6': { label: 'LIB' },
  'Wed-1': { label: 'DL' },
  'Wed-2': { label: 'IM' },
  'Wed-3': { label: 'OS' },
  'Wed-4': { label: 'DV' },
  'Wed-5': { label: 'COM/OS' },
  'Wed-6': { label: 'CC' },
  'Thu-1': { label: 'OS' },
  'Thu-2': { label: 'CC' },
  'Thu-3': { label: 'SS' },
  'Thu-4': { label: 'IM' },
  'Thu-5': { label: 'DL' },
  'Thu-6': { label: 'SPORTS' },
  'Fri-1': { label: 'CC' },
  'Fri-2': { label: 'OS' },
  'Fri-3': { label: 'DL' },
  'Fri-4': { label: 'DV' },
  'Fri-5': { label: 'DL LAB', span: 2 },
  'Sat-1': { label: 'IM' },
  'Sat-2': { label: 'DV' },
  'Sat-3': { label: 'R&A/NPTEL' },
  'Sat-4': { label: 'CC' },
  'Sat-5': { label: 'DV LAB', span: 2 }
}

export function TimetablePage() {
  const { timetable, subjects, loading, saveTimetable } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [periodsPerDay, setPeriodsPerDay] = useState(timetable?.periodsPerDay || 6)
  const [periodTimes, setPeriodTimes] = useState(timetable?.periodTimes || DEFAULT_PERIOD_TIMES)
  const [lunchAfterPeriod, setLunchAfterPeriod] = useState(timetable?.lunchAfterPeriod || 3)
  const [schedule, setSchedule] = useState(timetable?.schedule || {})
  const [showModal, setShowModal] = useState(false)
  const [editingCell, setEditingCell] = useState(null)
  const [formData, setFormData] = useState({ subjectId: '', label: '', span: 1, periodTime: '' })
  const [saving, setSaving] = useState(false)

  // Sync with timetable context whenever Firestore finishes loading
  useEffect(() => {
    if (timetable) {
      setPeriodsPerDay(timetable.periodsPerDay || 6)
      setPeriodTimes({ ...DEFAULT_PERIOD_TIMES, ...(timetable.periodTimes || {}) })
      setLunchAfterPeriod(timetable.lunchAfterPeriod || 3)
      setSchedule(timetable.schedule || {})
    }
  }, [timetable])

  const persistTimetable = async (nextSchedule, nextPeriods = periodsPerDay, nextTimes = periodTimes, showToastMsg = true) => {
    setSaving(true)
    const result = await saveTimetable({
      periodsPerDay: nextPeriods,
      days: DAYS,
      lunchAfterPeriod,
      periodTimes: nextTimes,
      schedule: nextSchedule
    })
    setSaving(false)

    if (result.success) {
      if (showToastMsg) toastSuccess('Timetable saved!')
    } else {
      toastError(result.error || 'Failed to save timetable')
    }
    return result
  }

  const handleCellClick = (day, period) => {
    const key = `${day}-${period}`
    const existing = schedule[key]
    const linkedSubject = existing?.subjectId ? subjects.find(s => s.id === existing.subjectId) : null
    const existingLabel = linkedSubject?.name || existing?.label || existing?.subjectName || ''

    setEditingCell({ day, period })
    setFormData({
      subjectId: linkedSubject ? linkedSubject.id : '',
      label: existingLabel,
      span: existing?.span === 2 ? 2 : 1,
      periodTime: periodTimes[period] || DEFAULT_PERIOD_TIMES[period] || ''
    })
    setShowModal(true)
  }

  const handleSubjectSelect = (subjectId) => {
    const selected = subjects.find(s => s.id === subjectId)
    setFormData(prev => ({
      ...prev,
      subjectId,
      label: selected ? selected.name : prev.label
    }))
  }

  const handleSaveCell = async (e) => {
    e?.preventDefault()
    if (!editingCell) return

    const { day, period } = editingCell
    const key = `${day}-${period}`
    const trimmedLabel = formData.label.trim()
    const linkedSubject = formData.subjectId ? subjects.find(s => s.id === formData.subjectId) : null

    const nextSchedule = { ...schedule }
    const nextTimes = {
      ...periodTimes,
      [period]: formData.periodTime.trim() || DEFAULT_PERIOD_TIMES[period] || `Period ${period}`
    }

    if (trimmedLabel || linkedSubject) {
      const span = formData.span === 2 && period < periodsPerDay && period !== lunchAfterPeriod ? 2 : 1
      nextSchedule[key] = {
        subjectId: linkedSubject ? linkedSubject.id : '',
        label: linkedSubject ? linkedSubject.name : trimmedLabel,
        color: linkedSubject?.color || getColorFromString(trimmedLabel || linkedSubject?.name || key),
        span,
        period,
        day
      }
      // If spanning 2 periods, remove the covered next period slot so grid stays aligned
      if (span === 2) {
        delete nextSchedule[`${day}-${period + 1}`]
      }
    } else {
      delete nextSchedule[key]
    }

    setSchedule(nextSchedule)
    setPeriodTimes(nextTimes)
    setShowModal(false)
    await persistTimetable(nextSchedule, periodsPerDay, nextTimes, true)
  }

  const handleClearCell = async () => {
    if (!editingCell) return
    const key = `${editingCell.day}-${editingCell.period}`
    const nextSchedule = { ...schedule }
    delete nextSchedule[key]
    setSchedule(nextSchedule)
    setShowModal(false)
    await persistTimetable(nextSchedule, periodsPerDay, periodTimes, true)
  }

  const handlePeriodsChange = async (newPeriods) => {
    setPeriodsPerDay(newPeriods)
    await persistTimetable(schedule, newPeriods, periodTimes, false)
  }

  const handleLoadSample = async () => {
    const nextSchedule = {}
    for (const [key, val] of Object.entries(REFERENCE_SCHEDULE)) {
      const [day, pStr] = key.split('-')
      const period = Number(pStr)
      const matched = subjects.find(s => s.name.toLowerCase() === val.label.toLowerCase())
      nextSchedule[key] = {
        subjectId: matched?.id || '',
        label: matched?.name || val.label,
        color: matched?.color || getColorFromString(val.label),
        span: val.span || 1,
        period,
        day
      }
    }
    setPeriodsPerDay(6)
    setPeriodTimes(DEFAULT_PERIOD_TIMES)
    setSchedule(nextSchedule)
    await persistTimetable(nextSchedule, 6, DEFAULT_PERIOD_TIMES, true)
  }

  const getCellDisplay = (day, period) => {
    const key = `${day}-${period}`
    const entry = schedule[key]
    if (!entry) return null
    const linked = entry.subjectId ? subjects.find(s => s.id === entry.subjectId) : null
    const label = linked?.name || entry.label || entry.subjectName || ''
    if (!label) return null
    return {
      label,
      color: linked?.color || entry.color || getColorFromString(label),
      span: entry.span === 2 ? 2 : 1
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <TimetableSkeleton />
      </div>
    )
  }

  const periods = Array.from({ length: periodsPerDay }, (_, i) => i + 1)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Timetable</h1>
          <p className="text-dark-600 dark:text-dark-400">
            Weekly schedule (Days × Periods) split into Morning & Afternoon sessions
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleLoadSample} leftIcon={<Sparkles className="w-4 h-4" />}>
            Load Sample
          </Button>
          <Button variant="outline" onClick={() => handlePeriodsChange(Math.min(8, periodsPerDay + 1))} disabled={periodsPerDay >= 8} aria-label="Increase periods">
            <Plus className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={() => handlePeriodsChange(Math.max(4, periodsPerDay - 1))} disabled={periodsPerDay <= 4} aria-label="Decrease periods">
            <X className="w-4 h-4" />
          </Button>
          <Button onClick={() => persistTimetable(schedule)} loading={saving} leftIcon={<Save className="w-4 h-4" />}>
            Save Timetable
          </Button>
        </div>
      </div>

      {/* Session & Periods Info Bar */}
      <Card className="p-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-medium text-dark-700 dark:text-dark-300">Periods per day:</span>
            <div className="flex gap-2">
              {PERIOD_OPTIONS.map(p => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePeriodsChange(p)}
                  className={cn(
                    'px-4 py-2 rounded-xl font-medium transition-all',
                    periodsPerDay === p
                      ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/25'
                      : 'bg-dark-100 dark:bg-dark-800 text-dark-700 dark:text-dark-300 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="info" className="gap-1">
              <Sun className="w-3.5 h-3.5" />
              Morning: P1–P{lunchAfterPeriod}
            </Badge>
            <Badge variant="warning" className="gap-1">
              <Moon className="w-3.5 h-3.5" />
              Afternoon: P{lunchAfterPeriod + 1}–P{periodsPerDay}
            </Badge>
          </div>
        </div>
      </Card>

      {/* Timetable Grid: Days as Rows, Periods as Columns with LUNCH separator */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[820px]" role="grid" aria-label="Weekly timetable">
            <thead>
              {/* Session Banner Row */}
              <tr className="border-b border-dark-100 dark:border-dark-800 bg-dark-50/70 dark:bg-dark-900/60 text-xs uppercase tracking-wider">
                <th className="p-2 text-center font-semibold text-dark-500 dark:text-dark-400">Session</th>
                <th colSpan={Math.min(lunchAfterPeriod, periodsPerDay)} className="p-2 text-center font-semibold text-primary-600 dark:text-primary-400 border-l border-dark-100 dark:border-dark-800">
                  Morning Session (1st Half)
                </th>
                <th className="p-2 text-center font-semibold text-warning-600 dark:text-warning-400 border-l border-dark-100 dark:border-dark-800 bg-warning-50/40 dark:bg-warning-900/10">
                  Break
                </th>
                {periodsPerDay > lunchAfterPeriod && (
                  <th colSpan={periodsPerDay - lunchAfterPeriod} className="p-2 text-center font-semibold text-info-600 dark:text-info-400 border-l border-dark-100 dark:border-dark-800">
                    Afternoon Session (2nd Half)
                  </th>
                )}
              </tr>

              {/* Period & Timing Header Row */}
              <tr className="border-b border-dark-200 dark:border-dark-700 bg-dark-50 dark:bg-dark-800/50">
                <th className="w-24 p-3 text-center font-bold text-dark-800 dark:text-dark-100 text-sm">
                  DAY
                </th>
                {periods.map(period => (
                  <React.Fragment key={period}>
                    <th className="p-3 text-center font-semibold text-dark-800 dark:text-dark-100 text-sm border-l border-dark-200 dark:border-dark-700">
                      <div className="text-base font-bold">{period}</div>
                      <div className="text-[11px] font-medium text-dark-500 dark:text-dark-400 whitespace-nowrap mt-0.5">
                        ({periodTimes[period] || DEFAULT_PERIOD_TIMES[period] || `Period ${period}`})
                      </div>
                    </th>
                    {period === lunchAfterPeriod && (
                      <th className="w-12 p-2 text-center font-bold text-warning-700 dark:text-warning-300 text-xs border-l border-dark-200 dark:border-dark-700 bg-warning-50/50 dark:bg-warning-900/20">
                        LUNCH
                      </th>
                    )}
                  </React.Fragment>
                ))}
              </tr>
            </thead>

            <tbody>
              {DAYS.map((day, dayIndex) => (
                <tr key={day} className="border-b border-dark-100 dark:border-dark-800 last:border-0">
                  <th
                    scope="row"
                    className="w-24 p-3 text-center font-bold text-dark-800 dark:text-dark-100 text-sm bg-dark-50 dark:bg-dark-800/50"
                  >
                    <div>{day}</div>
                    <div className="text-[11px] font-normal text-dark-400 dark:text-dark-500">
                      {FULL_DAYS[day]}
                    </div>
                  </th>

                  {periods.map(period => {
                    const key = `${day}-${period}`
                    // Skip cell if previous period spanned 2 columns into this period
                    const prevDisplay = period > 1 && period - 1 !== lunchAfterPeriod ? getCellDisplay(day, period - 1) : null
                    if (prevDisplay?.span === 2) {
                      return (
                        <React.Fragment key={key}>
                          {period === lunchAfterPeriod && (
                            dayIndex === 0 ? (
                              <td
                                rowSpan={DAYS.length}
                                className="w-12 p-2 text-center align-middle font-bold tracking-widest text-warning-700 dark:text-warning-300 border-l border-dark-200 dark:border-dark-700 bg-warning-50/50 dark:bg-warning-900/20"
                              >
                                <div className="flex flex-col items-center justify-center gap-1.5 text-sm">
                                  <span>L</span>
                                  <span>U</span>
                                  <span>N</span>
                                  <span>C</span>
                                  <span>H</span>
                                </div>
                              </td>
                            ) : null
                          )}
                        </React.Fragment>
                      )
                    }

                    const cell = getCellDisplay(day, period)
                    const colSpan = cell?.span === 2 && period < periodsPerDay && period !== lunchAfterPeriod ? 2 : 1

                    return (
                      <React.Fragment key={key}>
                        <td
                          colSpan={colSpan}
                          className="p-1.5 border-l border-dark-200 dark:border-dark-700 align-middle"
                        >
                          <button
                            type="button"
                            onClick={() => handleCellClick(day, period)}
                            className={cn(
                              'w-full h-16 px-2.5 py-2 rounded-xl text-center transition-all border-2 flex flex-col items-center justify-center',
                              cell
                                ? 'bg-primary-50 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800 hover:border-primary-400'
                                : 'bg-dark-50 dark:bg-dark-800/70 border-dark-100 dark:border-dark-700 hover:border-primary-400 dark:hover:border-primary-600'
                            )}
                            aria-label={cell ? `${day} Period ${period}: ${cell.label}` : `${day} Period ${period}: Empty - Click to add`}
                          >
                            {cell ? (
                              <div className="w-full flex flex-col items-center justify-center gap-1">
                                <div className="flex items-center justify-center gap-1.5 max-w-full">
                                  <span
                                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: cell.color }}
                                  />
                                  <span className="font-bold text-sm text-dark-900 dark:text-dark-100 truncate">
                                    {cell.label}
                                  </span>
                                </div>
                                {colSpan === 2 && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300">
                                    2 hrs Lab
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-dark-300 dark:text-dark-600 text-xs font-medium">+ Add</span>
                            )}
                          </button>
                        </td>

                        {period === lunchAfterPeriod && dayIndex === 0 && (
                          <td
                            rowSpan={DAYS.length}
                            className="w-12 p-2 text-center align-middle font-bold text-warning-700 dark:text-warning-300 border-l border-dark-200 dark:border-dark-700 bg-warning-50/50 dark:bg-warning-900/20"
                          >
                            <div className="flex flex-col items-center justify-center gap-2 text-sm">
                              <span>L</span>
                              <span>U</span>
                              <span>N</span>
                              <span>C</span>
                              <span>H</span>
                            </div>
                          </td>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {Object.keys(schedule).length === 0 && (
          <div className="p-8 text-center border-t border-dark-100 dark:border-dark-800">
            <Grid className="w-10 h-10 text-dark-300 dark:text-dark-600 mx-auto mb-3" />
            <h3 className="font-medium text-dark-900 dark:text-dark-100 mb-1">Empty Timetable</h3>
            <p className="text-sm text-dark-500 dark:text-dark-400 mb-4">
              Click any slot to enter a subject, or load the sample timetable to edit quickly.
            </p>
            <Button variant="outline" size="sm" onClick={handleLoadSample} leftIcon={<Sparkles className="w-4 h-4" />}>
              Load Reference Timetable
            </Button>
          </div>
        )}
      </Card>

      {/* Legend */}
      <Card className="p-4">
        <h3 className="font-medium text-dark-900 dark:text-dark-100 mb-3">How it works</h3>
        <div className="grid sm:grid-cols-3 gap-4 text-sm">
          <div className="flex items-center gap-2 p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
            <div className="w-8 h-8 rounded bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Plus className="w-4 h-4 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <p className="font-medium text-dark-900 dark:text-dark-100">Click to Assign</p>
              <p className="text-dark-500 dark:text-dark-400">Pick a saved subject or type any name (auto-saves)</p>
            </div>
          </div>
          <div className="flex items-center gap-2 p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
            <div className="w-8 h-8 rounded bg-warning-100 dark:bg-warning-900/30 flex items-center justify-center">
              <Edit className="w-4 h-4 text-warning-600 dark:text-warning-400" />
            </div>
            <div>
              <p className="font-medium text-dark-900 dark:text-dark-100">2-Hour Labs</p>
              <p className="text-dark-500 dark:text-dark-400">Enable "Span 2 periods" for lab blocks</p>
            </div>
          </div>
          <div className="flex items-center gap-2 p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
            <div className="w-8 h-8 rounded bg-info-100 dark:bg-info-900/30 flex items-center justify-center">
              <Clock className="w-4 h-4 text-info-600 dark:text-info-400" />
            </div>
            <div>
              <p className="font-medium text-dark-900 dark:text-dark-100">Morning & Afternoon</p>
              <p className="text-dark-500 dark:text-dark-400">Periods before & after lunch map to daily sessions</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Add/Edit Slot Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingCell ? `${FULL_DAYS[editingCell.day]} — Period ${editingCell.period}` : 'Edit Slot'}
      >
        <form onSubmit={handleSaveCell} className="space-y-4">
          {subjects.length > 0 && (
            <Input
              label="Choose from Saved Subjects (Optional)"
              as="select"
              value={formData.subjectId}
              onChange={(e) => handleSubjectSelect(e.target.value)}
              options={[
                { value: '', label: '— Custom / Type below —' },
                ...subjects.map(s => ({ value: s.id, label: s.name }))
              ]}
            />
          )}

          <Input
            label="Subject / Class Name"
            value={formData.label}
            onChange={(e) => setFormData(prev => ({ ...prev, subjectId: '', label: e.target.value }))}
            placeholder="e.g., DL, OS, R&A/NPTEL, DL LAB"
            autoFocus
            autoComplete="off"
          />

          <Input
            label="Period Timing"
            value={formData.periodTime}
            onChange={(e) => setFormData(prev => ({ ...prev, periodTime: e.target.value }))}
            placeholder="e.g., 9:30 TO 10:30 AM"
            autoComplete="off"
          />

          {editingCell && editingCell.period < periodsPerDay && editingCell.period !== lunchAfterPeriod && (
            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-dark-50 dark:bg-dark-800 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.span === 2}
                onChange={(e) => setFormData(prev => ({ ...prev, span: e.target.checked ? 2 : 1 }))}
                className="w-4 h-4 rounded text-primary-600 focus:ring-primary-500"
              />
              <span className="text-sm font-medium text-dark-800 dark:text-dark-200">
                Span 2 periods (e.g., Lab across Period {editingCell.period} & {editingCell.period + 1})
              </span>
            </label>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            <Button type="button" variant="danger" onClick={handleClearCell} leftIcon={<Trash2 className="w-4 h-4" />}>
              Clear Slot
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save
              </Button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function TimetableSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton width="40%" height="28" />
        <div className="flex gap-3">
          <Skeleton width="80" height="40" variant="rectangular" />
          <Skeleton width="140" height="40" variant="rectangular" />
        </div>
      </div>
      <Card className="p-4">
        <Skeleton width="100%" height="40" />
      </Card>
      <Card className="overflow-hidden">
        <div className="p-8 text-center">
          <Skeleton variant="circular" width="48" height="48" className="mx-auto mb-4" />
          <Skeleton width="40%" className="mx-auto mb-2" />
          <Skeleton width="60%" className="mx-auto" />
        </div>
      </Card>
    </div>
  )
}
