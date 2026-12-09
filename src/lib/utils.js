import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export function toLocalDateString(date = new Date()) {
  const d = date instanceof Date ? date : parseLocalDate(date)
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseLocalDate(dateString) {
  if (dateString instanceof Date) return new Date(dateString)
  if (typeof dateString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    const [y, m, d] = dateString.split('-').map(Number)
    return new Date(y, m - 1, d)
  }
  return new Date(dateString)
}

export function formatDate(dateString, options = {}) {
  const date = parseLocalDate(dateString)
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options
  })
}

export function formatShortDate(dateString) {
  const date = parseLocalDate(dateString)
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit'
  })
}

export function getDayName(dateString) {
  const date = parseLocalDate(dateString)
  return date.toLocaleDateString('en-IN', { weekday: 'short' })
}

export function isToday(dateString) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const date = parseLocalDate(dateString)
  date.setHours(0, 0, 0, 0)
  return today.getTime() === date.getTime()
}

export function isPastDate(dateString) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const date = parseLocalDate(dateString)
  date.setHours(0, 0, 0, 0)
  return date < today
}

export function generateId() {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

export function debounce(func, wait) {
  let timeout
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout)
      func(...args)
    }
    clearTimeout(timeout)
    timeout = setTimeout(later, wait)
  }
}

export function throttle(func, limit) {
  let inThrottle
  return function(...args) {
    if (!inThrottle) {
      func(...args)
      inThrottle = true
      setTimeout(() => inThrottle = false, limit)
    }
  }
}

export function getInitials(name) {
  const safeName = typeof name === 'string' ? name.trim() : String(name || '').trim()
  if (!safeName) return '?'
  return safeName
    .split(/\s+/)
    .map(part => part[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?'
}

export function getColorFromString(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash)
  }
  const hue = hash % 360
  return `hsl(${hue}, 70%, 50%)`
}

export function truncate(str, length = 20) {
  if (str.length <= length) return str
  return str.slice(0, length) + '...'
}

export function getWeekDates(startDate = new Date()) {
  const dates = []
  const start = parseLocalDate(startDate)
  const day = start.getDay()
  const diffToMonday = day === 0 ? -6 : 1 - day
  start.setDate(start.getDate() + diffToMonday)

  for (let i = 0; i < 7; i++) {
    const date = new Date(start)
    date.setDate(start.getDate() + i)
    dates.push(toLocalDateString(date))
  }
  return dates
}

export function getMonthDates(year, month) {
  const dates = []
  const lastDay = new Date(year, month + 1, 0)

  for (let d = 1; d <= lastDay.getDate(); d++) {
    const date = new Date(year, month, d)
    dates.push(toLocalDateString(date))
  }
  return dates
}

export function shareContent(title, text, url) {
  if (navigator.share) {
    return navigator.share({ title, text, url })
  }
  // Fallback: copy to clipboard
  return navigator.clipboard.writeText(`${title}\n${text}\n${url}`)
}

export function downloadAsImage(element, filename = 'attendance-card.png') {
  import('html2canvas').then(html2canvas => {
    html2canvas.default(element, {
      backgroundColor: null,
      scale: 2,
      logging: false,
      useCORS: true
    }).then(canvas => {
      const link = document.createElement('a')
      link.download = filename
      link.href = canvas.toDataURL('image/png')
      link.click()
    })
  })
}