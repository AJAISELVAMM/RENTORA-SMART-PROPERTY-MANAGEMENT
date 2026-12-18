import { Link } from 'react-router-dom'
import { Bath, BedDouble, Building2, Compass, Eye, Heart, MapPin, Maximize2, Route, ShieldCheck, Star } from 'lucide-react'
import { priceLabel, priceShort, formatDate } from '../../utils/format'
import { formatLandArea, isEmptyLand } from '../../utils/land'
import { useAuth } from '../../context/AuthContext'
import Badge, { StatusBadge } from '../common/Badge'

export default function PropertyCard({
  property,
  href,
  saved = false,
  onSave,
  showStatus = false,
  compact = false,
  className = '',
}) {
  if (!property) return null
  const { user } = useAuth()
  const isLand = isEmptyLand(property)
  const role = user?.role || ''
  const purposeLabel = property.purpose === 'Sale & Rent' ? 'For Sale & Rent' : `For ${property.purpose}`
  return (
    <article className={`card card-hover group overflow-hidden ${className}`}>
      <div className="relative overflow-hidden">
        <Link to={href} className="block" tabIndex={-1} aria-hidden="true">
          <img
            src={property.coverImage || property.images?.[0]?.url}
            alt=""
            loading="lazy"
            className={`w-full object-cover transition duration-500 group-hover:scale-[1.025] ${compact ? 'h-40' : 'h-48 sm:h-52'}`}
            onError={(event) => {
              event.currentTarget.src = '/images/apartment-2.jpg'
            }}
          />
        </Link>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-lg bg-white/95 px-2.5 py-1 text-[10.5px] font-bold text-brand shadow-sm backdrop-blur">
            {purposeLabel}
          </span>
          {property.status === 'Sold' ? (
            <span className="rounded-lg bg-danger px-2.5 py-1 text-[10.5px] font-extrabold tracking-wide text-white shadow-sm">
              SOLD
            </span>
          ) : null}
          {property.featured ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/95 px-2 py-1 text-[10px] font-bold text-amber-950 shadow-sm">
              <Star className="h-3 w-3 fill-current" /> Featured
            </span>
          ) : null}
        </div>
        {onSave ? (
          <button
            type="button"
            onClick={() => onSave(property)}
            className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full shadow-sm backdrop-blur transition ${
              saved ? 'bg-danger text-white' : 'bg-white/95 text-slate-600 hover:text-danger'
            }`}
            aria-label={saved ? 'Remove from saved properties' : 'Save property'}
            aria-pressed={saved}
          >
            <Heart className={`h-4 w-4 ${saved ? 'fill-current' : ''}`} />
          </button>
        ) : null}
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <p className="text-base font-bold text-white drop-shadow-sm">{priceLabel(property, role)}</p>
          {showStatus || property.status === 'Sold' ? (
            <span className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold shadow-sm backdrop-blur ${property.status === 'Sold' ? 'bg-danger text-white font-extrabold' : 'bg-white/95 text-ink'}`}>
              {property.status === 'Sold' ? 'SOLD' : property.status}
            </span>
          ) : null}
        </div>
      </div>

      <div className={compact ? 'p-3.5' : 'p-4 sm:p-5'}>
        <Link to={href}>
          <h3 className="line-clamp-1 font-display text-[14.5px] font-bold text-ink transition group-hover:text-accent">
            {property.title}
          </h3>
        </Link>
        <p className="mt-1.5 flex items-center gap-1 text-[11.5px] text-muted">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {property.location?.city}, {property.location?.state}
          </span>
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
          {isLand ? (
            <>
              <span className="inline-flex items-center gap-1">
                <Compass className="h-3.5 w-3.5" /> {property.landType ? `${property.landType} Land` : 'Land / Plot'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="h-3.5 w-3.5" /> {formatLandArea(property)}
              </span>
              {property.facing ? (
                <span className="inline-flex items-center gap-1">
                  {property.facing} Facing
                </span>
              ) : null}
              {property.roadAccess !== null && property.roadAccess !== undefined ? (
                <span className="inline-flex items-center gap-1">
                  <Route className="h-3.5 w-3.5" /> Road: {property.roadAccess ? 'Yes' : 'No'}
                </span>
              ) : null}
            </>
          ) : (
            <>
              {property.bedrooms > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <BedDouble className="h-3.5 w-3.5" /> {property.bhk}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5" /> {property.type}
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Bath className="h-3.5 w-3.5" /> {property.bathrooms} bath
              </span>
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="h-3.5 w-3.5" /> {property.area?.toLocaleString('en-IN')} sq.ft
              </span>
            </>
          )}
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[10.5px] text-muted">
            {property.owner?.verified ? (
              <span className="inline-flex items-center gap-1 text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified owner
              </span>
            ) : (
              <span>Listed {formatDate(property.createdAt)}</span>
            )}
          </span>
          <Link
            to={href}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-accent transition hover:bg-accent-soft"
          >
            View <Eye className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}
