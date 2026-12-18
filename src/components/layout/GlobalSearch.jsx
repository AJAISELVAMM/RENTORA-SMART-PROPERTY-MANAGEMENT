import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpRight, Building2, Search } from 'lucide-react'
import Modal from '../common/Modal'
import { useAuth } from '../../context/AuthContext'
import { useDebouncedValue } from '../../hooks'
import { navForRole, quickSearchLinks } from '../../routes/navigation'
import { listProperties } from '../../services/propertyService'
import { formatDate, priceShort } from '../../utils/format'

export default function GlobalSearch({ open, onClose }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [properties, setProperties] = useState([])
  const [searching, setSearching] = useState(false)
  const debounced = useDebouncedValue(query, 240)

  const nav = useMemo(() => navForRole(user?.role, { hasTenancy: user?.role === 'tenant' }), [user])
  const quickLinks = quickSearchLinks[user?.role] || []

  useEffect(() => {
    if (!open) {
      setQuery('')
      setProperties([])
    }
  }, [open])

  useEffect(() => {
    let active = true
    if (!open || debounced.trim().length < 2) {
      setProperties([])
      return undefined
    }
    setSearching(true)
    listProperties({
      search: debounced,
      publicOnly: user?.role === 'tenant' || user?.role === 'buyer',
      ownerId: user?.role === 'owner' ? user.id : undefined,
    })
      .then((result) => {
        if (active && result.success) setProperties(result.data.slice(0, 4))
      })
      .finally(() => {
        if (active) setSearching(false)
      })
    return () => {
      active = false
    }
  }, [debounced, open, user])

  const pages = [...nav, ...quickLinks].filter((item, index, list) => {
    const unique = list.findIndex((entry) => entry.to === item.to) === index
    return unique && (!query || item.label.toLowerCase().includes(query.toLowerCase()))
  })

  const go = (to) => {
    onClose()
    navigate(to)
  }

  const propertyHref = (id) => {
    if (user?.role === 'admin') return `/admin/properties?open=${id}`
    if (user?.role === 'owner') return `/owner/properties/${id}`
    return `/user/properties/${id}`
  }

  return (
    <Modal open={open} onClose={onClose} title="Search your workspace" description="Find a page or property in your workspace." size="lg" hideClose>
      <div className="-mt-1">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages or properties…"
            className="input h-12 pl-11 pr-12 text-[14px]"
            aria-label="Search workspace"
          />
          <kbd className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-line bg-surface2 px-1.5 py-0.5 text-[10px] font-medium text-muted">
            ESC
          </kbd>
        </div>

        {pages.length > 0 ? (
          <div className="mt-5">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
              {query ? 'Matching pages' : 'Suggested shortcuts'}
            </p>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {pages.slice(0, 8).map((item) => {
                const Icon = item.icon || ArrowUpRight
                return (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => go(item.to)}
                    className="flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition hover:border-line hover:bg-surface2"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[12.5px] font-medium text-ink">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {query.length >= 2 ? (
          <div className="mt-5">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Properties</p>
            {searching ? (
              <p className="rounded-xl bg-surface2 px-3 py-4 text-xs text-muted">Searching properties…</p>
            ) : properties.length ? (
              <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {properties.map((property) => (
                  <button
                    key={property.id}
                    type="button"
                    onClick={() => go(propertyHref(property.id))}
                    className="flex w-full items-center gap-3 bg-surface px-3 py-2.5 text-left transition hover:bg-surface2"
                  >
                    <img
                      src={property.coverImage}
                      alt=""
                      className="h-10 w-12 rounded-lg object-cover"
                      onError={(event) => {
                        event.currentTarget.src = '/images/apartment-2.jpg'
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-semibold text-ink">{property.title}</span>
                      <span className="mt-0.5 block text-[10.5px] text-muted">
                        {property.location.city} · {priceShort(property)} · {formatDate(property.createdAt)}
                      </span>
                    </span>
                    <Building2 className="h-4 w-4 shrink-0 text-muted" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="rounded-xl bg-surface2 px-3 py-4 text-xs text-muted">
                No properties match “{query}”. Your role may only access permitted listings.
              </p>
            )}
          </div>
        ) : null}

        <p className="mt-5 text-[10.5px] text-muted">
          Search covers workspace pages and accessible properties. Private documents are not indexed here.
        </p>
      </div>
    </Modal>
  )
}
