import React, { useState, useEffect } from 'react'
import { cn } from '../../lib/utils'
import { getInitials, getColorFromString } from '../../lib/utils'

function getOptimizedAvatarSrc(src, size) {
  if (!src || typeof src !== 'string') return src
  if (!src.includes('googleusercontent.com')) return src
  const targetPx = size === 'xs' ? 48 : size === 'sm' ? 64 : size === 'md' ? 80 : size === 'lg' ? 96 : size === 'xl' ? 128 : 192
  return src.replace(/=s\d+(-c)?$/i, `=s${targetPx}-c`)
}

export function Avatar({
  src,
  alt,
  name,
  size = 'md',
  className = '',
  status,
  statusPosition = 'bottom-right'
}) {
  const pixelSizes = {
    xs: 24,
    sm: 32,
    md: 40,
    lg: 48,
    xl: 64,
    '2xl': 96
  }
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

  const [imgError, setImgError] = useState(false)
  useEffect(() => {
    setImgError(false)
  }, [src])

  const backgroundColor = name ? getColorFromString(name) : 'bg-dark-300 dark:bg-dark-600'

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <div
        className={cn(
          'rounded-full flex items-center justify-center font-medium text-white overflow-hidden relative',
          sizes[size],
          !name && 'bg-dark-300 dark:bg-dark-600'
        )}
        style={name ? { backgroundColor } : undefined}
        role="img"
        aria-label={alt || (name ? `${name}'s avatar` : 'User avatar')}
      >
        <span aria-hidden={Boolean(src && !imgError)}>
          {name ? getInitials(name) : '?'}
        </span>
        {src && !imgError && (
          <img
            src={getOptimizedAvatarSrc(src, size)}
            alt={alt || name || 'Avatar'}
            width={pixelSizes[size] || 40}
            height={pixelSizes[size] || 40}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover rounded-full"
          />
        )}
      </div>
      {status && (
        <span
          role="status"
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
            'rounded-full flex items-center justify-center font-medium text-dark-700 dark:text-dark-300 bg-dark-100 dark:bg-dark-800 ring-2 ring-white dark:ring-dark-950',
            sizes[size]
          )}
          role="img"
          aria-label={`${remainingCount} more users`}
        >
          +{remainingCount}
        </div>
      )}
    </div>
  )
}