export default function ChartCard({ title, description, actions, children, className = '', contentClassName = '' }) {
  return (
    <section className={`card ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-1 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 className="font-display text-[14px] font-bold text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      <div className={`px-2 pb-3 pt-2 sm:px-3 ${contentClassName}`}>{children}</div>
    </section>
  )
}
