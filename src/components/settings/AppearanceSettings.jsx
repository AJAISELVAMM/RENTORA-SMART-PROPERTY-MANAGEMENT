import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { notify } from '../common/Toast'

const options = [
  { value: 'light', label: 'Light', description: 'Bright canvas with white surfaces and navy accents.', icon: Sun },
  { value: 'dark', label: 'Dark', description: 'Reduced-luminance workspace for low-light environments.', icon: Moon },
  { value: 'system', label: 'System', description: 'Follow your operating system appearance setting.', icon: Monitor },
]

export default function AppearanceSettings() {
  const { theme, setTheme } = useTheme()

  return (
    <div>
      <p className="text-[11px] font-semibold text-ink">Theme preference</p>
      <p className="mt-1 text-[10px] text-muted">The selected theme is applied across every dashboard and persisted in this browser.</p>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
        {options.map((option) => {
          const Icon = option.icon
          const active = theme === option.value
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setTheme(option.value)
                notify.success(`${option.label} theme selected`, 'Appearance updated across the demo workspace.')
              }}
              className={`relative rounded-xl border p-3.5 text-left transition ${active ? 'border-accent bg-accent-soft ring-1 ring-accent/20' : 'border-line bg-surface hover:border-accent/25'}`}
              aria-pressed={active}
            >
              {active ? <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white"><Check className="h-2.5 w-2.5" /></span> : null}
              <Icon className={`h-5 w-5 ${active ? 'text-accent' : 'text-muted'}`} />
              <p className="mt-2.5 text-[11.5px] font-semibold text-ink">{option.label}</p>
              <p className="mt-1 text-[9.5px] leading-relaxed text-muted">{option.description}</p>
            </button>
          )
        })}
      </div>
      <div className="mt-5">
        <p className="text-[11px] font-semibold text-ink">Design system preview</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[
            ['Deep navy', 'bg-[#0b1b2e]'],
            ['Primary blue', 'bg-accent'],
            ['Success', 'bg-success'],
            ['Warning', 'bg-warning'],
            ['Danger', 'bg-danger'],
            ['Surface', 'bg-surface ring-1 ring-line'],
          ].map(([label, color]) => (
            <div key={label} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2.5 py-2">
              <span className={`h-4 w-4 rounded-full ${color}`} />
              <span className="text-[9.5px] text-muted">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
