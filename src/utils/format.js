import { format, formatDistanceToNow, isValid, parseISO } from 'date-fns'

export const INR = (value, options = {}) => {
  const amount = Number(value) || 0
  if (options.compact) {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(2).replace(/\.00$/, '')} L`
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(0)}K`
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export const formatDate = (value, fallback = '—') => {
  if (!value) return fallback
  const date = typeof value === 'string' ? parseISO(value.slice(0, 10)) : value
  return isValid(date) ? format(date, 'dd MMM yyyy') : fallback
}

export const formatDateTime = (value, fallback = '—') => {
  if (!value) return fallback
  const date = typeof value === 'string' ? parseISO(value) : value
  return isValid(date) ? format(date, 'dd MMM yyyy, h:mm a') : fallback
}

export const formatTime = (value, fallback = '—') => {
  if (!value) return fallback
  const date = typeof value === 'string' ? parseISO(value) : value
  return isValid(date) ? format(date, 'h:mm a') : fallback
}

export const fromNow = (value) => {
  if (!value) return '—'
  try {
    const date = parseISO(value)
    if (date.getTime() > Date.now() + 60_000) return 'just now'
    return formatDistanceToNow(date, { addSuffix: true })
  } catch {
    return '—'
  }
}

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

export const avatarColor = (name = '') => {
  const colors = ['#1d4ed8', '#0f766e', '#be123c', '#7c3aed', '#b45309', '#0369a1', '#4d7c0f', '#9d174d']
  const hash = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return colors[hash % colors.length]
}

export const fileSize = (bytes = 0) => {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} B`
}

export const titleCase = (value = '') =>
  value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

export const priceLabel = (property, role = '') => {
  if (!property) return '—'
  if (property.purpose === 'Rent') return `${INR(property.monthlyRent)} / month`
  if (property.purpose === 'Sale & Rent') {
    if (String(role).toLowerCase() === 'tenant') return `${INR(property.monthlyRent)} / month`
    if (String(role).toLowerCase() === 'buyer') return INR(property.sellingPrice)
    return `${INR(property.sellingPrice)} · ${INR(property.monthlyRent)}/mo`
  }
  return INR(property.sellingPrice)
}

export const priceShort = (property, role = '') => {
  if (!property) return '—'
  if (property.purpose === 'Rent') return `${INR(property.monthlyRent, { compact: true })}/mo`
  if (property.purpose === 'Sale & Rent') {
    if (String(role).toLowerCase() === 'tenant') return `${INR(property.monthlyRent, { compact: true })}/mo`
    if (String(role).toLowerCase() === 'buyer') return INR(property.sellingPrice, { compact: true })
    return `${INR(property.sellingPrice, { compact: true })} · ${INR(property.monthlyRent, { compact: true })}/mo`
  }
  return INR(property.sellingPrice, { compact: true })
}

export const occupancyLabel = (status) => {
  if (status === 'Occupied') return 'Occupied'
  if (status === 'Sold') return 'Sold'
  return 'Available'
}

export const percent = (value, total) => {
  if (!total) return 0
  return Math.round((value / total) * 100)
}

export const nf = new Intl.NumberFormat('en-IN')

export const truncate = (value = '', length = 120) =>
  value.length > length ? `${value.slice(0, length).trim()}…` : value

export const csvEscape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`
