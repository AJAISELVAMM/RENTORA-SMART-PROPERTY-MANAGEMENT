export default function Tabs({ tabs = [], value, onChange, className = '', size = 'md' }) {
  return (
    <div className={`no-scrollbar flex gap-1 overflow-x-auto ${className}`} role="tablist" aria-label="Content tabs">
      {tabs.map((tab) => {
        const id = typeof tab === 'string' ? tab : tab.value
        const label = typeof tab === 'string' ? tab : tab.label
        const count = typeof tab === 'string' ? undefined : tab.count
        const active = value === id
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            className={`relative flex shrink-0 items-center gap-2 rounded-lg font-semibold transition ${
              size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-[13px]'
            } ${active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface2 hover:text-ink'}`}
          >
            {label}
            {count !== undefined ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                  active ? 'bg-accent/15 text-accent' : 'bg-surface2 text-muted ring-1 ring-inset ring-line'
                }`}
              >
                {count}
              </span>
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
