import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAttendance } from '../contexts/AttendanceContext'
import { useAuth } from '../contexts/AuthContext'
import { Card } from '../components/ui/Card'
import { Badge, StatusBadge, StreakBadge } from '../components/ui/Badge'
import { ProgressBar } from '../components/ui/ProgressRing'
import { Avatar } from '../components/ui/Avatar'
import { Skeleton } from '../components/ui/LoadingScreen'
import { Button } from '../components/ui/Button'
import { Trophy, Crown, Flame, TrendingUp, Users, Shield, Plus } from 'lucide-react'
import { cn } from '../lib/utils'

export function LeaderboardPage() {
  const navigate = useNavigate()
  const { user, userProfile } = useAuth()
  const { groupMembers, loading, getLeaderboard, refreshData } = useAttendance()

  const [view, setView] = useState('overall') // 'overall', 'streaks', 'challenges'
  const leaderboard = getLeaderboard()
  const squadSafeCount = leaderboard.filter(m => (m.stats?.percentage ?? 0) >= 75).length
  const zeroCondonationProgress = leaderboard.length > 0 ? (squadSafeCount / leaderboard.length) * 100 : 0

  if (loading) {
    return (
      <div className="space-y-6">
        <LeaderboardSkeleton />
      </div>
    )
  }

  if (!userProfile?.groupId) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 rounded-2xl bg-info-100 dark:bg-info-900/30 flex items-center justify-center mx-auto mb-6">
          <Users className="w-10 h-10 text-info-600 dark:text-info-400" />
        </div>
        <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100 mb-2">Join a Squad to Compete</h2>
        <p className="text-dark-600 dark:text-dark-400 mb-6 max-w-md mx-auto">
          Create or join a friend group to see the leaderboard and compete with your squad on attendance!
        </p>
        <Button onClick={() => navigate('/group')} size="lg" leftIcon={<Plus className="w-5 h-5" />}>
          Create or Join Squad
        </Button>
      </div>
    )
  }

  if (leaderboard.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="w-20 h-20 rounded-2xl bg-dark-100 dark:bg-dark-800 flex items-center justify-center mx-auto mb-6">
          <Trophy className="w-10 h-10 text-dark-400 dark:text-dark-500" />
        </div>
        <h2 className="text-2xl font-bold text-dark-900 dark:text-dark-100 mb-2">No Squad Members Yet</h2>
        <p className="text-dark-600 dark:text-dark-400 mb-6">
          Invite your friends to join the squad using your invite code!
        </p>
        <Button onClick={() => navigate('/group')} size="lg" leftIcon={<Plus className="w-5 h-5" />}>
          Manage Squad
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-900 dark:text-dark-100">Squad Leaderboard</h1>
          <p className="text-dark-600 dark:text-dark-400">Compete with your friends - may the best attendance win!</p>
        </div>
        <Button variant="outline" onClick={() => refreshData()} leftIcon={<TrendingUp className="w-4 h-4" />}>
          Refresh
        </Button>
      </div>

      {/* View Tabs */}
      <div className="flex gap-1.5 sm:gap-2 bg-dark-100 dark:bg-dark-800 p-1 rounded-xl w-full sm:w-fit">
        {[
          { id: 'overall', label: 'Overall', icon: Trophy },
          { id: 'streaks', label: 'Streaks', icon: Flame },
          { id: 'challenges', label: 'Challenges', icon: Shield }
        ].map(tab => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              onClick={() => setView(tab.id)}
              className={cn(
                'flex-1 sm:flex-none flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all',
                view === tab.id
                  ? 'bg-white dark:bg-dark-900 text-primary-600 dark:text-primary-400 shadow-sm'
                  : 'text-dark-600 dark:text-dark-400 hover:text-dark-900 dark:hover:text-dark-100'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Zero Condonation Squad Goal */}
      <Card className="p-4 border-primary-200 dark:border-primary-800 bg-primary-50/50 dark:bg-primary-900/10">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-2">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-primary-600 dark:text-primary-400" />
            <div>
              <h3 className="font-semibold text-dark-900 dark:text-dark-100">
                Zero Condonation Squad Challenge
              </h3>
              <p className="text-xs text-dark-600 dark:text-dark-400">
                Keep everyone ≥ 70/93 days (75%+ attendance)
              </p>
            </div>
          </div>
          <Badge variant={squadSafeCount === leaderboard.length ? 'success' : 'warning'}>
            {squadSafeCount}/{leaderboard.length} Members Safe
          </Badge>
        </div>
        <ProgressBar percentage={zeroCondonationProgress} height={8} />
      </Card>

      {/* Podium - Top 3 */}
      {view === 'overall' && leaderboard.length > 0 && (
        <Podium topThree={leaderboard.slice(0, 3)} currentUserId={user?.uid} />
      )}

      {/* Full Leaderboard */}
      <Card className="overflow-hidden">
        <div className="p-4 border-b border-dark-100 dark:border-dark-800">
          <h3 className="font-semibold text-dark-900 dark:text-dark-100">
            {view === 'overall' ? 'Full Rankings' : view === 'streaks' ? 'Streak Rankings' : 'Challenge Progress'}
          </h3>
        </div>
        <div className="divide-y divide-dark-100 dark:divide-dark-800">
          {leaderboard.map((member, index) => {
            const rank = index + 1
            const isTop3 = rank <= 3
            const isCurrentUser = member.isCurrentUser

            if (view === 'overall') {
              return (
                <LeaderboardRow
                  key={member.uid}
                  member={member}
                  rank={rank}
                  isTop3={isTop3}
                  isCurrentUser={isCurrentUser}
                />
              )
            } else if (view === 'streaks') {
              return (
                <StreakRow
                  key={member.uid}
                  member={member}
                  rank={rank}
                  isCurrentUser={isCurrentUser}
                />
              )
            } else {
              return (
                <ChallengeRow
                  key={member.uid}
                  member={member}
                  isCurrentUser={isCurrentUser}
                />
              )
            }
          })}
        </div>
      </Card>

      {/* Stats Summary */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatSummary
          title="Squad Average"
          value={`${(leaderboard.reduce((sum, m) => sum + m.stats.percentage, 0) / leaderboard.length).toFixed(1)}%`}
          icon={<TrendingUp className="w-6 h-6 text-info-600" />}
          color="info"
        />
        <StatSummary
          title="Top Performer"
          value={leaderboard[0]?.stats.percentage.toFixed(1) + '%' || '—'}
          subtitle={leaderboard[0]?.userProfile?.displayName || '—'}
          icon={<Crown className="w-6 h-6 text-warning-600" />}
          color="warning"
        />
        <StatSummary
          title="Longest Streak"
          value={`${Math.max(...leaderboard.map(m => m.stats.streak))} days`}
          subtitle={leaderboard.find(m => m.stats.streak === Math.max(...leaderboard.map(m => m.stats.streak)))?.userProfile?.displayName || '—'}
          icon={<Flame className="w-6 h-6 text-danger-600 dark:text-danger-400" />}
          color="danger"
        />
        <StatSummary
          title="Safe Members"
          value={`${leaderboard.filter(m => m.stats.percentage >= 75).length}/${leaderboard.length}`}
          icon={<Shield className="w-6 h-6 text-primary-600" />}
          color="success"
        />
      </div>
    </div>
  )
}

function Podium({ topThree, currentUserId }) {
  const positions = [
    { rank: 2, offset: 'mt-4 sm:mt-6', width: 'flex-1 min-w-0 max-w-[130px] sm:flex-none sm:w-40', height: 'h-44 sm:h-48', bg: 'bg-gray-200 dark:bg-gray-700', textColor: 'text-gray-800 dark:text-gray-100', icon: '🥈' },
    { rank: 1, offset: '', width: 'flex-1 min-w-0 max-w-[144px] sm:flex-none sm:w-48', height: 'h-52 sm:h-60', bg: 'bg-gradient-to-b from-yellow-300 to-yellow-400 dark:from-yellow-500 dark:to-yellow-600', textColor: 'text-white', icon: '🥇' },
    { rank: 3, offset: 'mt-4 sm:mt-6', width: 'flex-1 min-w-0 max-w-[130px] sm:flex-none sm:w-40', height: 'h-44 sm:h-48', bg: 'bg-amber-300 dark:bg-amber-700', textColor: 'text-amber-950 dark:text-amber-50', icon: '🥉' }
  ]

  return (
    <div className="relative pt-14 pb-6 overflow-hidden rounded-2xl">
      <div className="flex items-end justify-center gap-2 sm:gap-6 px-2 sm:px-4">
        {positions.map((pos) => {
          const member = topThree.find(m => m.rank === pos.rank)
          if (!member) return null

          return (
            <div key={pos.rank} className={cn('relative flex flex-col items-center', pos.width, pos.offset)}>
              {/* Rank Medal */}
              <div className="absolute -top-12 left-1/2 -translate-x-1/2 text-2xl sm:text-3xl z-10 leading-none">
                {pos.icon}
              </div>

              {/* Avatar Platform */}
              <div className={cn(
                'relative w-full flex flex-col items-center',
                pos.height, pos.bg, pos.textColor,
                'rounded-t-2xl rounded-b-lg shadow-lg'
              )}>
                <div className="absolute -top-5 sm:-top-7 left-1/2 -translate-x-1/2 z-10">
                  <Avatar
                    src={member.userProfile?.photoURL}
                    name={member.userProfile?.displayName}
                    size="lg"
                    status={member.stats.percentage >= 75 ? 'online' : 'away'}
                  />
                </div>

                <div className="flex-1 w-full flex flex-col items-center justify-end p-2 sm:p-4 pb-3 sm:pb-5 min-w-0">
                  <p className="font-bold text-xs sm:text-base truncate w-full text-center">
                    {member.userProfile?.displayName}
                  </p>
                  <p className="text-[10px] sm:text-xs opacity-85 mt-0.5 text-center leading-tight">
                    {member.stats.attended}/{member.stats.conducted}d • {Math.max(0, member.stats.leavesLeft ?? 23)} left
                  </p>
                  <div className="mt-1.5 sm:mt-2 flex flex-col items-center gap-1 max-w-full">
                    <span className="text-base sm:text-2xl font-bold leading-none">
                      {member.stats.percentage.toFixed(1)}%
                    </span>
                    <StatusBadge
                      percentage={member.stats.percentage}
                      showIcon={false}
                      compact
                      className="text-[10px] px-1.5 py-0.5 sm:text-xs sm:px-2.5"
                    />
                  </div>
                </div>
              </div>

              {/* Current User Indicator */}
              {member.uid === currentUserId && (
                <div className="mt-1.5">
                  <span className="bg-primary-700 text-white text-[10px] sm:text-xs px-2 py-0.5 rounded-full font-medium">
                    You
                  </span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Confetti/Decoration */}
      <div className="absolute top-0 left-0 right-0 h-20 bg-gradient-to-b from-primary-500/10 to-transparent rounded-t-2xl pointer-events-none" />
    </div>
  )
}

function LeaderboardRow({ member, rank, isTop3, isCurrentUser }) {
  const leavesLeft = Math.max(0, member.stats.leavesLeft ?? (23 - Math.max(0, (member.stats.conducted || 0) - (member.stats.attended || 0))))

  return (
    <div className={cn(
      'p-3 sm:p-4 flex items-center gap-2.5 sm:gap-4 transition-colors',
      isCurrentUser && 'bg-primary-50 dark:bg-primary-900/10'
    )}>
      <div className={cn('w-8 sm:w-12 text-center font-bold text-base sm:text-xl flex-shrink-0', isTop3 ? 'text-warning-600 dark:text-warning-400' : 'text-dark-500 dark:text-dark-400')}>
        {isTop3 ? (
          rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉'
        ) : (
          `#${rank}`
        )}
      </div>

      <Avatar
        src={member.userProfile?.photoURL}
        name={member.userProfile?.displayName}
        size="md"
        className="flex-shrink-0"
        status={member.stats.percentage >= 75 ? 'online' : 'away'}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-sm sm:text-base text-dark-900 dark:text-dark-100 truncate">
            {member.userProfile?.displayName}
          </p>
          {isCurrentUser && (
            <span className="text-[10px] sm:text-xs bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 px-1.5 py-0.5 rounded-full flex-shrink-0">
              You
            </span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-dark-500 dark:text-dark-400 truncate">
          {member.userProfile?.branch || 'Student'} • Sem {member.userProfile?.semester || '-'}
        </p>
      </div>

      <div className="flex flex-col items-end gap-1 flex-shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <StatusBadge percentage={member.stats.percentage} showIcon={false} compact className="hidden xs:inline-flex sm:inline-flex" />
          <p className={cn('text-base sm:text-xl font-bold', member.stats.percentage >= 75 ? 'text-primary-700 dark:text-primary-400' : 'text-danger-600 dark:text-danger-400')}>
            {member.stats.percentage.toFixed(1)}%
          </p>
        </div>
        <div className="text-[11px] sm:text-xs text-dark-500 dark:text-dark-400 whitespace-nowrap">
          {member.stats.attended}/{member.stats.conducted} days • {leavesLeft} left
        </div>
      </div>
    </div>
  )
}

function StreakRow({ member, rank, isCurrentUser }) {
  return (
    <div className={cn(
      'p-4 flex items-center gap-4 transition-colors',
      isCurrentUser && 'bg-warning-50 dark:bg-warning-900/10'
    )}>
      <div className={cn('w-12 text-center font-bold text-xl', rank <= 3 ? 'text-warning-600 dark:text-warning-400' : 'text-dark-500 dark:text-dark-400')}>
        {rank === 1 ? '🔥' : rank === 2 ? '⚡' : rank === 3 ? '⚡' : `#${rank}`}
      </div>

      <Avatar
        src={member.userProfile?.photoURL}
        name={member.userProfile?.displayName}
        size="md"
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-semibold text-dark-900 dark:text-dark-100 truncate">
            {member.userProfile?.displayName}
            {isCurrentUser && <span className="text-xs bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 px-2 py-0.5 rounded-full">You</span>}
          </p>
        </div>
        <p className="text-sm text-dark-500 dark:text-dark-400">
          {member.userProfile?.branch} • Sem {member.userProfile?.semester}
        </p>
      </div>

      <div className="flex flex-col items-end gap-1">
        <StreakBadge streak={member.stats.streak} />
        <div className="text-xs text-dark-500 dark:text-dark-400">
          Longest: {member.stats.longestStreak || member.stats.streak} days
        </div>
      </div>
    </div>
  )
}

function ChallengeRow({ member, isCurrentUser }) {
  // Simplified challenge progress
  const challengesCompleted = member.stats.percentage >= 90 ? 4 : member.stats.percentage >= 80 ? 3 : member.stats.percentage >= 75 ? 2 : member.stats.streak >= 7 ? 1 : 0

  return (
    <div className={cn(
      'p-4 flex items-center gap-4 transition-colors',
      isCurrentUser && 'bg-primary-50 dark:bg-primary-900/10'
    )}>
      <Avatar
        src={member.userProfile?.photoURL}
        name={member.userProfile?.displayName}
        size="md"
      />

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-dark-900 dark:text-dark-100 truncate">
          {member.userProfile?.displayName}
          {isCurrentUser && <span className="text-xs bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 px-2 py-0.5 rounded-full ml-2">You</span>}
        </p>
        <div className="flex gap-2 mt-1">
          {[
            { id: 'legend', completed: member.stats.percentage >= 90, icon: '💎' },
            { id: 'chill', completed: member.stats.percentage >= 80, icon: '😎' },
            { id: 'safe', completed: member.stats.percentage >= 75, icon: '🛡️' },
            { id: 'streak', completed: member.stats.streak >= 7, icon: '🔥' }
          ].map(c => (
            <span key={c.id} className={cn(
              'w-8 h-8 rounded-full flex items-center justify-center text-lg',
              c.completed ? 'bg-primary-100 dark:bg-primary-900/30' : 'bg-dark-100 dark:bg-dark-800 opacity-50'
            )}>
              {c.icon}
            </span>
          ))}
        </div>
      </div>

      <div className="text-right">
        <p className="text-2xl font-bold text-primary-600 dark:text-primary-400">{challengesCompleted}/4</p>
        <p className="text-xs text-dark-500 dark:text-dark-400">Challenges Done</p>
      </div>
    </div>
  )
}

function StatSummary({ title, value, subtitle, icon, color }) {
  const colors = {
    success: 'bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400',
    warning: 'bg-warning-100 dark:bg-warning-900/30 text-warning-600 dark:text-warning-400',
    danger: 'bg-danger-100 dark:bg-danger-900/30 text-danger-600 dark:text-danger-400',
    info: 'bg-info-100 dark:bg-info-900/30 text-info-600 dark:text-info-400'
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-dark-500 dark:text-dark-400">{title}</p>
          <p className="text-2xl font-bold text-dark-900 dark:text-dark-100">{value}</p>
          {subtitle && <p className="text-xs text-dark-500 dark:text-dark-400">{subtitle}</p>}
        </div>
        <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', colors[color])}>
          {icon}
        </div>
      </div>
    </Card>
  )
}

function LeaderboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton width="40%" height="28" />
        <Skeleton width="80" height="40" variant="rectangular" />
      </div>
      <Card className="p-8">
        <div className="flex items-end justify-center gap-4">
          {[1, 2, 3].map(i => (
            <div key={i} className="flex flex-col items-center">
              <Skeleton variant="circular" width="60" height="60" className="mb-2" />
              <Skeleton width="80" height="20" />
              <Skeleton width="60" height="16" className="mt-1" />
            </div>
          ))}
        </div>
      </Card>
      <Card className="divide-y divide-dark-100 dark:divide-dark-800">
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="p-4 flex items-center gap-4">
            <Skeleton width="32" height="32" variant="circular" />
            <div className="flex-1 space-y-1">
              <Skeleton width="40%" />
              <Skeleton width="60%" />
            </div>
            <Skeleton width="60" height="28" />
          </div>
        ))}
      </Card>
    </div>
  )
}