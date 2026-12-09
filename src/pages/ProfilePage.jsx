import React, { useState, useEffect } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { useTheme } from '../contexts/ThemeContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Avatar } from '../components/ui/Avatar'
import { Badge, StatusBadge } from '../components/ui/Badge'
import { ProgressRing } from '../components/ui/ProgressRing'
import { LoadingScreen } from '../components/ui/LoadingScreen'
import { User, GraduationCap, Hash, Mail, Calendar, Settings, Save, Camera, X, CheckCircle } from 'lucide-react'
import { cn } from '../lib/utils'
import { calculatePercentage, getAttendanceStatus } from '../lib/attendance'

export function ProfilePage() {
  const { user, userProfile, updateUserProfile, updateProfile: updateAuthProfile } = useAuth()
  const { subjects, getOverallStats } = useAttendance()
  const { darkMode, toggleDarkMode } = useTheme()
  const { success: toastSuccess, error: toastError } = useToast()

  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState({
    displayName: userProfile?.displayName || '',
    rollNumber: userProfile?.rollNumber || '',
    branch: userProfile?.branch || '',
    semester: userProfile?.semester || '',
    email: user?.email || ''
  })
  const [saving, setSaving] = useState(false)
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || user?.photoURL || '')

  const stats = getOverallStats()

  const handleSave = async () => {
    setSaving(true)
    try {
      // Update display name in Auth if changed
      if (formData.displayName !== userProfile?.displayName) {
        await updateAuthProfile({ displayName: formData.displayName })
      }

      // Update profile in Firestore
      const result = await updateUserProfile({
        displayName: formData.displayName,
        rollNumber: formData.rollNumber.toUpperCase(),
        branch: formData.branch,
        semester: formData.semester
      })

      if (result.success) {
        toastSuccess('Profile updated!')
        setEditing(false)
      } else {
        toastError(result.error)
      }
    } catch (err) {
      toastError('Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  const handlePhotoChange = async (file) => {
    // In a real app, you'd upload to Firebase Storage
    // For now, we'll use a data URL
    const reader = new FileReader()
    reader.onloadend = () => {
      setPhotoURL(reader.result)
      // Update in auth profile
      updateAuthProfile({ photoURL: reader.result })
    }
    reader.readAsDataURL(file)
  }

  const BRANCHES = [
    'CSE', 'CSE-DS', 'CSE-AI', 'CSE-CS', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'BIO', 'OTHER'
  ]
  const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8']

  if (!userProfile) {
    return <LoadingScreen message="Loading profile..." />
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Profile</h1>
        <p className="text-dark-600 dark:text-dark-400">Manage your personal information and preferences</p>
      </div>

      {/* Profile Header Card */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-6">
          <div className="relative">
            <Avatar
              src={photoURL}
              name={formData.displayName || userProfile.displayName}
              size="2xl"
            />
            {editing && (
              <label className="absolute bottom-0 right-0 cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => e.target.files[0] && handlePhotoChange(e.target.files[0])}
                  className="sr-only"
                />
                <div className="w-10 h-10 rounded-full bg-primary-700 text-white flex items-center justify-center shadow-lg hover:bg-primary-800 transition-colors">
                  <Camera className="w-5 h-5" />
                </div>
              </label>
            )}
          </div>

          <div className="flex-1 text-center sm:text-left">
            <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100">
              {formData.displayName || userProfile.displayName || 'No Name Set'}
            </h2>
            <p className="text-dark-500 dark:text-dark-400 mt-1">{user?.email}</p>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
              {formData.rollNumber && (
                <Badge variant="outline">
                  <Hash className="w-3 h-3 mr-1" />
                  {formData.rollNumber}
                </Badge>
              )}
              {formData.branch && (
                <Badge variant="info">
                  <GraduationCap className="w-3 h-3 mr-1" />
                  {formData.branch}
                </Badge>
              )}
              {formData.semester && (
                <Badge variant="outline">
                  <Calendar className="w-3 h-3 mr-1" />
                  Sem {formData.semester}
                </Badge>
              )}
              <StatusBadge percentage={stats.percentage} className="ml-2" />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:ml-auto">
            {editing ? (
              <>
                <Button variant="ghost" onClick={() => { setFormData({ displayName: userProfile.displayName, rollNumber: userProfile.rollNumber, branch: userProfile.branch, semester: userProfile.semester, email: user?.email }); setEditing(false); }}>Cancel</Button>
                <Button onClick={handleSave} loading={saving} leftIcon={<Save className="w-4 h-4" />}>
                  Save
                </Button>
              </>
            ) : (
              <Button onClick={() => setEditing(true)} leftIcon={<Settings className="w-4 h-4" />}>
                Edit Profile
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Edit Form */}
      {editing && (
        <Card className="p-6">
          <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Full Name"
                value={formData.displayName}
                onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
                placeholder="John Doe"
                autoFocus
                leftIcon={<User className="w-5 h-5 text-dark-400" />}
              />

              <Input
                label="Roll Number"
                value={formData.rollNumber}
                onChange={(e) => setFormData(prev => ({ ...prev, rollNumber: e.target.value.toUpperCase() }))}
                placeholder="CS2024001"
                leftIcon={<Hash className="w-5 h-5 text-dark-400" />}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Input
                label="Branch"
                as="select"
                value={formData.branch}
                onChange={(e) => setFormData(prev => ({ ...prev, branch: e.target.value }))}
                options={[{ value: '', label: 'Select Branch' }, ...BRANCHES.map(b => ({ value: b, label: b }))]}
                leftIcon={<GraduationCap className="w-5 h-5 text-dark-400" />}
              >
                {[{ value: '', label: 'Select Branch' }, ...BRANCHES.map(b => ({ value: b, label: b }))].map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Input>

              <Input
                label="Semester"
                as="select"
                value={formData.semester}
                onChange={(e) => setFormData(prev => ({ ...prev, semester: e.target.value }))}
                options={[{ value: '', label: 'Select Semester' }, ...SEMESTERS.map(s => ({ value: s, label: `Sem ${s}` }))]}
                leftIcon={<Calendar className="w-5 h-5 text-dark-400" />}
              >
                {[{ value: '', label: 'Select Semester' }, ...SEMESTERS.map(s => ({ value: s, label: `Sem ${s}` }))].map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </Input>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="ghost" onClick={() => { setFormData({ displayName: userProfile.displayName, rollNumber: userProfile.rollNumber, branch: userProfile.branch, semester: userProfile.semester, email: user?.email }); setEditing(false); }}>Cancel</Button>
              <Button type="submit" loading={saving} leftIcon={<Save className="w-4 h-4" />}>
                Save Changes
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Stats Overview */}
      <Card className="p-6">
        <h3 className="font-semibold text-dark-900 dark:text-dark-100 mb-4">Attendance Overview</h3>

        <div className="flex flex-col sm:flex-row gap-6">
          <div className="flex-1 flex items-center gap-4">
            <div className="relative">
              <ProgressRing
                percentage={stats.percentage}
                size={100}
                strokeWidth={8}
                showPercentage
                showStatus
              />
            </div>
            <div>
              <p className="text-sm text-dark-500 dark:text-dark-400">Overall Attendance</p>
              <p className="text-3xl font-bold text-dark-900 dark:text-dark-100">{stats.percentage.toFixed(1)}%</p>
              <p className="text-sm text-dark-500 dark:text-dark-400 mt-1">
                {stats.attendedDays}/{stats.conductedDays} days ({stats.totalSemesterDays} sem days)
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <StatItem
              label="Current Streak"
              value={`${stats.streak} days`}
              icon={<span className="text-2xl">🔥</span>}
              color="warning"
            />
            <StatItem
              label="Longest Streak"
              value={`${stats.longestStreak} days`}
              icon={<span className="text-2xl">🏆</span>}
              color="info"
            />
            <StatItem
              label="Active Subjects"
              value={subjects.filter(s => s.conducted > 0).length}
              icon={<span className="text-2xl">📚</span>}
              color="primary"
            />
          </div>
        </div>

        {/* Safe/Recovery Info */}
        <div className="mt-6 p-4 rounded-xl border">
          {stats.percentage >= 75 ? (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-primary-50 dark:bg-primary-900/20 border-primary-200 dark:border-primary-800">
              <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                <span className="text-xl">🎯</span>
              </div>
              <div>
                <p className="font-medium text-primary-800 dark:text-primary-200">Safe Zone</p>
                <p className="text-sm text-primary-700 dark:text-primary-300">
                  You can miss <strong>{stats.safeBunkDays} more full day{stats.safeBunkDays === 1 ? '' : 's'}</strong> and still stay above 75%
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-xl bg-danger-50 dark:bg-danger-900/20 border-danger-200 dark:border-danger-800">
              <div className="w-10 h-10 rounded-xl bg-danger-100 dark:bg-danger-900/30 flex items-center justify-center">
                <span className="text-xl">🚨</span>
              </div>
              <div>
                <p className="font-medium text-danger-800 dark:text-danger-200">Recovery Needed</p>
                <p className="text-sm text-danger-700 dark:text-danger-300">
                  You must attend <strong>{stats.recoveryDays} consecutive full day{stats.recoveryDays === 1 ? '' : 's'}</strong> to reach 75%
                </p>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Subject Stats */}
      {subjects.length > 0 && (
        <Card>
          <div className="p-4 border-b border-dark-100 dark:border-dark-800">
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">Subject Breakdown</h3>
          </div>
          <div className="divide-y divide-dark-100 dark:divide-dark-800">
            {subjects.map(subject => {
              const percentage = calculatePercentage(subject.attended, subject.conducted)
              const status = getAttendanceStatus(percentage)

              if (subject.conducted === 0) {
                return (
                  <div key={subject.id} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: subject.color || '#22c55e' }}>
                        <span className="text-white font-bold">{subject.name.charAt(0)}</span>
                      </div>
                      <div>
                        <p className="font-medium text-dark-900 dark:text-dark-100">{subject.name}</p>
                        <p className="text-sm text-dark-500 dark:text-dark-400">No classes recorded yet</p>
                      </div>
                    </div>
                    <Badge variant="outline">Pending</Badge>
                  </div>
                )
              }

              return (
                <div key={subject.id} className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: subject.color || '#22c55e' }}>
                      <span className="text-white font-bold">{subject.name.charAt(0)}</span>
                    </div>
                    <div>
                      <p className="font-medium text-dark-900 dark:text-dark-100">{subject.name}</p>
                      <p className="text-sm text-dark-500 dark:text-dark-400">{subject.attended}/{subject.conducted} classes</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 w-full sm:w-auto">
                    <div className="w-32 sm:w-48 flex-1">
                      <ProgressRing percentage={percentage} size={50} strokeWidth={4} showPercentage={false} className="mx-auto sm:mx-0" />
                    </div>
                    <div className="text-right w-full sm:w-auto">
                      <p className={cn('font-bold', percentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
                        {percentage.toFixed(1)}%
                      </p>
                      <StatusBadge percentage={percentage} showIcon={false} className="mt-1" />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      {/* Danger Zone */}
      <Card className="border-danger-200 dark:border-danger-800">
        <div className="p-4 border-b border-danger-200 dark:border-danger-800">
          <h3 className="font-semibold text-danger-800 dark:text-danger-200 flex items-center gap-2">
            <span className="text-xl">⚠️</span>
            Danger Zone
          </h3>
        </div>
        <div className="p-4 space-y-3">
          <Button variant="outline" className="w-full justify-start text-danger-600 dark:text-danger-400 border-danger-200 dark:border-danger-800 hover:bg-danger-50 dark:hover:bg-danger-900/20" leftIcon={<X className="w-4 h-4" />}>
            Delete Account
          </Button>
          <p className="text-sm text-dark-500 dark:text-dark-400">
            This action is irreversible. All your attendance data, groups, and history will be permanently deleted.
          </p>
        </div>
      </Card>
    </div>
  )
}

function StatItem({ label, value, icon, color }) {
  const colors = {
    primary: 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400',
    warning: 'bg-warning-100 dark:bg-warning-900/30 text-warning-600 dark:text-warning-400',
    info: 'bg-info-100 dark:bg-info-900/30 text-info-600 dark:text-info-400',
    danger: 'bg-danger-100 dark:bg-danger-900/30 text-danger-600 dark:text-danger-400',
    success: 'bg-success-100 dark:bg-success-900/30 text-success-600 dark:text-success-400'
  }

  return (
    <div className={cn('p-4 rounded-xl text-center', colors[color])}>
      <div className="text-3xl mb-1">{icon}</div>
      <p className="text-sm text-dark-500 dark:text-dark-400">{label}</p>
      <p className="font-bold text-dark-900 dark:text-dark-100">{value}</p>
    </div>
  )
}