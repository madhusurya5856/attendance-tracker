import React from 'react'
import { cn } from '../../lib/utils'

export function LoadingScreen({ message = 'Loading...', className = '' }) {
  return (
    <div className={cn('min-h-screen flex items-center justify-center bg-dark-50 dark:bg-dark-950', className)}>
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-primary-500 to-info-500 mb-6">
          <svg className="w-8 h-8 text-white animate-spin" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
        <p className="text-dark-600 dark:text-dark-400 text-lg">{message}</p>
      </div>
    </div>
  )
}

export function LoadingSpinner({ size = 'md', className = '' }) {
  const sizes = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
    xl: 'w-12 h-12'
  }

  return (
    <svg className={cn('animate-spin text-primary-600', sizes[size], className)} viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}

export function Skeleton({ className = '', variant = 'text', width, height }) {
  const base = 'animate-pulse bg-dark-200 dark:bg-dark-700 rounded'

  const variants = {
    text: 'h-4',
    circular: 'rounded-full',
    rectangular: 'rounded-xl'
  }

  return (
    <div
      className={cn(base, variants[variant], className)}
      style={{ width, height }}
      aria-hidden="true"
    />
  )
}

export function CardSkeleton({ className = '' }) {
  return (
    <div className={cn('card p-6 space-y-4', className)}>
      <div className="flex items-center gap-4">
        <Skeleton variant="circular" width="48" height="48" />
        <div className="flex-1 space-y-2">
          <Skeleton width="40%" />
          <Skeleton width="60%" />
        </div>
      </div>
      <Skeleton width="100%" />
      <Skeleton width="80%" />
      <Skeleton width="60%" />
    </div>
  )
}

export function ProgressRingSkeleton({ size = 120, className = '' }) {
  return (
    <div className={cn('relative inline-flex', className)}>
      <svg width={size} height={size}>
        <circle
          className="stroke-dark-200 dark:stroke-dark-700 fill-none animate-pulse"
          strokeWidth={8}
          cx={size / 2}
          cy={size / 2}
          r={(size - 8) / 2}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <Skeleton width="40" height="28" variant="rectangular" />
      </div>
    </div>
  )
}