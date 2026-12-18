import {
  Bath,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarCheck,
  Check,
  Compass,
  FileText,
  Heart,
  Home,
  IndianRupee,
  Info,
  Layers3,
  MapPin,
  Maximize2,
  MessageSquare,
  ParkingCircle,
  Route,
  Share2,
  ShieldCheck,
  Sofa,
  Sparkles,
  Sprout,
  UserRound,
  Wallet,
} from 'lucide-react'
import PropertyGallery from './PropertyGallery'
import PropertyMap from './PropertyMap'
import Badge, { StatusBadge } from '../common/Badge'
import Button from '../common/Button'
import PropertyGrid from './PropertyGrid'
import { formatDate, INR, priceLabel } from '../../utils/format'
import { useAuth } from '../../context/AuthContext'
import {
  formatLandArea,
  formatYesNo,
  getAgriculturalRows,
  getLandFacilityRows,
  getLandLegalRows,
  getLandOverviewRows,
  isEmptyLand,
} from '../../utils/land'
import { notify } from '../common/Toast'

const amenityIcons = {
  Lift: Layers3,
  'Covered parking': ParkingCircle,
  'Power backup': Sparkles,
  '24×7 security': ShieldCheck,
  CCTV: ShieldCheck,
  Gym: Heart,
  'Swimming pool': Home,
  Garden: Home,
  'Modular kitchen': Sofa,
  'Air conditioning': Sparkles,
  'Water purifier': Wallet,
}

export default function PropertyDetails({
  property,
  similar = [],
  isSaved = false,
  onToggleSave,
  onEnquire,
  onScheduleVisit,
  similarHrefFor,
  variant = 'public',
  backLink,
}) {
  if (!property) return null
  const { user } = useAuth()
  const role = (user?.role || '').toLowerCase()
  const isLand = isEmptyLand(property)
  const isRentMode = property.purpose === 'Rent' || (property.purpose === 'Sale & Rent' && role === 'tenant')
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: property.title, url })
      else {
        await navigator.clipboard.writeText(url)
        notify.success('Link copied', 'Share this listing with someone.')
      }
    } catch {
      // Sharing was cancelled; no action required.
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="info">For {property.purpose}</Badge>
          <Badge tone="neutral">{property.category}</Badge>
          {property.status === 'Sold' ? <Badge tone="danger">SOLD</Badge> : null}
          {property.featured ? <Badge tone="warning">Featured</Badge> : null}
          {variant !== 'public' && property.status !== 'Sold' ? <StatusBadge status={property.status} /> : null}
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={share}><Share2 className="h-3.5 w-3.5" /> Share</Button>
          {onToggleSave ? (
            <Button variant={isSaved ? 'danger' : 'secondary'} size="sm" onClick={onToggleSave}>
              <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} /> {isSaved ? 'Saved' : 'Save'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <PropertyGallery images={property.images} title={property.title} />

          <div className="mt-5">
            <h1 className="font-display text-[24px] font-bold leading-tight tracking-tight text-ink sm:text-[28px]">{property.title}</h1>
            <p className="mt-2 flex items-start gap-1.5 text-[12px] text-muted">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
              {[property.location.address, property.location.locality, property.location.city, property.location.district, property.location.state, property.location.pincode].filter(Boolean).join(', ')}
            </p>
            <p className="mt-1.5 text-[10.5px] text-muted">Listed {formatDate(property.createdAt)} · {property.views?.toLocaleString('en-IN')} views</p>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(isLand
              ? [
                  { icon: Compass, label: 'Land Type', value: property.landType || '—' },
                  { icon: Maximize2, label: 'Total Area', value: formatLandArea(property) },
                  { icon: Building2, label: 'Facing', value: property.facing || '—' },
                  { icon: Route, label: 'Road Access', value: formatYesNo(property.roadAccess) },
                ]
              : [
                  { icon: BedDouble, label: 'Bedrooms', value: property.bedrooms || '—' },
                  { icon: Bath, label: 'Bathrooms', value: property.bathrooms || '—' },
                  { icon: Maximize2, label: 'Area', value: `${property.area?.toLocaleString('en-IN')} sq.ft` },
                  { icon: Sofa, label: 'Furnishing', value: property.furnishing },
                ]
            ).map((item) => (
              <div key={item.label} className="rounded-xl border border-line bg-surface p-3">
                <item.icon className="h-4 w-4 text-accent" />
                <p className="mt-2 text-[9px] uppercase tracking-wide text-muted">{item.label}</p>
                <p className="mt-0.5 text-[11.5px] font-semibold text-ink">{item.value}</p>
              </div>
            ))}
          </div>

          {isLand ? (
            <>
              <section className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="section-title">About this plot</h2>
                {property.description ? (
                  <p className="mt-2.5 whitespace-pre-line text-[12.5px] leading-[1.8] text-muted">{property.description}</p>
                ) : (
                  <p className="mt-2 text-[11.5px] text-muted">No additional description provided by the owner.</p>
                )}
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  {[
                    ...getLandOverviewRows(property),
                    ['Available from', formatDate(property.availableFrom)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[9.5px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink">{value || '—'}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="section-title">Land facilities</h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {getLandFacilityRows(property).map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[9.5px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p>
                    </div>
                  ))}
                </div>
              </section>

              {property.landType === 'Agricultural' ? (
                <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <Sprout className="h-4 w-4 text-accent" />
                    <h2 className="section-title">Agricultural land details</h2>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {getAgriculturalRows(property).map(([label, value]) => (
                      <div key={label}>
                        <p className="text-[9.5px] uppercase tracking-wide text-muted">{label}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-accent" />
                    <h2 className="section-title">Legal &amp; approval details</h2>
                  </div>
                  <Badge tone="neutral">Owner-provided information</Badge>
                </div>
                <p className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-muted">
                  <Info className="h-3.5 w-3.5 shrink-0 text-muted" />
                  Declared by the property owner for reference only. Please verify original land records independently.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-3">
                  {getLandLegalRows(property).map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[9.5px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className="mt-6 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="section-title">About this property</h2>
                <p className="mt-2.5 whitespace-pre-line text-[12.5px] leading-[1.8] text-muted">{property.description}</p>
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-3">
                  {[
                    ['Property type', property.type],
                    ['Floor', property.floor === 0 ? 'Ground floor' : `${property.floor} of ${property.totalFloors}`],
                    ['Facing', property.facing],
                    ['Parking', property.parking ? `${property.parking} covered` : 'Not specified'],
                    ['Property age', property.propertyAge],
                    ['Available from', formatDate(property.availableFrom)],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[9.5px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-[11px] font-medium text-ink">{value || '—'}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <h2 className="section-title">Amenities</h2>
                {property.amenities?.length ? (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {property.amenities.map((amenity) => {
                      const Icon = amenityIcons[amenity] || Check
                      return (
                        <div key={amenity} className="flex items-center gap-2 text-[11px] text-ink">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-success-soft text-success"><Icon className="h-3 w-3" /></span>
                          {amenity}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted">No amenities listed for this property.</p>
                )}
              </section>
            </>
          )}

          <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <h2 className="section-title">Location</h2>
            <p className="mt-1 text-[11px] text-muted">Approximate neighborhood location shown for privacy. Exact address is shared after owner confirmation.</p>
            <div className="mt-3">
              <PropertyMap
                lat={property.location.lat}
                lng={property.location.lng}
                title={property.title}
                address={`${property.location.address}, ${property.location.city}`}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {property.nearbyMainRoad ? <Badge tone="neutral">Main road: {property.nearbyMainRoad}</Badge> : null}
              {property.location.landmark ? <Badge tone="neutral"><MapPin className="h-3 w-3" /> {property.location.landmark}</Badge> : null}
              {property.location.district ? <Badge tone="neutral">{property.location.district}</Badge> : null}
              <Badge tone="neutral">{property.location.city}</Badge>
            </div>
          </section>

          <section className="mt-5 rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Listed by</h2>
              <span className="inline-flex items-center gap-1 text-[9.5px] font-medium text-success"><ShieldCheck className="h-3.5 w-3.5" /> Identity reviewed</span>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand font-bold text-white">
                  {property.owner?.name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}
                </span>
                <div>
                  <p className="text-[12px] font-semibold text-ink">{property.owner?.name || 'Verified owner'}</p>
                  <p className="mt-0.5 text-[10px] text-muted">Member since {formatDate(property.owner?.memberSince)} · {property.owner?.responseTime}</p>
                </div>
              </div>
              {onEnquire ? (
                <Button variant="secondary" size="sm" onClick={onEnquire}><MessageSquare className="h-3.5 w-3.5" /> Contact owner</Button>
              ) : null}
            </div>
            <p className="mt-3 border-t border-line pt-3 text-[10px] leading-relaxed text-muted">
              Personal contact details and private documents are not exposed here. Enquiries are routed through the platform.
            </p>
          </section>
        </div>

        <aside className="lg:sticky lg:top-[88px] lg:h-fit">
          <div className="card overflow-hidden">
            <div className="bg-brand px-5 py-5 text-white">
              <p className="text-[10px] uppercase tracking-[0.15em] text-blue-200">
                {property.purpose === 'Sale & Rent' && !role ? 'Sale & monthly rent' : isRentMode ? 'Monthly rent' : 'Selling price'}
              </p>
              <p className="mt-1.5 font-display text-[28px] font-bold">{priceLabel(property, role)}</p>
              {isRentMode ? (
                <p className="mt-1 text-[10.5px] text-slate-300">Deposit {INR(property.securityDeposit)} · Maintenance {property.maintenanceCharges ? INR(property.maintenanceCharges) : 'included'}</p>
              ) : (
                <p className="mt-1 text-[10.5px] text-slate-300">{property.negotiable ? 'Price is negotiable' : 'Fixed price'} · {formatLandArea(property)}</p>
              )}
            </div>
            <div className="space-y-2.5 p-4">
              <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">{isLand ? 'Land type' : 'Property type'}</span><span className="font-medium text-ink">{isLand ? `${property.category} · ${property.landType || 'Plot'}` : `${property.category} · ${property.type}`}</span></div>
              <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">Available from</span><span className="font-medium text-ink">{formatDate(property.availableFrom)}</span></div>
              {isRentMode ? (
                <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">Rent due</span><span className="font-medium text-ink">{property.rentDueDay}th of every month</span></div>
              ) : (
                <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">Negotiable</span><span className="font-medium text-ink">{property.negotiable ? 'Yes' : 'No'}</span></div>
              )}
              {isRentMode && property.maximumOccupancy ? <div className="flex justify-between gap-3 text-[11px]"><span className="text-muted">Maximum occupancy</span><span className="font-medium text-ink">{property.maximumOccupancy} members</span></div> : null}
              {property.status === 'Sold' ? (
                <div className="mt-2 rounded-xl border border-danger/25 bg-danger-soft p-3 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-danger">SOLD</p>
                  <p className="mt-1 text-[10px] text-danger/90">This property sale is completed and it is no longer available for new enquiries or bookings.</p>
                </div>
              ) : onEnquire ? (
                <>
                  <Button className="mt-1 w-full" onClick={onEnquire}><MessageSquare className="h-4 w-4" /> {isRentMode ? 'Send rental enquiry' : 'Enquire about buying'}</Button>
                  {onScheduleVisit ? <Button variant="secondary" className="w-full" onClick={onScheduleVisit}><CalendarCheck className="h-4 w-4" /> Schedule a visit</Button> : null}
                  <p className="text-center text-[9px] leading-relaxed text-muted">No payment is required to enquire. Visits are confirmed by the owner.</p>
                </>
              ) : null}
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-line bg-surface p-4">
            <div className="flex items-center gap-2 text-[10.5px] font-semibold text-ink"><ShieldCheck className="h-4 w-4 text-success" /> Safety first</div>
            <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted">
              Never transfer a deposit before verifying the property, ownership documents, and agreement terms.
            </p>
          </div>
          <div className="mt-3 rounded-xl border border-warning/20 bg-warning-soft p-3">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-warning"><Sparkles className="h-3.5 w-3.5" /> Verified workflow</p>
            <p className="mt-1 text-[9.5px] leading-relaxed text-warning/90">Enquiries and site visits are routed directly through Rentora without exposing personal contact details.</p>
          </div>
        </aside>
      </div>

      {similar.length ? (
        <section className="mt-10 border-t border-line pt-7">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="section-title">Similar properties</h2>
              <p className="mt-1 text-[11px] text-muted">Other approved listings you may want to compare.</p>
            </div>
          </div>
          <PropertyGrid properties={similar} hrefFor={similarHrefFor || ((item) => `/properties/${item.id}`)} />
        </section>
      ) : null}
    </div>
  )
}
