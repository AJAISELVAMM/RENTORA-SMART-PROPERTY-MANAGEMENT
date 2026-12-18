import { Link } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

export default function Breadcrumbs({ items = [], homeHref = '/' }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
        <li>
          <Link to={homeHref} className="inline-flex items-center gap-1 transition hover:text-ink" aria-label="Home">
            <Home className="h-3.5 w-3.5" />
          </Link>
        </li>
        {items.map((item, index) => {
          const last = index === items.length - 1
          return (
            <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
              <ChevronRight className="h-3 w-3 text-muted/60" aria-hidden="true" />
              {item.href && !last ? (
                <Link to={item.href} className="transition hover:text-ink">
                  {item.label}
                </Link>
              ) : (
                <span className={last ? 'font-medium text-ink' : ''}>{item.label}</span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
