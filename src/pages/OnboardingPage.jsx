import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Card } from '../components/ui/Card'
import { LoadingSpinner } from '../components/ui/LoadingScreen'
import { User, GraduationCap, Hash, Users, ArrowRight, ArrowLeft, CheckCircle } from 'lucide-react'

const BRANCHES = [
  'CSE', 'CSE-DS', 'CSE-AI', 'CSE-CS', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'BIO', 'OTHER'
]

const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8']

export function OnboardingPage() {
  const navigate = useNavigate()
  const { user, userProfile, isAdmin, updateUserProfile, createGroup, joinGroup } = useAuth()
  const { saveSemesterConfig } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    displayName: userProfile?.displayName || user?.displayName || '',
    rollNumber: userProfile?.rollNumber || '',
    branch: userProfile?.branch || '',
    semester: userProfile?.semester || '',
    totalDays: 93,
    groupAction: 'create' // 'create' or 'join'
  })
  const [groupData, setGroupData] = useState({
    groupName: '',
    inviteCode: ''
  })
  const [errors, setErrors] = useState({})

  const validateStep1 = () => {
    const newErrors = {}
    if (!formData.displayName.trim()) newErrors.displayName = 'Name is required'
    if (!formData.rollNumber.trim()) newErrors.rollNumber = 'Roll number is required'
    if (!formData.branch) newErrors.branch = 'Branch is required'
    if (!formData.semester) newErrors.semester = 'Semester is required'
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const validateStep2 = () => {
    if (formData.groupAction === 'create') {
      if (!groupData.groupName.trim()) {
        setErrors({ groupName: 'Group name is required' })
        return false
      }
    } else {
      if (!groupData.inviteCode.trim()) {
        setErrors({ inviteCode: 'Invite code is required' })
        return false
      }
      if (!/^\d{6}$/.test(groupData.inviteCode)) {
        setErrors({ inviteCode: 'Invalid invite code format' })
        return false
      }
    }
    setErrors({})
    return true
  }

  const handleNext = async () => {
    if (step === 1) {
      if (!validateStep1()) return
      setStep(2)
    } else if (step === 2) {
      if (!validateStep2()) return
      await completeOnboarding()
    }
  }

  const handleBack = () => {
    if (step > 1) setStep(step - 1)
  }

  const completeOnboarding = async () => {
    setLoading(true)
    try {
      await updateUserProfile({
        displayName: formData.displayName.trim(),
        rollNumber: formData.rollNumber.trim().toUpperCase(),
        branch: formData.branch,
        semester: formData.semester
      })

      if (isAdmin) {
        await saveSemesterConfig({
          semesterName: `Sem ${formData.semester || '1'}`,
          totalDays: Number(formData.totalDays) || 93
        })
      }

      if (formData.groupAction === 'create' && groupData.groupName.trim()) {
        const res = await createGroup(groupData.groupName.trim())
        if (!res.success) toastError(res.error)
      } else if (formData.groupAction === 'join' && groupData.inviteCode.trim()) {
        const res = await joinGroup(groupData.inviteCode.trim())
        if (!res.success) toastError(res.error)
      }

      toastSuccess('Welcome to Attendance Tracker!')
      navigate('/')
    } catch (err) {
      console.error('Onboarding error:', err)
      toastError('Failed to save setup')
    } finally {
      setLoading(false)
    }
  }

  const steps = [
    { number: 1, title: 'Profile', description: 'Tell us about yourself' },
    { number: 2, title: 'Squad', description: 'Create or join a friend group' }
  ]

  return (
    <div className="min-h-screen page-container">
      <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-12">
        {/* Progress Steps */}
        <div className="mb-10">
          <div className="flex items-center justify-between">
            {steps.map((s, i) => (
              <React.Fragment key={s.number}>
                <div className="flex flex-col items-center">
                  <div className={`
                    w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold transition-all duration-300
                    ${step > s.number
                      ? 'bg-primary-500 text-white'
                      : step === s.number
                      ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 ring-4 ring-primary-500/20'
                      : 'bg-dark-100 dark:bg-dark-800 text-dark-400 dark:text-dark-500'
                    }
                  `}>
                    {step > s.number ? <CheckCircle className="w-6 h-6" /> : s.number}
                  </div>
                  <p className="mt-2 text-sm font-medium text-dark-900 dark:text-dark-100">{s.title}</p>
                  <p className="text-xs text-dark-500 dark:text-dark-400 text-center w-24">{s.description}</p>
                </div>
                {i < steps.length - 1 && (
                  <div className={`
                    flex-1 h-1 mx-2 rounded
                    ${step > s.number ? 'bg-primary-500' : 'bg-dark-100 dark:bg-dark-800'}
                  `} />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Form */}
        <Card className="p-6 sm:p-8">
          {/* Step 1: Profile */}
          {step === 1 && (
            <form onSubmit={(e) => { e.preventDefault(); handleNext(); }} className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100 mb-1">Your Profile</h2>
                <p className="text-dark-600 dark:text-dark-400">Help your friends recognize you</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  value={formData.displayName}
                  onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
                  error={errors.displayName}
                  placeholder="John Doe"
                  autoFocus
                  leftIcon={<User className="w-5 h-5 text-dark-400" />}
                />

                <Input
                  label="Roll Number"
                  value={formData.rollNumber}
                  onChange={(e) => setFormData(prev => ({ ...prev, rollNumber: e.target.value.toUpperCase() }))}
                  error={errors.rollNumber}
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
                  error={errors.branch}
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
                  error={errors.semester}
                  options={[{ value: '', label: 'Select Semester' }, ...SEMESTERS.map(s => ({ value: s, label: `Sem ${s}` }))]}
                  leftIcon={<GraduationCap className="w-5 h-5 text-dark-400" />}
                >
                  {[{ value: '', label: 'Select Semester' }, ...SEMESTERS.map(s => ({ value: s, label: `Sem ${s}` }))].map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </Input>
              </div>

              {isAdmin && (
                <div>
                  <Input
                    label="Semester Working Days Cap (Admin)"
                    type="number"
                    min="1"
                    max="365"
                    value={formData.totalDays}
                    onChange={(e) => setFormData(prev => ({ ...prev, totalDays: Math.max(1, parseInt(e.target.value, 10) || 93) }))}
                    hint={`Pre-configured: 93 days (75% min = ${Math.ceil((formData.totalDays || 93) * 0.75)} days)`}
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4">
                <Button type="submit" size="lg" rightIcon={<ArrowRight className="w-5 h-5" />}>
                  Continue
                </Button>
              </div>
            </form>
          )}

          {/* Step 2: Squad */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100 mb-1">Join Your Squad</h2>
                <p className="text-dark-600 dark:text-dark-400">Compete with friends on the leaderboard</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, groupAction: 'create' }))}
                  className={`
                    p-6 rounded-2xl border-2 transition-all text-left
                    ${formData.groupAction === 'create'
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                      : 'border-dark-200 dark:border-dark-700 hover:border-primary-300 dark:hover:border-primary-700'
                    }
                  `}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
                      <Users className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                    </div>
                    <span className="font-semibold text-dark-900 dark:text-dark-100">Create New Squad</span>
                  </div>
                  <p className="text-sm text-dark-600 dark:text-dark-400 ml-10">Start a new group and invite friends</p>
                </button>

                <button
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, groupAction: 'join' }))}
                  className={`
                    p-6 rounded-2xl border-2 transition-all text-left
                    ${formData.groupAction === 'join'
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20'
                      : 'border-dark-200 dark:border-dark-700 hover:border-primary-300 dark:hover:border-primary-700'
                    }
                  `}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-info-100 dark:bg-info-900/30 flex items-center justify-center">
                      <Hash className="w-5 h-5 text-info-600 dark:text-info-400" />
                    </div>
                    <span className="font-semibold text-dark-900 dark:text-dark-100">Join Existing Squad</span>
                  </div>
                  <p className="text-sm text-dark-600 dark:text-dark-400 ml-10">Enter a 6-digit invite code from a friend</p>
                </button>
              </div>

              {formData.groupAction === 'create' && (
                <div className="space-y-4">
                  <Input
                    label="Squad Name"
                    value={groupData.groupName}
                    onChange={(e) => setGroupData(prev => ({ ...prev, groupName: e.target.value }))}
                    error={errors.groupName}
                    placeholder="Code Warriors"
                    leftIcon={<Users className="w-5 h-5 text-dark-400" />}
                  />
                </div>
              )}

              {formData.groupAction === 'join' && (
                <div className="space-y-4">
                  <Input
                    label="Invite Code"
                    value={groupData.inviteCode}
                    onChange={(e) => setGroupData(prev => ({ ...prev, inviteCode: e.target.value }))}
                    error={errors.inviteCode}
                    placeholder="123456"
                    maxLength={6}
                    leftIcon={<Hash className="w-5 h-5 text-dark-400" />}
                  />
                  <p className="text-sm text-dark-500 dark:text-dark-400">Ask your friend for their squad's 6-digit invite code</p>
                </div>
              )}

              <div className="flex justify-between gap-3 pt-4">
                <Button variant="ghost" size="lg" onClick={handleBack} leftIcon={<ArrowLeft className="w-5 h-5" />}>
                  Back
                </Button>
                <Button type="button" onClick={handleNext} size="lg" loading={loading} rightIcon={<ArrowRight className="w-5 h-5" />}>
                  {loading ? 'Setting up...' : 'Get Started'}
                </Button>
              </div>

              <p className="text-center text-sm text-dark-500 dark:text-dark-400">
                You can skip this and create/join a squad later from the Squad page
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}