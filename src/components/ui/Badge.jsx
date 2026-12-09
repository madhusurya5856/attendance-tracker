import React from 'react'
import { cn } from '../../lib/utils'

export function Badge({ children, variant = 'default', className = '', dot = false, icon, ...props }) {
  const variants = {
    default: 'bg-dark-100 text-dark-700 dark:bg-dark-800 dark:text-dark-300',
    success: 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-400',
    warning: 'bg-warning-100 text-warning-800 dark:bg-warning-900/30 dark:text-warning-400',
    danger: 'bg-danger-100 text-danger-800 dark:bg-danger-900/30 dark:text-danger-400',
    info: 'bg-info-100 text-info-800 dark:bg-info-900/30 dark:text-info-400',
    gold: 'bg-gradient-to-r from-warning-300 via-warning-400 to-warning-500 text-dark-950 font-semibold',
    outline: 'border border-dark-200 dark:border-dark-700 bg-transparent text-dark-700 dark:text-dark-300'
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap',
        variants[variant],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full',
            variant === 'success' && 'bg-primary-500',
            variant === 'warning' && 'bg-warning-500',
            variant === 'danger' && 'bg-danger-500',
            variant === 'info' && 'bg-info-500',
            variant === 'default' && 'bg-dark-400',
            variant === 'gold' && 'bg-dark-950/60'
          )}
        />
      )}
      {icon && <span className="flex-shrink-0">{icon}</span>}
      {children}
    </span>
  )
}

export function StatusBadge({ percentage, showIcon = true, compact = false, className = '' }) {
  const status = percentage >= 90
    ? { variant: 'gold', label: 'Safe Legend', shortLabel: 'Safe Legend', icon: '👑' }
    : percentage >= 80
    ? { variant: 'success', label: 'Chill Zone', shortLabel: 'Chill Zone', icon: '😎' }
    : percentage >= 75
    ? { variant: 'warning', label: 'Borderline (1 Absent = -3% Danger!)', shortLabel: 'Borderline', icon: '⚠️' }
    : { variant: 'danger', label: 'Condonation Zone', shortLabel: 'Condonation Zone', icon: '🚨' }

  return (
    <Badge variant={status.variant} className={className} dot={true}>
      {showIcon && <span>{status.icon}</span>}
      {compact ? status.shortLabel : status.label}
    </Badge>
  )
}

export function RankBadge({ rank, className = '' }) {
  const ranks = {
    1: { variant: 'gold', label: '1st', icon: '🥇' },
    2: { variant: 'gold', label: '2nd', icon: '🥈' },
    3: { variant: 'gold', label: '3rd', icon: '🥉' }
  }

  const rankData = ranks[rank] || { variant: 'outline', label: `${rank}th`, icon: '#' }

  return (
    <Badge variant={rankData.variant} className={cn('min-w-[3rem] justify-center', className)}>
      {rankData.icon} {rankData.label}
    </Badge>
  )
}

export function StreakBadge({ streak, className = '' }) {
  if (streak === 0) return null

  let variant = 'info'
  let label = `${streak} Day Streak`
  let icon = '🔥'

  if (streak >= 30) {
    variant = 'gold'
    label = `${streak} Day Streak!`
    icon = '👑'
  } else if (streak >= 7) {
    variant = 'warning'
    icon = '🔥'
  } else if (streak >= 3) {
    variant = 'success'
    icon = '⚡'
  }

  return (
    <Badge variant={variant} className={className} dot>
      <span>{icon}</span>
      {label}
    </Badge>
  )
}