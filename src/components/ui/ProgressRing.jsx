import React from 'react'
import { cn } from '../../lib/utils'
import { getAttendanceStatus } from '../../lib/attendance'

export function ProgressRing({
  percentage = 0,
  size = 120,
  strokeWidth = 8,
  showPercentage = true,
  showStatus = false,
  className = '',
  animate = true
}) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (percentage / 100) * circumference
  const status = getAttendanceStatus(percentage)

  const ringColor = percentage >= 90
    ? 'stroke-warning-400'
    : percentage >= 80
    ? 'stroke-primary-500'
    : percentage >= 75
    ? 'stroke-warning-500'
    : 'stroke-danger-500'

  const bgColor = percentage >= 90
    ? 'stroke-warning-200 dark:stroke-warning-800'
    : percentage >= 80
    ? 'stroke-primary-100 dark:stroke-primary-900'
    : percentage >= 75
    ? 'stroke-warning-100 dark:stroke-warning-900'
    : 'stroke-danger-100 dark:stroke-danger-900'

  return (
    <div className={cn('relative inline-flex flex-col items-center', className)}>
      <svg width={size} height={size} className="progress-ring">
        {/* Background circle */}
        <circle
          className={cn('fill-none', bgColor)}
          strokeWidth={strokeWidth}
          cx={size / 2}
          cy={size / 2}
          r={radius}
        />
        {/* Progress circle */}
        <circle
          className={cn(
            'fill-none',
            ringColor,
            'progress-ring-circle',
            animate ? 'transition-all duration-1000 ease-out' : 'transition-none'
          )}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={animate ? offset : circumference}
          strokeLinecap="round"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          style={{
            transform: 'rotate(-90deg)',
            transformOrigin: 'center'
          }}
        />
      </svg>

      {showPercentage && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-2xl font-bold text-dark-900 dark:text-dark-100">
            {percentage.toFixed(1)}%
          </span>
          {showStatus && (
            <span className={cn(
              'text-xs font-medium mt-1 px-2 py-0.5 rounded-full',
              status.bgColor,
              status.textColor
            )}>
              {status.shortLabel}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export function MiniProgressRing({
  percentage = 0,
  size = 56,
  strokeWidth = 4,
  className = ''
}) {
  return (
    <ProgressRing
      percentage={percentage}
      size={size}
      strokeWidth={strokeWidth}
      showPercentage={false}
      className={className}
    />
  )
}

export function ProgressBar({
  percentage = 0,
  height = 8,
  showLabel = false,
  label,
  className = '',
  animate = true
}) {
  const status = getAttendanceStatus(percentage)

  const barColor = percentage >= 90
    ? 'bg-gradient-to-r from-warning-400 to-warning-600'
    : percentage >= 80
    ? 'bg-primary-500'
    : percentage >= 75
    ? 'bg-warning-500'
    : 'bg-danger-500'

  const bgColor = 'bg-dark-100 dark:bg-dark-800'

  return (
    <div className={cn('w-full', className)}>
      {label && (
        <div className="flex justify-between text-sm mb-1">
          <span className="font-medium text-dark-700 dark:text-dark-300">{label}</span>
          {showLabel && (
            <span className={cn('font-bold', status.textColor)}>
              {percentage.toFixed(1)}%
            </span>
          )}
        </div>
      )}
      <div className={cn('relative h-full rounded-full overflow-hidden', bgColor)}>
        <div
          className={cn(
            'h-full rounded-full transition-all duration-1000 ease-out',
            animate ? barColor : 'bg-transparent',
            animate ? 'w-full' : 'w-0'
          )}
          style={{ width: `${Math.min(100, Math.max(0, percentage))}%` }}
        />
      </div>
    </div>
  )
}