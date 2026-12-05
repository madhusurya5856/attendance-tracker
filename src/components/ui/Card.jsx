import React from 'react'
import { cn } from '../../lib/utils'

export function Card({ children, className = '', hover = false, ...props }) {
  return (
    <div
      className={cn('card', hover && 'card-hover', className)}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ children, className = '', ...props }) {
  return (
    <div className={cn('px-6 py-4 border-b border-dark-100 dark:border-dark-800', className)} {...props}>
      {children}
    </div>
  )
}

export function CardContent({ children, className = '', ...props }) {
  return (
    <div className={cn('px-6 py-4', className)} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ children, className = '', ...props }) {
  return (
    <div className={cn('px-6 py-4 border-t border-dark-100 dark:border-dark-800 bg-dark-50 dark:bg-dark-800/50 rounded-b-2xl', className)} {...props}>
      {children}
    </div>
  )
}