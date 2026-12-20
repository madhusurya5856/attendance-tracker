import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useAttendance } from '../../contexts/AttendanceContext'
import { useToast } from '../../contexts/ToastContext'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Badge } from '../ui/Badge'
import { parseLocalDate, toLocalDateString, formatDate } from '../../lib/utils'
import { cn } from '../../lib/utils'
import { X, Bell, AlertTriangle, Clock, CheckCircle2, Plus, Trash2, Calendar, Pencil } from 'lucide-react'

const PRIORITY_VARIANTS = {
  Exam: 'danger',
  Deadline: 'warning',
  Fee: 'info',
  Notice: 'default'
}

function getCountdownInfo(dueDateStr) {
  if (!dueDateStr) return { label: 'No date', variant: 'default' }
  const today = parseLocalDate(toLocalDateString(new Date()))
  const due = parseLocalDate(dueDateStr)
  const diffDays = Math.round((due - today) / (1000 * 60 * 60 * 24))

  if (diffDays < 0) return { label: `Overdue (${Math.abs(diffDays)}d)`, variant: 'danger' }
  if (diffDays === 0) return { label: 'Today', variant: 'danger' }
  if (diffDays === 1) return { label: 'Tomorrow', variant: 'warning' }
  return { label: `Due in ${diffDays} days`, variant: diffDays <= 3 ? 'warning' : 'info' }
}

export function RemindersDrawer({ isOpen, onClose }) {
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const {
    reminders,
    completedReminderIds,
    smartAlerts,
    addReminder,
    updateReminder,
    deleteReminder,
    toggleReminderComplete
  } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [showAddForm, setShowAddForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    title: '',
    description: '',
    dueDate: toLocalDateString(new Date()),
    priority: 'Exam'
  })

  if (!isOpen) return null

  const canManageReminder = (item) => {
    if (isAdmin) return true
    if (!user || !item) return false
    if (item.createdByUid && item.createdByUid === user.uid) return true
    if (item.createdBy && user.email && item.createdBy.toLowerCase() === user.email.toLowerCase()) return true
    return false
  }

  const resetForm = () => {
    setForm({ title: '', description: '', dueDate: toLocalDateString(new Date()), priority: 'Exam' })
    setEditingId(null)
    setShowAddForm(false)
  }

  const handleEditReminder = (item) => {
    setEditingId(item.id)
    setForm({
      title: item.title || '',
      description: item.description || '',
      dueDate: item.dueDate || toLocalDateString(new Date()),
      priority: item.priority || 'Notice'
    })
    setShowAddForm(true)
  }

  const handlePostReminder = async (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.dueDate) {
      toastError('Title and due date are required')
      return
    }
    setSubmitting(true)
    const res = editingId
      ? await updateReminder(editingId, form)
      : await addReminder(form)
    setSubmitting(false)
    if (res.success) {
      toastSuccess(editingId ? 'Reminder updated!' : 'Squad reminder posted!')
      resetForm()
    } else {
      toastError(res.error)
    }
  }

  const handleDeleteReminder = async (id) => {
    const res = await deleteReminder(id)
    if (res.success) {
      toastSuccess('Reminder deleted')
      if (editingId === id) resetForm()
    } else {
      toastError(res.error)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Squad Reminders & Smart Alerts">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-dark-900 h-full shadow-2xl border-l border-dark-100 dark:border-dark-800 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Bell className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            </div>
            <div>
              <h2 className="font-bold text-dark-900 dark:text-dark-100">Reminders & Alerts</h2>
              <p className="text-xs text-dark-500 dark:text-dark-400">Exams, deadlines & smart attendance alerts</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-dark-400 hover:text-dark-700 dark:hover:text-dark-200 hover:bg-dark-100 dark:hover:bg-dark-800"
            aria-label="Close reminders drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Automated Smart Alerts */}
          {smartAlerts.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-dark-500 dark:text-dark-400">
                Smart Alerts
              </h3>
              {smartAlerts.map(alert => (
                <div
                  key={alert.id}
                  className={cn(
                    'p-3.5 rounded-xl border flex items-start gap-3',
                    alert.type === 'borderline'
                      ? 'bg-warning-50 dark:bg-warning-900/20 border-warning-200 dark:border-warning-800'
                      : 'bg-danger-50 dark:bg-danger-900/20 border-danger-200 dark:border-danger-800'
                  )}
                >
                  <AlertTriangle className={cn(
                    'w-5 h-5 flex-shrink-0 mt-0.5',
                    alert.type === 'borderline' ? 'text-warning-600 dark:text-warning-400' : 'text-danger-600 dark:text-danger-400'
                  )} />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm text-dark-900 dark:text-dark-100">{alert.title}</p>
                    <p className="text-xs text-dark-600 dark:text-dark-300 mt-0.5">{alert.message}</p>
                    {alert.type === 'unmarked' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2"
                        onClick={() => {
                          onClose()
                          navigate('/')
                        }}
                      >
                        Mark Today Now
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Post / Edit Reminder Button & Form (All Authenticated Members) */}
          {user && (
            <div className="space-y-3">
              {!showAddForm ? (
                <Button
                  fullWidth
                  variant="outline"
                  onClick={() => {
                    setEditingId(null)
                    setForm({ title: '', description: '', dueDate: toLocalDateString(new Date()), priority: 'Exam' })
                    setShowAddForm(true)
                  }}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  Post Squad Reminder / Deadline
                </Button>
              ) : (
                <form onSubmit={handlePostReminder} className="p-4 rounded-2xl bg-dark-50 dark:bg-dark-800 border border-dark-200 dark:border-dark-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-dark-900 dark:text-dark-100">
                      {editingId ? 'Edit Squad Reminder' : 'New Squad Reminder'}
                    </span>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="text-xs text-dark-500 hover:text-dark-700 dark:hover:text-dark-300"
                    >
                      Cancel
                    </button>
                  </div>

                  <Input
                    label="Title"
                    value={form.title}
                    onChange={(e) => setForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="e.g., I Mid Exam Fee Last Date"
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <Input
                      label="Due Date"
                      type="date"
                      value={form.dueDate}
                      onChange={(e) => setForm(prev => ({ ...prev, dueDate: e.target.value }))}
                    />
                    <Input
                      label="Priority"
                      as="select"
                      value={form.priority}
                      onChange={(e) => setForm(prev => ({ ...prev, priority: e.target.value }))}
                      options={[
                        { value: 'Exam', label: 'Exam' },
                        { value: 'Deadline', label: 'Deadline' },
                        { value: 'Fee', label: 'Fee' },
                        { value: 'Notice', label: 'Notice' }
                      ]}
                    />
                  </div>

                  <Input
                    label="Details (Optional)"
                    value={form.description}
                    onChange={(e) => setForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Room no, lab record note, fee amount..."
                  />

                  <Button type="submit" fullWidth loading={submitting}>
                    {editingId ? 'Save Changes' : 'Post to All Squad Members'}
                  </Button>
                </form>
              )}
            </div>
          )}

          {/* Posted Reminders & Deadlines List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-dark-500 dark:text-dark-400">
                Deadlines & Notices ({reminders.length})
              </h3>
            </div>

            {reminders.length === 0 ? (
              <div className="text-center py-10 px-4 rounded-2xl bg-dark-50 dark:bg-dark-800/50 border border-dark-100 dark:border-dark-800">
                <Clock className="w-8 h-8 text-dark-300 dark:text-dark-600 mx-auto mb-2" />
                <p className="text-sm font-medium text-dark-700 dark:text-dark-300">No reminders posted yet</p>
                <p className="text-xs text-dark-500 dark:text-dark-400 mt-1">
                  Exam dates, lab deadlines & fee alerts posted by squad members appear here.
                </p>
              </div>
            ) : (
              reminders.map(item => {
                const isDone = completedReminderIds.includes(item.id)
                const countdown = getCountdownInfo(item.dueDate)
                const priorityVariant = PRIORITY_VARIANTS[item.priority] || 'default'
                const canModify = canManageReminder(item)
                const posterName = item.createdByName || item.createdBy?.split('@')[0] || 'Admin'

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'p-3.5 rounded-2xl border transition-all',
                      isDone
                        ? 'bg-dark-50/60 dark:bg-dark-800/30 border-dark-100 dark:border-dark-800 opacity-70'
                        : 'bg-white dark:bg-dark-800/70 border-dark-200 dark:border-dark-700'
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleReminderComplete(item.id)}
                        className={cn(
                          'mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-colors',
                          isDone
                            ? 'bg-primary-500 border-primary-500 text-white'
                            : 'border-dark-300 dark:border-dark-600 hover:border-primary-500'
                        )}
                        aria-label={isDone ? 'Mark as pending' : 'Mark as completed'}
                      >
                        {isDone && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge variant={priorityVariant} className="text-[11px]">{item.priority}</Badge>
                            {!isDone && (
                              <Badge variant={countdown.variant} className="text-[11px]">
                                {countdown.label}
                              </Badge>
                            )}
                            {isDone && <Badge variant="success" className="text-[11px]">Completed</Badge>}
                          </div>

                          {canModify && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditReminder(item)}
                                className="p-1 rounded-lg text-dark-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20"
                                aria-label="Edit reminder"
                                title="Edit reminder"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteReminder(item.id)}
                                className="p-1 rounded-lg text-danger-400 hover:text-danger-600 hover:bg-danger-50 dark:hover:bg-danger-900/20"
                                aria-label="Delete reminder"
                                title="Delete reminder"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <p className={cn(
                          'font-semibold text-sm mt-1.5',
                          isDone ? 'line-through text-dark-400 dark:text-dark-500' : 'text-dark-900 dark:text-dark-100'
                        )}>
                          {item.title}
                        </p>

                        {item.description && (
                          <p className="text-xs text-dark-600 dark:text-dark-400 mt-1">
                            {item.description}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 flex-wrap mt-1.5">
                          <p className="text-[11px] text-dark-400 dark:text-dark-500 flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Due: {formatDate(item.dueDate, { weekday: 'short', day: 'numeric', month: 'short' })}
                          </p>
                          <p className="text-[11px] text-dark-400 dark:text-dark-500">
                            Posted by {posterName}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
