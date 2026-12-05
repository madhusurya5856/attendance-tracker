import React from 'react'
import { cn } from '../../lib/utils'

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  loading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  type = 'button',
  onClick,
  ...props
}) {
  const baseStyles = 'inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]'

  const variants = {
    primary: 'bg-primary-600 text-white hover:bg-primary-700 focus:ring-primary-500 dark:focus:ring-primary-400 dark:focus:ring-offset-dark-950 shadow-sm hover:shadow-md',
    secondary: 'bg-dark-100 text-dark-900 hover:bg-dark-200 focus:ring-dark-400 dark:bg-dark-800 dark:text-dark-100 dark:hover:bg-dark-700 dark:focus:ring-dark-500 dark:focus:ring-offset-dark-950',
    danger: 'bg-danger-600 text-white hover:bg-danger-700 focus:ring-danger-500 dark:focus:ring-danger-400 dark:focus:ring-offset-dark-950',
    ghost: 'bg-transparent hover:bg-dark-100 dark:hover:bg-dark-800 text-dark-700 dark:text-dark-300',
    outline: 'border-2 border-dark-200 dark:border-dark-700 bg-transparent hover:bg-dark-100 dark:hover:bg-dark-800 text-dark-700 dark:text-dark-300',
    success: 'bg-primary-600 text-white hover:bg-primary-700 focus:ring-primary-500'
  }

  const sizes = {
    sm: 'px-3 py-1.5 text-sm gap-1.5',
    md: 'px-5 py-2.5 text-base gap-2',
    lg: 'px-6 py-3 text-lg gap-2.5',
    xl: 'px-8 py-4 text-xl gap-3'
  }

  return (
    <button
      type={type}
      className={cn(baseStyles, variants[variant], sizes[size], fullWidth && 'w-full', className)}
      disabled={disabled || loading}
      onClick={onClick}
      {...props}
    >
      {loading ? (
        <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : leftIcon ? (
        <span className="flex-shrink-0">{leftIcon}</span>
      ) : null}
      <span>{children}</span>
      {!loading && rightIcon && <span className="flex-shrink-0">{rightIcon}</span>}
    </button>
  )
}