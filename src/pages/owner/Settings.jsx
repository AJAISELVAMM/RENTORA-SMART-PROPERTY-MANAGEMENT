import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, CreditCard, LockKeyhole, Palette, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import ProfileSettings from '../../components/settings/ProfileSettings'
import SecuritySettings from '../../components/settings/SecuritySettings'
import NotificationSettings from '../../components/settings/NotificationSettings'
import AppearanceSettings from '../../components/settings/AppearanceSettings'
import OwnerPaymentSettings from '../../components/settings/OwnerPaymentSettings'
import Button from '../../components/common/Button'
import { loadPreferences, savePreferences } from '../../utils/preferences'
import { notify } from '../../components/common/Toast'
import { getNotificationPreferences, putNotificationPreferences } from '../../services/notificationService'

const tabs = [
  { value: 'profile', label: 'Profile', icon: UserRound },
  { value: 'security', label: 'Password & security', icon: LockKeyhole },
  { value: 'payments', label: 'Payment methods', icon: CreditCard },
  { value: 'notifications', label: 'Notifications', icon: Bell },
  { value: 'privacy', label: 'Privacy', icon: ShieldCheck },
  { value: 'appearance', label: 'Appearance', icon: Palette },
]

export default function OwnerSettings() {
  usePageTitle('Settings')
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [tab, setTab] = useState(() => params.get('tab') || 'profile')
  const [prefs, setPrefs] = useState(() => loadPreferences(user?.id))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const qTab = params.get('tab')
    if (qTab && tabs.some((t) => t.value === qTab)) {
      setTab(qTab)
    }
  }, [params])

  useEffect(() => {
    setPrefs(loadPreferences(user?.id))
    getNotificationPreferences(user?.id).then((response) => {
      if (response.success) setPrefs(response.data)
    })
  }, [user?.id])

  const savePrefs = async () => {
    setSaving(true)
    savePreferences(user?.id, prefs)
    const response = await putNotificationPreferences(user?.id, prefs)
    setSaving(false)
    notify.success('Preferences saved', response.message)
  }

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your owner profile, security, notifications and privacy preferences." breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Settings' }]} />
      <div className="grid gap-4 lg:grid-cols-[235px_1fr]">
        <aside className="card h-fit min-w-0 p-2 lg:sticky lg:top-[88px]">
          <div className="flex min-w-0 max-w-full gap-1 overflow-x-auto lg:flex-col">
            {tabs.map((item) => {
              const Icon = item.icon
              return (
                <button key={item.value} type="button" onClick={() => setTab(item.value)} className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[11.5px] font-medium transition ${tab === item.value ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface2 hover:text-ink'}`}>
                  <Icon className="h-4 w-4" /> {item.label}
                </button>
              )
            })}
          </div>
        </aside>
        <div className="card min-w-0 p-5 sm:p-6">
          {tab === 'profile' ? <><div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Profile</h2><p className="mt-1 text-[11px] text-muted">Your owner profile is used on listings and in communication with tenants.</p></div><ProfileSettings /></> : null}
          {tab === 'security' ? <><div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Password & security</h2><p className="mt-1 text-[11px] text-muted">Keep your demo account access up to date.</p></div><SecuritySettings /></> : null}
          {tab === 'payments' ? <><div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Payment methods</h2><p className="mt-1 text-[11px] text-muted">Set the UPI ID and QR code tenants can use for rent.</p></div><OwnerPaymentSettings ownerId={user.id} /></> : null}
          {tab === 'notifications' ? <><div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Notifications</h2><p className="mt-1 text-[11px] text-muted">Choose what you want to hear about across your portfolio.</p></div><NotificationSettings prefs={prefs.notifications} onChange={(next) => setPrefs((current) => ({ ...current, notifications: next }))} onSave={savePrefs} saving={saving} /></> : null}
          {tab === 'privacy' ? (
            <>
              <div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Privacy</h2><p className="mt-1 text-[11px] text-muted">Control how your information is used in the demo workspace.</p></div>
              <div className="max-w-xl divide-y divide-line rounded-xl border border-line">
                {[
                  ['showPhoneToContacts', 'Share phone with confirmed contacts', 'Allow tenants and buyers with an active relationship to see your phone number.'],
                  ['allowProfileDiscovery', 'Allow profile discovery', 'Let prospective tenants find your owner profile from approved listings.'],
                  ['emailReceipts', 'Email receipt preference', 'Request email copies of payment acknowledgements where a backend is available.'],
                ].map(([key, label, description]) => (
                  <div key={key} className="flex items-start justify-between gap-4 p-3.5">
                    <div><p className="text-[11.5px] font-medium text-ink">{label}</p><p className="mt-0.5 text-[10px] leading-relaxed text-muted">{description}</p></div>
                    <button type="button" role="switch" aria-checked={prefs.privacy[key]} onClick={() => setPrefs((current) => ({ ...current, privacy: { ...current.privacy, [key]: !current.privacy[key] } }))} className={`relative mt-1 h-5 w-9 shrink-0 rounded-full transition ${prefs.privacy[key] ? 'bg-accent' : 'bg-line'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition ${prefs.privacy[key] ? 'left-[18px]' : 'left-0.5'}`} /></button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4"><p className="text-[9.5px] text-muted">Privacy controls are display preferences in this demo.</p><Button onClick={savePrefs} loading={saving}>Save privacy settings</Button></div>
            </>
          ) : null}
          {tab === 'appearance' ? <><div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Appearance</h2><p className="mt-1 text-[11px] text-muted">Choose how the owner workspace looks.</p></div><AppearanceSettings /></> : null}
        </div>
      </div>
    </div>
  )
}
