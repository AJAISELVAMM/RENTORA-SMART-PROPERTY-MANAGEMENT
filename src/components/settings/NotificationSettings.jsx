import { Bell, Mail, MessageSquare, CalendarClock, CreditCard, FileSignature, Wrench, Save, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { requestPushPermission, registerPushToken } from '../../services/pushService'
import { notify } from '../common/Toast'
import Button from '../common/Button'

const items = [
  { key: 'payments', label: 'Payment Notifications', description: 'Payment submissions, confirmations and rejected payments.', icon: CreditCard },
  { key: 'maintenance', label: 'Maintenance Notifications', description: 'Requests, assignments, visits and completion updates.', icon: Wrench },
  { key: 'agreements', label: 'Agreement Notifications', description: 'Tenant decisions, signature status and revisions.', icon: FileSignature },
  { key: 'enquiries', label: 'Enquiry Notifications', description: 'New rental or buyer enquiries and visit updates.', icon: MessageSquare },
  { key: 'rentReminders', label: 'Rent Due Reminders', description: 'Due date reminders for upcoming rent.', icon: Bell },
  { key: 'productUpdates', label: 'General Updates', description: 'Platform news and general account updates.', icon: Mail },
]

export default function NotificationSettings({ prefs, onChange, onSave, saving = false }) {
  const [pushBusy, setPushBusy] = useState(false)

  const enablePush = async () => {
    setPushBusy(true)
    const permission = await requestPushPermission()
    if (!permission.granted) {
      notify.warning('Browser push unavailable', permission.reason)
      setPushBusy(false)
      return
    }
    const registered = await registerPushToken()
    setPushBusy(false)
    if (registered.registered) notify.success('Browser push enabled')
    else notify.warning('Browser push not registered', registered.reason)
  }

  return (
    <div>
      <div className="mt-3 divide-y divide-line rounded-xl border border-line">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.key} className="flex items-start gap-3 p-3.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface2 text-muted"><Icon className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-medium text-ink">{item.label}</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{item.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(prefs[item.key])}
                aria-label={`Toggle ${item.label}`}
                onClick={() => onChange({ ...prefs, [item.key]: !prefs[item.key] })}
                className={`relative mt-1 h-5 w-9 shrink-0 rounded-full transition ${prefs[item.key] ? 'bg-accent' : 'bg-line'}`}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition ${prefs[item.key] ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="secondary" onClick={enablePush} loading={pushBusy}>
          <Smartphone className="h-4 w-4" /> Enable browser push
        </Button>
        <Button onClick={onSave} loading={saving}><Save className="h-4 w-4" /> Save preferences</Button>
      </div>
    </div>
  )
}
