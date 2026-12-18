import Breadcrumbs from './Breadcrumbs'

export default function PageHeader({ title, subtitle, actions, breadcrumbs = [], className = '', children }) {
  return (
    <div className={`mb-5 sm:mb-6 ${className}`}>
      {breadcrumbs.length > 0 ? (
        <div className="mb-3">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {subtitle ? <p className="page-subtitle max-w-3xl">{subtitle}</p> : null}
          {children}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  )
}
