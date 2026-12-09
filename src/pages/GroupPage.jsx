import React, { useState, useEffect, lazy, Suspense } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { useAttendance } from '../contexts/AttendanceContext'
import { useToast } from '../contexts/ToastContext'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { Modal } from '../components/ui/Modal'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
const AdminFriendAttendancePanel = lazy(() =>
  import('../components/admin/AdminFriendAttendancePanel').then(m => ({ default: m.AdminFriendAttendancePanel }))
)
import { LoadingSpinner, Skeleton } from '../components/ui/LoadingScreen'
import { Users, Plus, Copy, Check, X, Hash, Share2, Trash2, LogOut, Crown, UserCheck, UserMinus } from 'lucide-react'
import { cn } from '../lib/utils'
import { generateInviteCode, validateInviteCode } from '../lib/attendance'

export function GroupPage() {
  const { user, userProfile, isAdmin, createGroup, joinGroup, leaveGroup, updateUserProfile, refreshProfile } = useAuth()
  const { groupMembers, loading, refreshData, removeGroupMember } = useAttendance()
  const { success: toastSuccess, error: toastError } = useToast()

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showJoinModal, setShowJoinModal] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)
  const [copied, setCopied] = useState(false)
  const [memberToRemove, setMemberToRemove] = useState(null)
  const [removingUid, setRemovingUid] = useState(null)

  const groupOwnerId = groupMembers[0]?.ownerId || ''
  const isOwner = Boolean(userProfile?.groupId && ((groupOwnerId && groupOwnerId === user?.uid) || isAdmin))

  const handleConfirmRemoveMember = async () => {
    if (!memberToRemove) return
    setRemovingUid(memberToRemove.uid)
    const result = await removeGroupMember(memberToRemove.uid)
    setRemovingUid(null)

    if (result.success) {
      toastSuccess(`Removed ${memberToRemove.displayName || 'member'} from squad`)
      setMemberToRemove(null)
    } else {
      toastError(result.error || 'Failed to remove member')
    }
  }

  const handleCreateGroup = async () => {
    if (!groupName.trim()) return

    setCreating(true)
    const result = await createGroup(groupName.trim())
    setCreating(false)

    if (result.success) {
      toastSuccess('Squad created! Share the invite code with friends.')
      setShowCreateModal(false)
      setGroupName('')
      refreshData()
      refreshProfile()
    } else {
      toastError(result.error)
    }
  }

  const handleJoinGroup = async () => {
    if (!validateInviteCode(inviteCode)) {
      toastError('Invalid invite code format (must be 6 digits)')
      return
    }

    setJoining(true)
    const result = await joinGroup(inviteCode)
    setJoining(false)

    if (result.success) {
      toastSuccess('Joined the squad!')
      setShowJoinModal(false)
      setInviteCode('')
      refreshData()
      refreshProfile()
    } else {
      toastError(result.error)
    }
  }

  const handleLeaveGroup = async () => {
    const result = await leaveGroup()
    if (result.success) {
      toastSuccess('Left the squad')
      refreshData()
      refreshProfile()
    } else {
      toastError(result.error)
    }
  }

  const copyInviteCode = async (code) => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    toastSuccess('Invite code copied!')
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <GroupSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Your Squad</h1>
          <p className="text-dark-600 dark:text-dark-400">Team up with friends and compete on attendance</p>
        </div>
        {!userProfile?.groupId && (
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setShowJoinModal(true)} leftIcon={<UserCheck className="w-4 h-4" />}>
              Join Squad
            </Button>
            <Button onClick={() => setShowCreateModal(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Create Squad
            </Button>
          </div>
        )}
      </div>

      {/* No Group State */}
      {!userProfile?.groupId && (
        <Card className="p-8 text-center">
          <div className="w-20 h-20 rounded-2xl bg-dark-100 dark:bg-dark-800 flex items-center justify-center mx-auto mb-6">
            <Users className="w-10 h-10 text-dark-400 dark:text-dark-500" />
          </div>
          <h2 className="text-xl font-semibold text-dark-900 dark:text-dark-100 mb-2">Not in a squad yet?</h2>
          <p className="text-dark-600 dark:text-dark-400 mb-6 max-w-md mx-auto">
            Create a new squad or join an existing one using a 6-digit invite code from a friend.
            Compete on the leaderboard, track streaks together, and unlock challenges!
          </p>
          <div className="flex gap-3 justify-center">
            <Button onClick={() => setShowCreateModal(true)} size="lg" leftIcon={<Plus className="w-5 h-5" />}>
              Create New Squad
            </Button>
            <Button variant="outline" onClick={() => setShowJoinModal(true)} size="lg" leftIcon={<UserCheck className="w-5 h-5" />}>
              Join with Code
            </Button>
          </div>
        </Card>
      )}

      {/* Group Info Card */}
      {userProfile?.groupId && (
        <Card className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-info-500 flex items-center justify-center">
                <Users className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-dark-900 dark:text-dark-100">
                  {groupMembers[0]?.groupName || 'Squad'}
                </h3>
                <p className="text-dark-500 dark:text-dark-400 text-sm">
                  {groupMembers.length} member{groupMembers.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-dark-50 dark:bg-dark-800">
                <Hash className="w-5 h-5 text-dark-400" />
                <code className="font-mono text-lg font-bold text-dark-900 dark:text-dark-100 tracking-wider">
                  {groupMembers[0]?.inviteCode || '------'}
                </code>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyInviteCode(groupMembers[0]?.inviteCode)}
                  aria-label={copied ? 'Copied!' : 'Copy invite code'}
                >
                  {copied ? <Check className="w-4 h-4 text-primary-600" /> : <Copy className="w-4 h-4" />}
                </Button>
              </div>

              <Button variant="outline" onClick={() => setShowCreateModal(true)} leftIcon={<Share2 className="w-4 h-4" />}>
                Invite Friends
              </Button>

              {isOwner ? (
                <Button variant="danger" onClick={handleLeaveGroup} leftIcon={<LogOut className="w-4 h-4" />}>
                  Leave Squad
                </Button>
              ) : (
                <Button variant="danger" onClick={handleLeaveGroup} leftIcon={<LogOut className="w-4 h-4" />}>
                  Leave Squad
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Members List */}
      {userProfile?.groupId && (
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-dark-100 dark:border-dark-800 flex items-center justify-between">
            <h3 className="font-semibold text-dark-900 dark:text-dark-100">Squad Members</h3>
            <Badge variant="outline">{groupMembers.length} members</Badge>
          </div>
          <div className="divide-y divide-dark-100 dark:divide-dark-800">
            {groupMembers.map((member, index) => (
              <MemberRow
                key={member.uid}
                member={member}
                index={index}
                isCurrentUser={member.uid === user?.uid}
                isOwner={isOwner && member.uid !== user?.uid}
                removing={removingUid === member.uid}
                onRemove={isOwner && member.uid !== user?.uid ? () => setMemberToRemove(member) : undefined}
              />
            ))}
          </div>
        </Card>
      )}

      {/* Admin Controls — Mark Attendance for Friend */}
      {isAdmin && userProfile?.groupId && (
        <Suspense fallback={null}>
          <AdminFriendAttendancePanel />
        </Suspense>
      )}

      {/* Create Group Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New Squad"
      >
        <form onSubmit={(e) => { e.preventDefault(); handleCreateGroup(); }} className="space-y-4">
          <Input
            label="Squad Name"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Code Warriors"
            autoFocus
            maxLength={30}
          />
          <p className="text-sm text-dark-500 dark:text-dark-400">
            A 6-digit invite code will be generated automatically for your friends to join.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setShowCreateModal(false)}>Cancel</Button>
            <Button type="submit" loading={creating}>Create Squad</Button>
          </div>
        </form>
      </Modal>

      {/* Join Group Modal */}
      <Modal
        isOpen={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        title="Join a Squad"
      >
        <form onSubmit={(e) => { e.preventDefault(); handleJoinGroup(); }} className="space-y-4">
          <Input
            label="Invite Code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            maxLength={6}
            autoFocus
            leftIcon={<Hash className="w-5 h-5 text-dark-400" />}
          />
          <p className="text-sm text-dark-500 dark:text-dark-400">
            Enter the 6-digit invite code shared by your friend.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setShowJoinModal(false)}>Cancel</Button>
            <Button type="submit" loading={joining}>Join Squad</Button>
          </div>
        </form>
      </Modal>
      {/* Remove Member Confirmation Modal */}
      <Modal
        isOpen={!!memberToRemove}
        onClose={() => !removingUid && setMemberToRemove(null)}
        title="Remove Squad Member"
      >
        <div className="space-y-4">
          <p className="text-sm text-dark-600 dark:text-dark-300">
            Remove <strong className="text-dark-900 dark:text-dark-100">{memberToRemove?.displayName || 'this member'}</strong> from your squad?
            Their attendance data will stay safe, and they can rejoin later using your invite code.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" disabled={!!removingUid} onClick={() => setMemberToRemove(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={!!removingUid}
              onClick={handleConfirmRemoveMember}
              leftIcon={<UserMinus className="w-4 h-4" />}
            >
              Remove Member
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function MemberRow({ member, index, isCurrentUser, isOwner, removing, onRemove }) {
  const stats = member.stats || { percentage: 0, streak: 0, attended: 0, conducted: 0 }
  const status = stats.percentage >= 90 ? 'legend' : stats.percentage >= 80 ? 'chill' : stats.percentage >= 75 ? 'borderline' : 'danger'

  return (
    <div className={cn('p-4 flex items-center gap-4 transition-colors', isCurrentUser && 'bg-primary-50 dark:bg-primary-900/10')}>
      <div className="w-10 text-center font-bold text-dark-500 dark:text-dark-400">
        {index + 1}
      </div>

      <Avatar
        src={member.photoURL}
        name={member.displayName}
        size="md"
        status={stats.percentage >= 75 ? 'online' : 'away'}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-dark-900 dark:text-dark-100 truncate">
            {member.displayName}
            {isCurrentUser && <span className="text-xs bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 px-2 py-0.5 rounded-full">You</span>}
          </p>
        </div>
        <p className="text-sm text-dark-500 dark:text-dark-400">
          {member.rollNumber} • {member.branch} • Sem {member.semester}
        </p>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right hidden sm:block">
          <p className={cn('font-bold', stats.percentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
            {stats.percentage.toFixed(1)}%
          </p>
          <p className="text-xs text-dark-500 dark:text-dark-400">
            {stats.attended}/{stats.conducted}
          </p>
        </div>

        <Badge variant={status === 'legend' ? 'gold' : status === 'chill' ? 'success' : status === 'borderline' ? 'warning' : 'danger'} dot className="hidden sm:inline-flex">
          {status === 'legend' && '👑'}
          {status === 'chill' && '😎'}
          {status === 'borderline' && '⚔️'}
          {status === 'danger' && '🚨'}
        </Badge>

        {stats.streak > 0 && (
          <Badge variant="warning" dot className="hidden sm:inline-flex">
            🔥 {stats.streak}
          </Badge>
        )}

        {isOwner && (
          <button
            type="button"
            disabled={removing}
            onClick={onRemove}
            className="p-2 rounded-xl text-danger-400 hover:text-danger-600 hover:bg-danger-50 dark:hover:bg-danger-900/20 disabled:opacity-50"
            aria-label={`Remove ${member.displayName || 'member'}`}
            title="Remove from squad"
          >
            <UserMinus className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  )
}

function GroupSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton width="40%" height="28" />
        <div className="flex gap-3">
          <Skeleton width="100" height="40" variant="rectangular" />
          <Skeleton width="140" height="40" variant="rectangular" />
        </div>
      </div>
      <Card className="p-4">
        <Skeleton className="flex items-center gap-4" width="100%" />
      </Card>
      <Card className="divide-y divide-dark-100 dark:divide-dark-800">
        {[1, 2, 3].map(i => (
          <div key={i} className="p-4 flex items-center gap-4">
            <Skeleton width="32" height="32" variant="circular" />
            <div className="flex-1 space-y-1">
              <Skeleton width="40%" />
              <Skeleton width="60%" />
            </div>
            <Skeleton width="80" height="28" />
          </div>
        ))}
      </Card>
    </div>
  )
}