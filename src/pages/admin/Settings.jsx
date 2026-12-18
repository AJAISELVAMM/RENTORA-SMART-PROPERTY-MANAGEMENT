import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  Database,
  Globe2,
  LockKeyhole,
  Palette,
  RotateCcw,
  Save,
  Settings2,
  ShieldAlert,
  UserRound,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import ProfileSettings from '../../components/settings/ProfileSettings'
import SecuritySettings from '../../components/settings/SecuritySettings'
import NotificationSettings from '../../components/settings/NotificationSettings'
import AppearanceSettings from '../../components/settings/AppearanceSettings'
import Button from '../../components/common/Button'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { loadPreferences, savePreferences } from '../../utils/preferences'
import { resetDemoData } from '../../services/authService'
import { notify } from '../../components/common/Toast'
import { getNotificationPreferences, putNotificationPreferences } from '../../services/notificationService'

const tabs = [
  { value: 'profile', label: 'Admin profile', icon: UserRound },
  { value: 'security', label: 'Password & security', icon: LockKeyhole },
  { value: 'notifications', label: 'Notifications', icon: Bell },
  { value: 'platform', label: 'Platform preferences', icon: Globe2 },
  { value: 'appearance', label: 'Appearance', icon: Palette },
]

export default function AdminSettings() {
  usePageTitle('Settings')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('profile')
  const [prefs, setPrefs] = useState(() => loadPreferences(user?.id))
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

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

  const performReset = async () => {
    setResetting(true)
    await resetDemoData()
    setResetting(false)
    notify.success('Demo data reset', 'All demo records were restored. Please sign in again.')
    navigate('/login', { replace: true })
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Manage your admin profile, security and platform-wide demo preferences."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Settings' }]}
      />

      <div className="grid gap-4 lg:grid-cols-[245px_1fr]">
        <aside className="card h-fit min-w-0 p-2 lg:sticky lg:top-[88px]">
          <div className="flex min-w-0 max-w-full gap-1 overflow-x-auto lg:flex-col">
            {tabs.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTab(item.value)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[11.5px] font-medium transition ${
                    tab === item.value ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface2 hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" /> {item.label}
                </button>
              )
            })}
          </div>
          <div className="mt-2 hidden rounded-xl border border-danger/15 bg-danger-soft/50 p-3 lg:block">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-danger"><ShieldAlert className="h-3.5 w-3.5" /> Demo environment</p>
            <p className="mt-1 text-[9px] leading-relaxed text-danger/80">Settings change local sample data only.</p>
            <button type="button" onClick={() => setResetOpen(true)} className="mt-2 inline-flex items-center gap-1 text-[9.5px] font-semibold text-danger hover:underline">
              <RotateCcw className="h-3 w-3" /> Reset demo data
            </button>
          </div>
        </aside>

        <div className="card min-w-0 p-5 sm:p-6">
          {tab === 'profile' ? (
            <>
              <div className="mb-5 flex items-start justify-between gap-3">
                <div><h2 className="font-display text-[16px] font-bold text-ink">Admin profile</h2><p className="mt-1 text-[11px] text-muted">Your details appear in moderation and review activity.</p></div>
                <span className="rounded-full bg-brand px-2.5 py-1 text-[9px] font-semibold text-white">Administrator</span>
              </div>
              <ProfileSettings />
            </>
          ) : null}

          {tab === 'security' ? (
            <>
              <div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Password & security</h2><p className="mt-1 text-[11px] text-muted">Change the password for this demo account.</p></div>
              <SecuritySettings />
            </>
          ) : null}

          {tab === 'notifications' ? (
            <>
              <div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Notification preferences</h2><p className="mt-1 text-[11px] text-muted">Choose which sample platform events should generate notifications.</p></div>
              <NotificationSettings prefs={prefs.notifications} onChange={(next) => setPrefs((current) => ({ ...current, notifications: next }))} onSave={savePrefs} saving={saving} />
            </>
          ) : null}

          {tab === 'platform' ? (
            <>
              <div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Platform preferences</h2><p className="mt-1 text-[11px] text-muted">Global display and moderation defaults for this demo workspace.</p></div>
              <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
                <div><label htmlFor="platform-timezone" className="label">Timezone</label><select id="platform-timezone" className="input" value={prefs.platform.timezone} onChange={(event) => setPrefs((current) => ({ ...current, platform: { ...current.platform, timezone: event.target.value } }))}><option>Asia/Kolkata</option><option>Asia/Dubai</option><option>UTC</option></select></div>
                <div><label htmlFor="platform-date" className="label">Date format</label><select id="platform-date" className="input" value={prefs.platform.dateFormat} onChange={(event) => setPrefs((current) => ({ ...current, platform: { ...current.platform, dateFormat: event.target.value } }))}><option>DD MMM YYYY</option><option>DD/MM/YYYY</option><option>YYYY-MM-DD</option></select></div>
                <div><label htmlFor="platform-currency" className="label">Currency</label><select id="platform-currency" className="input" value={prefs.platform.currency} disabled><option>INR — Indian Rupee</option></select><p className="hint">The demo uses INR throughout.</p></div>
                <div><label htmlFor="platform-language" className="label">Language</label><select id="platform-language" className="input" value={prefs.platform.language} onChange={(event) => setPrefs((current) => ({ ...current, platform: { ...current.platform, language: event.target.value } }))}><option>English (India)</option><option>English (UK)</option></select></div>
                <div><label htmlFor="platform-sla" className="label">Report review SLA (days)</label><input id="platform-sla" type="number" min={1} max={14} className="input" value={prefs.platform.reportSlaDays} onChange={(event) => setPrefs((current) => ({ ...current, platform: { ...current.platform, reportSlaDays: Number(event.target.value) } }))} /></div>
              </div>
              <div className="mt-5 max-w-2xl divide-y divide-line rounded-xl border border-line">
                {[
                  ['requireOwnerVerification', 'Require owner verification', 'Flag unverified owners in moderation views and listings.'],
                  ['aiPreviews', 'Show AI demo previews', 'Display sample AI interfaces with clear disclosure labels.'],
                ].map(([key, label, description]) => (
                  <div key={key} className="flex items-start justify-between gap-4 p-3.5">
                    <div><p className="text-[11.5px] font-medium text-ink">{label}</p><p className="mt-0.5 text-[10px] text-muted">{description}</p></div>
                    <button type="button" role="switch" aria-checked={prefs.platform[key]} onClick={() => setPrefs((current) => ({ ...current, platform: { ...current.platform, [key]: !current.platform[key] } }))} className={`relative mt-1 h-5 w-9 shrink-0 rounded-full transition ${prefs.platform[key] ? 'bg-accent' : 'bg-line'}`}><span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition ${prefs.platform[key] ? 'left-[18px]' : 'left-0.5'}`} /></button>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-[9.5px] text-muted">Preferences are frontend-only.</p>
                <Button onClick={savePrefs} loading={saving}><Save className="h-4 w-4" /> Save preferences</Button>
              </div>
            </>
          ) : null}

          {tab === 'appearance' ? (
            <>
              <div className="mb-5"><h2 className="font-display text-[16px] font-bold text-ink">Appearance</h2><p className="mt-1 text-[11px] text-muted">Choose a theme for the admin workspace.</p></div>
              <AppearanceSettings />
            </>
          ) : null}

          <div className="mt-8 border-t border-line pt-4 lg:hidden">
            <Button variant="danger" onClick={() => setResetOpen(true)}><RotateCcw className="h-4 w-4" /> Reset demo data</Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={performReset}
        loading={resetting}
        title="Reset all demo data?"
        description="This restores every sample user, property, payment, agreement and notification to its original state. Your local demo session will end."
        confirmLabel="Reset and sign out"
      />
    </div>
  )
}
