import React, { useState } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useAttendance } from '../../contexts/AttendanceContext'
import { useToast } from '../../contexts/ToastContext'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Avatar } from '../ui/Avatar'
import { Badge, StatusBadge } from '../ui/Badge'
import { toLocalDateString, formatDate } from '../../lib/utils'
import { cn } from '../../lib/utils'
import { ShieldCheck, CheckCircle, XCircle, Users } from 'lucide-react'

export function AdminFriendAttendancePanel() {
  const { isAdmin } = useAuth()
  const { groupMembers, adminMarkFriendAttendance } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [selectedDate, setSelectedDate] = useState(toLocalDateString(new Date()))
  const [busyUid, setBusyUid] = useState(null)

  if (!isAdmin) return null

  const handleMark = async (member, status) => {
    setBusyUid(`${member.uid}-${status}`)
    const res = await adminMarkFriendAttendance(member.uid, selectedDate, status)
    setBusyUid(null)
    if (res.success) {
      toastSuccess(
        `Marked ${member.displayName || 'member'} as ${status.toUpperCase()} for ${formatDate(selectedDate, { day: 'numeric', month: 'short' })} (${res.stats.percentage.toFixed(1)}%)`
      )
    } else {
      toastError(res.error || 'Failed to update attendance')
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
              Update any squad member&apos;s attendance record if they forgot to log.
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
            const pct = Number(member.stats?.percentage ?? 100)
            const attended = member.stats?.attended ?? 0
            const conducted = member.stats?.conducted ?? 0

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
                    </div>
                    <p className="text-xs text-dark-500 dark:text-dark-400">
                      <span className={cn('font-bold', pct >= 75 ? 'text-primary-600' : 'text-danger-600')}>
                        {pct.toFixed(1)}%
                      </span>
                      {' • '}
                      {attended}/{conducted} working days
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex gap-2 flex-shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busyUid === `${member.uid}-present`}
                    disabled={!!busyUid}
                    onClick={() => handleMark(member, 'present')}
                    leftIcon={<CheckCircle className="w-4 h-4" />}
                  >
                    Mark Present
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busyUid === `${member.uid}-absent`}
                    disabled={!!busyUid}
                    onClick={() => handleMark(member, 'absent')}
                    leftIcon={<XCircle className="w-4 h-4" />}
                  >
                    Mark Absent
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
