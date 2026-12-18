import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  BellRing,
  CheckCheck,
  CreditCard,
  FileSignature,
  Home,
  MessageSquare,
  Receipt,
  ShieldAlert,
  Sparkles,
  Wrench,
  CalendarClock,
} from 'lucide-react'
import { useClickOutside } from '../../hooks'
import { useNotifications } from '../../context/NotificationContext'
import EmptyState from '../common/EmptyState'
import { fromNow } from '../../utils/format'

const icons = {
  enquiry: MessageSquare,
  payment: CreditCard,
  agreement: FileSignature,
  maintenance: Wrench,
  rent: Receipt,
  expiry: CalendarClock,
  admin: ShieldAlert,
}

const filters = [
  { value: 'all', label: 'All' },
  { value: 'rent', label: 'Rent Due' },
  { value: 'payment', label: 'Payments' },
  { value: 'expiry', label: 'Expiry' },
  { value: 'agreement', label: 'Agreements' },
  { value: 'enquiry', label: 'Enquiries' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'admin', label: 'Alerts' },
]

export default function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const { notifications, unreadCount, markAsRead, markAllAsRead, refresh, loading } = useNotifications()
  const navigate = useNavigate()
  const close = useCallback(() => setOpen(false), [])
  const ref = useClickOutside(close)

  const filtered = useMemo(
    () => (filter === 'all' ? notifications : notifications.filter((item) => item.category === filter)),
    [notifications, filter],
  )

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) refresh()
  }

  const handleNotification = async (notification, targetRoute = '') => {
    if (!notification.read) await markAsRead(notification.id)
    setOpen(false)
    const dest = targetRoute || notification.link
    if (dest) navigate(dest)
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition hover:bg-surface2 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
      >
        {unreadCount ? <BellRing className="h-[19px] w-[19px]" /> : <Bell className="h-[19px] w-[19px]" />}
        {unreadCount ? (
          <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white ring-2 ring-surface">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-40 cursor-default bg-transparent sm:hidden"
            onClick={close}
            tabIndex={-1}
          />
          <div className="fixed left-3 right-3 top-[70px] z-50 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl animate-fade-in sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-[390px]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-bold text-ink">Notifications</h2>
                <p className="mt-0.5 text-[11px] text-muted">{unreadCount} unread</p>
              </div>
              <button
                type="button"
                onClick={markAllAsRead}
                disabled={!unreadCount}
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-accent transition hover:bg-accent-soft disabled:opacity-40"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>

            <div className="no-scrollbar flex gap-1 overflow-x-auto border-b border-line px-3 py-2">
              {filters.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    filter === item.value ? 'bg-brand text-white' : 'text-muted hover:bg-surface2 hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="max-h-[380px] overflow-y-auto">
              {loading && !notifications.length ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="flex gap-3 py-2">
                      <div className="skeleton h-9 w-9 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <div className="skeleton h-3 w-3/4" />
                        <div className="skeleton h-3 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={Sparkles}
                  title="You're all caught up"
                  description={
                    filter === 'all'
                      ? 'New activity from your properties and payments will appear here.'
                      : `No ${filter} notifications yet.`
                  }
                  compact
                />
              ) : (
                filtered.map((notification) => {
                  const Icon = icons[notification.category] || Home
                  const meta = notification.metadata || {}
                  const actions = Array.isArray(notification.actions) ? notification.actions : []
                  return (
                    <div
                      key={notification.id}
                      onClick={() => handleNotification(notification)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleNotification(notification)
                        }
                      }}
                      className={`flex w-full cursor-pointer gap-3 border-b border-line/60 px-4 py-3 text-left transition last:border-0 hover:bg-surface2/70 ${
                        !notification.read ? 'bg-accent-soft/35' : ''
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          notification.priority === 'high'
                            ? 'bg-danger-soft text-danger'
                            : 'bg-accent-soft text-accent'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start gap-2">
                          <span className={`flex-1 text-[12.5px] leading-snug text-ink ${!notification.read ? 'font-semibold' : 'font-medium'}`}>
                            {notification.title}
                          </span>
                          {!notification.read ? <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" /> : null}
                        </span>
                        <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                          {notification.message}
                        </span>
                        {(meta.property_name || meta.billing_month_label || meta.due_date || meta.expiry_date || meta.payment_status) ? (
                          <span className="mt-1.5 flex flex-wrap gap-1">
                            {meta.property_name ? (
                              <span className="rounded bg-surface2 px-1.5 py-0.5 text-[9.5px] font-medium text-ink">
                                {meta.property_name}
                              </span>
                            ) : null}
                            {meta.billing_month_label ? (
                              <span className="rounded bg-surface2 px-1.5 py-0.5 text-[9.5px] text-muted">
                                {meta.billing_month_label}
                              </span>
                            ) : null}
                            {meta.payment_status ? (
                              <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${meta.payment_status === 'OVERDUE' ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>
                                {meta.payment_status}
                              </span>
                            ) : null}
                            {meta.expiry_date ? (
                              <span className="rounded bg-surface2 px-1.5 py-0.5 text-[9.5px] text-muted">
                                Expires {meta.expiry_date}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                        {actions.length ? (
                          <span className="mt-2 flex flex-wrap gap-1.5">
                            {actions.map((act) => (
                              <button
                                key={act.action || act.label}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleNotification(notification, act.route)
                                }}
                                className="rounded-md border border-accent/30 bg-accent-soft px-2 py-1 text-[10px] font-semibold text-accent transition hover:bg-accent hover:text-white"
                              >
                                {act.label}
                              </button>
                            ))}
                          </span>
                        ) : null}
                        <span className="mt-1 block text-[10px] text-muted/80">{fromNow(notification.createdAt)}</span>
                      </span>
                    </div>
                  )
                })
              )}
            </div>
            <div className="border-t border-line bg-surface2/60 px-4 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] text-muted">
                <Sparkles className="h-3 w-3" /> In-app notifications for your properties, payments, and agreements.
              </p>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
