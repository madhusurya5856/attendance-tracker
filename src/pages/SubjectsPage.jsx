import React, { useState, useEffect } from 'react'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Badge, StatusBadge } from '../components/ui/Badge'
import { ProgressBar } from '../components/ui/ProgressRing'
import { LoadingSpinner, Skeleton } from '../components/ui/LoadingScreen'
import { Plus, Edit, Trash2, Target, AlertTriangle, CheckCircle, X } from 'lucide-react'
import { cn } from '../lib/utils'
import { calculatePercentage, getAttendanceStatus } from '../lib/attendance'

export function SubjectsPage() {
  const { subjects, loading, addSubject, updateSubject, deleteSubject, getSubjectStats, refreshData } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [showModal, setShowModal] = useState(false)
  const [editingSubject, setEditingSubject] = useState(null)
  const [formData, setFormData] = useState({ name: '', color: '#22c55e' })
  const [submitting, setSubmitting] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(null)

  const colors = [
    '#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899',
    '#06b6d4', '#84cc16', '#f97316', '#6366f1', '#14b8a6', '#eab308'
  ]

  const handleOpenModal = (subject = null) => {
    if (subject) {
      setEditingSubject(subject)
      setFormData({ name: subject.name, color: subject.color || '#22c55e' })
    } else {
      setEditingSubject(null)
      setFormData({ name: '', color: '#22c55e' })
    }
    setShowModal(true)
  }

  const handleCloseModal = () => {
    setShowModal(false)
    setEditingSubject(null)
    setFormData({ name: '', color: '#22c55e' })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.name.trim()) return

    setSubmitting(true)
    let result

    if (editingSubject) {
      result = await updateSubject(editingSubject.id, { name: formData.name.trim(), color: formData.color })
    } else {
      result = await addSubject({ name: formData.name.trim(), color: formData.color })
    }

    setSubmitting(false)

    if (result.success) {
      toastSuccess(editingSubject ? 'Subject updated!' : 'Subject added!')
      handleCloseModal()
      refreshData()
    } else {
      toastError(result.error)
    }
  }

  const handleDelete = async (subjectId) => {
    setDeleteConfirm(subjectId)
  }

  const confirmDelete = async () => {
    if (!deleteConfirm) return
    const result = await deleteSubject(deleteConfirm)
    if (result.success) {
      toastSuccess('Subject deleted')
      refreshData()
    } else {
      toastError(result.error)
    }
    setDeleteConfirm(null)
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton width="40%" height="28" />
          <Skeleton width="80" height="40" variant="rectangular" />
        </div>
        <div className="grid gap-4">
          {[1, 2, 3].map(i => <SubjectCardSkeleton key={i} />)}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Subjects</h1>
          <p className="text-dark-600 dark:text-dark-400">Manage your subjects and track attendance per course</p>
        </div>
        <Button onClick={() => handleOpenModal()} leftIcon={<Plus className="w-4 h-4" />}>
          Add Subject
        </Button>
      </div>

      {/* Subjects Grid */}
      {subjects.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="w-16 h-16 rounded-2xl bg-dark-100 dark:bg-dark-800 flex items-center justify-center mx-auto mb-4">
            <Target className="w-8 h-8 text-dark-400 dark:text-dark-500" />
          </div>
          <h3 className="text-lg font-semibold text-dark-900 dark:text-dark-100 mb-2">No subjects yet</h3>
          <p className="text-dark-600 dark:text-dark-400 mb-6">Add your first subject to start tracking attendance</p>
          <Button onClick={() => handleOpenModal()} leftIcon={<Plus className="w-4 h-4" />}>
            Add Your First Subject
          </Button>
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map(subject => {
            const stats = getSubjectStats(subject.id)
            const status = getAttendanceStatus(stats.percentage)

            return (
              <SubjectCard
                key={subject.id}
                subject={subject}
                stats={stats}
                status={status}
                onEdit={() => handleOpenModal(subject)}
                onDelete={() => handleDelete(subject.id)}
              />
            )
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={handleCloseModal}
        title={editingSubject ? 'Edit Subject' : 'Add Subject'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Subject Name"
            value={formData.name}
            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
            placeholder="e.g., Data Structures"
            autoFocus
            autoComplete="off"
          />

          <div>
            <label className="label">Color</label>
            <div className="flex flex-wrap gap-2">
              {colors.map(color => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, color }))}
                  className={cn(
                    'w-10 h-10 rounded-xl border-2 transition-all',
                    formData.color === color
                      ? 'border-primary-500 ring-2 ring-primary-500/20 scale-110'
                      : 'border-transparent hover:border-dark-300 dark:hover:border-dark-600'
                  )}
                  style={{ backgroundColor: color }}
                  aria-label={`Color ${color}`}
                  aria-pressed={formData.color === color}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={handleCloseModal}>Cancel</Button>
            <Button type="submit" loading={submitting}>
              {editingSubject ? 'Save Changes' : 'Add Subject'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        title="Delete Subject"
        variant="danger"
      >
        <p className="text-dark-600 dark:text-dark-400">
          Are you sure you want to delete this subject? This will also remove all attendance records for it.
        </p>
        <div className="flex justify-end gap-3 pt-4">
          <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>Cancel</Button>
          <Button variant="danger" onClick={confirmDelete}>Delete</Button>
        </div>
      </Modal>
    </div>
  )
}

function SubjectCard({ subject, stats, status, onEdit, onDelete }) {
  return (
    <Card className="p-4 relative group">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ backgroundColor: subject.color || '#22c55e' }}>
            <span className="text-white font-bold text-lg">{subject.name.charAt(0)}</span>
          </div>
          <div>
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">{subject.name}</h3>
            <StatusBadge percentage={stats.percentage} showIcon={false} className="mt-1" />
          </div>
        </div>
        <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
          <button onClick={onEdit} className="p-2 rounded-xl text-dark-400 hover:text-dark-600 dark:hover:text-dark-300 hover:bg-dark-100 dark:hover:bg-dark-800" aria-label="Edit subject">
            <Edit className="w-4 h-4" />
          </button>
          <button onClick={onDelete} className="p-2 rounded-xl text-danger-400 hover:text-danger-600 hover:bg-danger-50 dark:hover:bg-danger-900/20" aria-label="Delete subject">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {stats.conducted === 0 ? (
        <div className="text-center py-4 text-dark-500 dark:text-dark-400">
          <p className="text-sm">No classes recorded yet</p>
          <p className="text-xs mt-1">Start marking attendance to see stats</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-dark-600 dark:text-dark-400">Attendance</span>
            <span className={cn('font-bold', stats.percentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
              {stats.percentage.toFixed(1)}%
            </span>
          </div>
          <ProgressBar percentage={stats.percentage} height={6} />

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-dark-50 dark:bg-dark-800">
              <p className="text-xl font-bold text-dark-900 dark:text-dark-100">{stats.attended}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Attended</p>
            </div>
            <div className="p-2 rounded-xl bg-dark-50 dark:bg-dark-800">
              <p className="text-xl font-bold text-dark-900 dark:text-dark-100">{stats.conducted}</p>
              <p className="text-xs text-dark-500 dark:text-dark-400">Total</p>
            </div>
            <div className="p-2 rounded-xl bg-dark-50 dark:bg-dark-800">
              <p className="text-xl font-bold" style={{ color: stats.percentage >= 75 ? '#22c55e' : '#ef4444' }}>
                {stats.percentage >= 75 ? stats.safeBunks : stats.recoveryClasses}
              </p>
              <p className="text-xs text-dark-500 dark:text-dark-400">
                {stats.percentage >= 75 ? 'Safe Bunks' : 'To Recover'}
              </p>
            </div>
          </div>

          <div className="pt-2 border-t border-dark-100 dark:border-dark-800 flex items-center justify-between text-xs text-dark-500 dark:text-dark-400">
            <span>{status.icon} {status.label}</span>
            <span>{status.description}</span>
          </div>
        </div>
      )}
    </Card>
  )
}

function SubjectCardSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton variant="circular" width="48" height="48" />
        <div className="flex-1 space-y-2">
          <Skeleton width="60%" />
          <Skeleton width="40%" />
        </div>
      </div>
      <Skeleton width="100%" />
      <Skeleton width="80%" />
      <div className="grid grid-cols-3 gap-2">
        <Skeleton variant="rectangular" height="60" />
        <Skeleton variant="rectangular" height="60" />
        <Skeleton variant="rectangular" height="60" />
      </div>
    </Card>
  )
}