import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { Camera, RotateCcw, Save, ShieldCheck, Upload } from 'lucide-react'

const BRANCHES = ['CSE', 'CSE-DS', 'CSE-AI', 'CSE-CS', 'IT', 'ECE', 'EEE', 'MECH', 'CIVIL', 'CHEM', 'BIO', 'OTHER']
const SEMESTERS = ['1', '2', '3', '4', '5', '6', '7', '8']
const MAX_BASE64_BYTES = 40 * 1024 // < 40KB for direct Firestore storage

/**
 * Center-crop and compress an image file to 160x160 JPEG under 40KB using HTML5 Canvas
 */
function compressAvatarImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Invalid image file'))
      img.onload = () => {
        const size = 160
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')

        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)

        const qualities = [0.82, 0.7, 0.58, 0.45, 0.35]
        let resultUrl = ''
        for (const q of qualities) {
          resultUrl = canvas.toDataURL('image/jpeg', q)
          if (resultUrl.length <= MAX_BASE64_BYTES) break
        }
        resolve(resultUrl)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })
}

export function EditProfileModal({ isOpen, onClose }) {
  const { user, userProfile, isAdmin, updateUserProfile, updateProfile: updateAuthProfile } = useAuth()
  const { success: toastSuccess, error: toastError } = useToast()
  const fileInputRef = useRef(null)

  const googlePhoto =
    userProfile?.googlePhotoURL ||
    user?.providerData?.find(p => p.photoURL)?.photoURL ||
    user?.photoURL ||
    ''

  const [formData, setFormData] = useState({
    displayName: '',
    rollNumber: '',
    branch: '',
    semester: '',
    photoURL: ''
  })
  const [compressing, setCompressing] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isOpen && userProfile) {
      setFormData({
        displayName: userProfile.displayName || user?.displayName || '',
        rollNumber: userProfile.rollNumber || '',
        branch: userProfile.branch || '',
        semester: userProfile.semester || '',
        photoURL: userProfile.photoURL || googlePhoto
      })
    }
  }, [isOpen, userProfile, user, googlePhoto])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toastError('Please select an image file')
      return
    }
    try {
      setCompressing(true)
      const compressed = await compressAvatarImage(file)
      setFormData(prev => ({ ...prev, photoURL: compressed }))
      const kb = Math.round((compressed.length * 0.75) / 1024)
      toastSuccess(`Avatar cropped & compressed (${kb} KB)`)
    } catch (err) {
      toastError(err.message || 'Failed to process image')
    } finally {
      setCompressing(false)
      e.target.value = ''
    }
  }

  const handleUseGooglePhoto = () => {
    if (!googlePhoto) {
      toastError('No Google profile photo found')
      return
    }
    setFormData(prev => ({ ...prev, photoURL: googlePhoto }))
    toastSuccess('Switched to Google profile photo')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!formData.displayName.trim()) {
      toastError('Display name is required')
      return
    }

    setSaving(true)
    try {
      if (formData.displayName.trim() !== user?.displayName) {
        await updateAuthProfile({ displayName: formData.displayName.trim() })
      }

      const res = await updateUserProfile({
        displayName: formData.displayName.trim(),
        rollNumber: formData.rollNumber.trim().toUpperCase(),
        branch: formData.branch,
        semester: formData.semester,
        photoURL: formData.photoURL
      })

      if (res.success) {
        toastSuccess('Profile updated across Squad & Leaderboard!')
        onClose()
      } else {
        toastError(res.error)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Profile" size="md">
      <form onSubmit={handleSave} className="space-y-4">
        {/* Avatar Preview & Upload Controls */}
        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-dark-50 dark:bg-dark-800/60 border border-dark-100 dark:border-dark-700">
          <div className="relative">
            <Avatar
              src={formData.photoURL}
              name={formData.displayName || user?.email}
              size="xl"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-primary-600 text-white flex items-center justify-center shadow-lg hover:bg-primary-700 transition-colors"
              aria-label="Upload custom profile picture"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <p className="font-semibold text-dark-900 dark:text-dark-100 text-sm">
                Custom Profile Picture
              </p>
              {isAdmin && (
                <Badge variant="gold" className="text-[11px]">
                  <ShieldCheck className="w-3 h-3" />
                  Admin
                </Badge>
              )}
            </div>
            <p className="text-xs text-dark-500 dark:text-dark-400">
              Auto-cropped to 160×160px JPEG (&lt;40KB) — saved directly in Firestore.
            </p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                loading={compressing}
                onClick={() => fileInputRef.current?.click()}
                leftIcon={<Upload className="w-3.5 h-3.5" />}
              >
                Upload Photo
              </Button>
              {googlePhoto && formData.photoURL !== googlePhoto && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleUseGooglePhoto}
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Use Google Photo
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Input
            label="Full Name"
            value={formData.displayName}
            onChange={(e) => setFormData(prev => ({ ...prev, displayName: e.target.value }))}
            placeholder="Your Name"
          />
          <Input
            label="Roll Number"
            value={formData.rollNumber}
            onChange={(e) => setFormData(prev => ({ ...prev, rollNumber: e.target.value.toUpperCase() }))}
            placeholder="24A51A4430"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Input
            label="Branch"
            as="select"
            value={formData.branch}
            onChange={(e) => setFormData(prev => ({ ...prev, branch: e.target.value }))}
            options={[{ value: '', label: 'Select Branch' }, ...BRANCHES.map(b => ({ value: b, label: b }))]}
          />
          <Input
            label="Semester"
            as="select"
            value={formData.semester}
            onChange={(e) => setFormData(prev => ({ ...prev, semester: e.target.value }))}
            options={[{ value: '', label: 'Select Semester' }, ...SEMESTERS.map(s => ({ value: s, label: `Sem ${s}` }))]}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} leftIcon={<Save className="w-4 h-4" />}>
            Save Profile
          </Button>
        </div>
      </form>
    </Modal>
  )
}
