import React from 'react'
import { cn } from '../../lib/utils'
import { getInitials, getColorFromString } from '../../lib/utils'

export function Avatar({
  src,
  alt,
  name,
  size = 'md',
  className = '',
  status,
  statusPosition = 'bottom-right'
}) {
  const sizes = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-8 h-8 text-sm',
    md: 'w-10 h-10 text-base',
    lg: 'w-12 h-12 text-lg',
    xl: 'w-16 h-16 text-xl',
    '2xl': 'w-24 h-24 text-2xl'
  }

  const statusSizes = {
    xs: 'w-2 h-2',
    sm: 'w-2.5 h-2.5',
    md: 'w-3 h-3',
    lg: 'w-3.5 h-3.5',
    xl: 'w-4 h-4',
    '2xl': 'w-5 h-5'
  }

  const statusPositions = {
    'bottom-right': 'bottom-0 right-0',
    'bottom-left': 'bottom-0 left-0',
    'top-right': 'top-0 right-0',
    'top-left': 'top-0 left-0'
  }

  const backgroundColor = name ? getColorFromString(name) : 'bg-dark-300 dark:bg-dark-600'

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      {src ? (
        <img
          src={src}
          alt={alt || name || 'Avatar'}
          className={cn('rounded-full object-cover', sizes[size])}
        />
      ) : (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-medium text-white',
            sizes[size],
            !name && 'bg-dark-300 dark:bg-dark-600'
          )}
          style={name ? { backgroundColor } : undefined}
          aria-label={name ? `${name}'s avatar` : 'User avatar'}
        >
          {name ? getInitials(name) : '?'}
        </div>
      )}
      {status && (
        <span
          className={cn(
            'absolute rounded-full border-2 border-white dark:border-dark-950',
            statusSizes[size],
            statusPositions[statusPosition],
            status === 'online' && 'bg-primary-500',
            status === 'away' && 'bg-warning-500',
            status === 'busy' && 'bg-danger-500',
            status === 'offline' && 'bg-dark-400'
          )}
          aria-label={`Status: ${status}`}
        />
      )}
    </div>
  )
}

export function AvatarGroup({ children, max = 5, className = '', size = 'md', ...props }) {
  const avatars = React.Children.toArray(children).filter(React.isValidElement)
  const visibleAvatars = avatars.slice(0, max)
  const remainingCount = avatars.length - max

  return (
    <div className={cn('flex -space-x-2', className)} {...props}>
      {visibleAvatars.map((avatar, index) =>
        React.cloneElement(avatar, {
          key: avatar.props.name || avatar.props.src || index,
          size,
          className: cn(avatar.props.className, 'ring-2 ring-white dark:ring-dark-950')
        })
      )}
      {remainingCount > 0 && (
        <div
          className={cn(
            'rounded-full flex items-center justify-center font-medium text-dark-600 dark:text-dark-400 bg-dark-100 dark:bg-dark-800 ring-2 ring-white dark:ring-dark-950',
            sizes[size]
          )}
          aria-label={`${remainingCount} more users`}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  )
}