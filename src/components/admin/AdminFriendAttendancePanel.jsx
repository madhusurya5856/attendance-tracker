import React, { useState, useEffect } from 'react'
import { collection, doc, onSnapshot } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useAuth } from '../../contexts/AuthContext'
import { useAttendance } from '../../contexts/AttendanceContext'
import { useToast } from '../../contexts/ToastContext'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Modal } from '../ui/Modal'
import { Avatar } from '../ui/Avatar'
import { Badge, StatusBadge } from '../ui/Badge'
import { toLocalDateString, formatDate, cn } from '../../lib/utils'
import { ShieldCheck, CheckCircle, XCircle, Users, Clock } from 'lucide-react'

export function AdminFriendAttendancePanel() {
  const { userProfile, isAdmin } = useAuth()
  const { groupMembers, adminMarkFriendAttendance } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [selectedDate, setSelectedDate] = useState(toLocalDateString(new Date()))
  const [busyUid, setBusyUid] = useState(null)
  const [confirmClearMember, setConfirmClearMember] = useState(null)
  const [statusByUid, setStatusByUid] = useState({})
  const [liveStatsByUid, setLiveStatsByUid] = useState({})

  // Real-time listener for every member's attendance record on selectedDate
  useEffect(() => {
    if (!isAdmin || !selectedDate || groupMembers.length === 0) {
      setStatusByUid({})
      return
    }

    const recordId = `day_${selectedDate}`
    const unsubs = groupMembers.map(member => {
      const ref = doc(db, 'users', member.uid, 'attendance', recordId)
      return onSnapshot(
        ref,
        (snap) => {
          const data = snap.exists() ? snap.data() : null
          setStatusByUid(prev => ({
            ...prev,
            [member.uid]: data
              ? { status: data.status || null, session: data.session || null }
              : null
          }))
        },
        () => {
          // Ignore snapshot read error if member doc is unreachable
        }
      )
    })

    return () => {
      unsubs.forEach(unsub => unsub())
    }
  }, [isAdmin, selectedDate, groupMembers])

  // Real-time listener for squad member stats (%) so friend updates reflect live
  useEffect(() => {
    if (!isAdmin || !userProfile?.groupId) {
      setLiveStatsByUid({})
      return
    }

    const unsub = onSnapshot(
      collection(db, 'groups', userProfile.groupId, 'members'),
      (snap) => {
        const nextStats = {}
        snap.docs.forEach(d => {
          const data = d.data()
          if (data?.stats) nextStats[d.id] = data.stats
        })
        setLiveStatsByUid(nextStats)
      },
      () => {}
    )

    return () => unsub()
  }, [isAdmin, userProfile?.groupId])

  if (!isAdmin) return null

  const handleMark = async (member, status) => {
    const currentStatus = statusByUid[member.uid]?.status || null
    if (currentStatus === status) {
      toastSuccess(`${member.displayName || 'Member'} is already marked ${status === 'half' ? 'Half Day' : status}. Tap Clear to remove it.`)
      return
    }

    setBusyUid(`${member.uid}-${status}`)
    const res = await adminMarkFriendAttendance(member.uid, selectedDate, status)
    setBusyUid(null)
    if (res.success) {
      const name = member.displayName || 'member'
      const dateText = formatDate(selectedDate, { day: 'numeric', month: 'short' })
      const label = status === 'half' ? 'HALF DAY (+0.5)' : status.toUpperCase()
      toastSuccess(`Marked ${name} as ${label} for ${dateText} (${res.stats.percentage.toFixed(1)}%)`)
    } else {
      toastError(res.error || 'Failed to update attendance')
    }
  }

  const handleConfirmClearFriend = async () => {
    if (!confirmClearMember) return
    const member = confirmClearMember
    setBusyUid(`${member.uid}-clear`)
    const res = await adminMarkFriendAttendance(member.uid, selectedDate, null)
    setBusyUid(null)
    if (res.success) {
      const name = member.displayName || 'member'
      const dateText = formatDate(selectedDate, { day: 'numeric', month: 'short' })
      toastSuccess(`Cleared ${name}'s attendance for ${dateText} (${res.stats.percentage.toFixed(1)}%)`)
      setConfirmClearMember(null)
    } else {
      toastError(res.error || 'Failed to clear attendance')
    }
  }

  return (
    <Card className="overflow-hidden border-warning-200 dark:border-warning-800/70">
      <div className="p-4 border-b border-dark-100 dark:border-dark-800 bg-warning-50/40 dark:bg-warning-900/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-warning-100 dark:bg-warning-900/30 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-warning-600 dark:text-warning-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">Admin Controls — Mark Friend Attendance</h3>
              <Badge variant="gold" className="text-[10px]">Admin Only</Badge>
            </div>
            <p className="text-xs text-dark-500 dark:text-dark-400">
              Live status for {formatDate(selectedDate, { weekday: 'short', day: 'numeric', month: 'short' })} — updates automatically as friends mark.
            </p>
          </div>
        </div>

        <div className="w-full sm:w-48">
          <Input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            aria-label="Select date for friend attendance"
          />
        </div>
      </div>

      {groupMembers.length === 0 ? (
        <div className="p-6 text-center text-dark-500 dark:text-dark-400 text-sm">
          <Users className="w-8 h-8 mx-auto mb-2 opacity-50" />
          No squad members found yet. Create or join a squad first.
        </div>
      ) : (
        <div className="divide-y divide-dark-100 dark:divide-dark-800">
          {groupMembers.map(member => {
            const memberStats = liveStatsByUid[member.uid] || member.stats || {}
            const pct = Number(memberStats.percentage ?? 100)
            const attended = memberStats.attended ?? 0
            const conducted = memberStats.conducted ?? 0

            const dayRec = statusByUid[member.uid]
            const currentStatus = dayRec?.status || null
            const currentSession = dayRec?.session || null

            const isPresent = currentStatus === 'present'
            const isHalf = currentStatus === 'half' || currentStatus === 'half_day'
            const isAbsent = currentStatus === 'absent'
            const isHoliday = currentStatus === 'holiday'

            return (
              <div key={member.uid} className="p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    src={member.photoURL}
                    name={member.displayName}
                    size="md"
                    status={pct >= 75 ? 'online' : 'away'}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm sm:text-base text-dark-900 dark:text-dark-100 truncate">
                        {member.displayName || 'Student'}
                      </p>
                      <StatusBadge percentage={pct} showIcon={false} compact />
                      {isPresent && (
                        <Badge variant="success" className="text-[10px]">✓ Present</Badge>
                      )}
                      {isHalf && (
                        <Badge variant="warning" className="text-[10px]">
                          ◐ Half Day{currentSession ? ` (${currentSession === 'afternoon' ? 'Afternoon' : 'Morning'})` : ''}
                        </Badge>
                      )}
                      {isAbsent && (
                        <Badge variant="danger" className="text-[10px]">✕ Absent</Badge>
                      )}
                      {isHoliday && (
                        <Badge variant="info" className="text-[10px]">☕ Holiday</Badge>
                      )}
                      {!currentStatus && (
                        <Badge variant="outline" className="text-[10px]">Not Marked</Badge>
                      )}
                      {currentStatus && (
                        <button
                          type="button"
                          disabled={!!busyUid}
                          onClick={() => setConfirmClearMember(member)}
                          className="ml-1 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-dark-100 hover:bg-dark-200 text-danger-600 dark:bg-dark-800 dark:hover:bg-dark-700 dark:text-danger-400 border border-dark-200 dark:border-dark-700 transition-colors disabled:opacity-50"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-dark-600 dark:text-dark-400">
                      <span className={cn('font-bold', pct >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
                        {pct.toFixed(1)}%
                      </span>
                      {' • '}
                      {attended}/{conducted} working days
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:flex gap-2 flex-shrink-0">
                  <Button
                    size="sm"
                    variant={isPresent ? 'primary' : 'outline'}
                    loading={busyUid === `${member.uid}-present`}
                    disabled={!!busyUid}
                    onClick={() => handleMark(member, 'present')}
                    className={cn(
                      isPresent
                        ? 'ring-2 ring-primary-400/50'
                        : 'border-primary-500/40 text-primary-700 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20'
                    )}
                    leftIcon={<CheckCircle className="w-4 h-4" />}
                  >
                    Present
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={busyUid === `${member.uid}-half`}
                    disabled={!!busyUid}
                    onClick={() => handleMark(member, 'half')}
                    className={cn(
                      isHalf
                        ? 'bg-amber-400 text-dark-950 font-semibold border-amber-500 hover:bg-amber-500 dark:bg-amber-400 dark:text-dark-950 dark:border-amber-400 dark:hover:bg-amber-300 ring-2 ring-amber-400/50'
                        : 'border-amber-500/60 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/25'
                    )}
                    leftIcon={<Clock className="w-4 h-4" />}
                  >
                    Half Day
                  </Button>
                  <Button
                    size="sm"
                    variant={isAbsent ? 'danger' : 'outline'}
                    loading={busyUid === `${member.uid}-absent`}
                    disabled={!!busyUid}
                    onClick={() => handleMark(member, 'absent')}
                    className={cn(
                      isAbsent
                        ? 'ring-2 ring-danger-400/50'
                        : 'border-danger-500/40 text-danger-600 dark:text-danger-400 hover:bg-danger-50 dark:hover:bg-danger-900/20'
                    )}
                    leftIcon={<XCircle className="w-4 h-4" />}
                  >
                    Absent
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Confirm Clear Friend Attendance Modal */}
      <Modal
        isOpen={!!confirmClearMember}
        onClose={() => !busyUid && setConfirmClearMember(null)}
        title="Clear Friend's Attendance?"
      >
        <div className="space-y-4">
          <p className="text-sm text-dark-600 dark:text-dark-300">
            Clear attendance for{' '}
            <strong className="text-dark-900 dark:text-dark-100">
              {confirmClearMember?.displayName || 'this member'}
            </strong>{' '}
            on{' '}
            <strong className="text-dark-900 dark:text-dark-100">
              {formatDate(selectedDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </strong>
            ?
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" disabled={!!busyUid} onClick={() => setConfirmClearMember(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={confirmClearMember ? busyUid === `${confirmClearMember.uid}-clear` : false}
              onClick={handleConfirmClearFriend}
            >
              Yes, Clear
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  )
}
