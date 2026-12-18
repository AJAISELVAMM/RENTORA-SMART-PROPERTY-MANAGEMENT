import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Building2, Compass, MapPin, SlidersHorizontal, Sparkles } from 'lucide-react'
import { listProperties } from '../../services/propertyService'
import { toggleFavourite } from '../../services/userService'
import { useAuth } from '../../context/AuthContext'
import { useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import PropertyFilter, { emptyFilters } from '../../components/property/PropertyFilter'
import PropertyGrid from '../../components/property/PropertyGrid'
import SearchBar from '../../components/common/SearchBar'
import Pagination from '../../components/common/Pagination'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import { CardSkeleton } from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'

const defaultCities = ['Chennai', 'Coimbatore', 'Bengaluru', 'Mysuru', 'Erode', 'Tiruppur']

export default function Discover() {
  usePageTitle('Discover properties')
  const { user, refreshUser } = useAuth()
  const [params, setParams] = useSearchParams()
  const [cities, setCities] = useState(defaultCities)
  const [districts, setDistricts] = useState([])
  const role = (user?.role || '').toLowerCase()
  const isBuyer = role === 'buyer'
  const isTenant = role === 'tenant'
  const lockedPurpose = isBuyer ? 'Sale' : isTenant ? 'Rent' : null
  const [purpose, setPurpose] = useState(lockedPurpose || params.get('purpose') || 'all')
  const [search, setSearch] = useState(params.get('q') || '')
  const debounced = useDebouncedValue(search, 280)
  const [filters, setFilters] = useState({
    ...emptyFilters,
    city: params.get('city') || 'all',
    district: params.get('district') || 'all',
    category: params.get('category') || 'all',
  })
  const [sort, setSort] = useState('newest')
  const debouncedLocation = useDebouncedValue(filters.locationQuery || '', 300)
  const debouncedLocality = useDebouncedValue(filters.locality || '', 300)
  const [featuredOnly, setFeaturedOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)
  const [properties, setProperties] = useState([])
  const [loading, setLoading] = useState(true)
  const [mobileFilters, setMobileFilters] = useState(false)

  useEffect(() => {
    if (lockedPurpose && purpose !== lockedPurpose) {
      setPurpose(lockedPurpose)
    }
  }, [lockedPurpose, purpose])

  useEffect(() => {
    let active = true
    setLoading(true)
    listProperties({
      publicOnly: true,
      purpose: lockedPurpose || purpose,
      search: debounced,
      sort,
      featured: featuredOnly,
      ...filters,
      locality: debouncedLocality,
      locationQuery: debouncedLocation,
    })
      .then((response) => {
        if (active && response.success) {
          setProperties(response.data)
          const foundCities = response.data.map((item) => item.location?.city).filter(Boolean)
          const foundDistricts = response.data.map((item) => item.location?.district).filter(Boolean)
          if (foundCities.length) {
            setCities((prev) => [...new Set([...prev, ...foundCities])].sort())
          }
          if (foundDistricts.length) {
            setDistricts((prev) => [...new Set([...prev, ...foundDistricts])].sort())
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [
    lockedPurpose,
    purpose,
    debounced,
    sort,
    featuredOnly,
    filters.city,
    filters.district,
    filters.category,
    filters.type,
    filters.landType,
    filters.bhk,
    filters.furnishing,
    filters.minPrice,
    filters.maxPrice,
    filters.minArea,
    debouncedLocality,
    debouncedLocation,
  ])

  useEffect(() => {
    setPage(1)
  }, [purpose, debounced, sort, featuredOnly, filters, pageSize])

  useEffect(() => {
    if (!debounced.trim()) return
    try {
      const key = `spm_recent_searches_${user.id}`
      const current = JSON.parse(localStorage.getItem(key) || '[]')
      const next = [debounced.trim(), ...current.filter((item) => item !== debounced.trim())].slice(0, 5)
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Recent search caching is non-critical.
    }
  }, [debounced, user.id])

  useEffect(() => {
    const next = new URLSearchParams()
    if (purpose !== 'all') next.set('purpose', purpose)
    if (filters.city !== 'all') next.set('city', filters.city)
    if (filters.category !== 'all') next.set('category', filters.category)
    if (search) next.set('q', search)
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purpose, filters.city, filters.category, search])

  const activeCount = ['city', 'district', 'locality', 'locationQuery', 'category', 'type', 'landType', 'bhk', 'furnishing', 'minPrice', 'maxPrice', 'minArea'].filter(
    (key) => filters[key] && filters[key] !== 'all',
  ).length + (featuredOnly ? 1 : 0)

  const paginated = useMemo(() => properties.slice((page - 1) * pageSize, page * pageSize), [properties, page, pageSize])
  const savedIds = user?.savedPropertyIds || []

  const handleSave = async (property) => {
    const response = await toggleFavourite(user.id, property.id)
    if (response.success) {
      await refreshUser()
      notify.success(response.data.saved ? 'Saved to your shortlist' : 'Removed from saved', response.message)
    } else {
      notify.error('Could not update saved properties', response.message)
    }
  }

  const clear = () => {
    setFilters({ ...emptyFilters })
    setPurpose(lockedPurpose || 'all')
    setSearch('')
    setFeaturedOnly(false)
    setPage(1)
  }

  return (
    <div>
      <PageHeader
        title={isBuyer ? 'Discover properties for sale' : isTenant ? 'Discover rental properties' : 'Discover properties'}
        subtitle={
          isBuyer
            ? 'Browse all published sale listings from verified owners across South India.'
            : isTenant
            ? 'Browse all published rental properties available across all owners.'
            : 'Find approved rental and sale listings across South India, then save the ones worth a second look.'
        }
        breadcrumbs={[{ label: isBuyer ? 'Buyer' : isTenant ? 'Tenant' : 'Tenant / Buyer', href: '/user/dashboard' }, { label: 'Discover' }]}
        actions={<Badge tone="info"><Sparkles className="h-3 w-3" /> {properties.length} available {isBuyer ? 'sale' : isTenant ? 'rental' : ''} listings</Badge>}
      />

      <div className="card p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          {lockedPurpose ? (
            <div className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent-soft px-3.5 py-2 text-[11px] font-semibold text-accent">
              {isBuyer ? 'For Sale Only' : 'For Rent Only'}
            </div>
          ) : (
            <div className="flex shrink-0 rounded-xl bg-surface2 p-1">
              {[{ value: 'all', label: 'All' }, { value: 'Rent', label: 'Rent' }, { value: 'Sale', label: 'Buy' }].map((item) => (
                <button key={item.value} type="button" onClick={() => setPurpose(item.value)} className={`rounded-lg px-4 py-2 text-[11.5px] font-semibold transition ${purpose === item.value ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'}`}>{item.label}</button>
              ))}
            </div>
          )}
          <SearchBar value={search} onChange={setSearch} placeholder="Search locality, landmark, BHK or property type…" className="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setFeaturedOnly((value) => !value)} className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[10.5px] font-semibold transition ${featuredOnly ? 'border-amber-300 bg-warning-soft text-warning' : 'border-line text-muted hover:text-ink'}`}>
              <Sparkles className="h-3.5 w-3.5" /> Featured
            </button>
            <button type="button" onClick={() => setMobileFilters((value) => !value)} className="btn-secondary h-9 px-3 text-[10.5px] lg:hidden" aria-expanded={mobileFilters}>
              <SlidersHorizontal className="h-3.5 w-3.5" /> Filters {activeCount ? <span className="rounded-full bg-accent px-1.5 text-[8px] text-white">{activeCount}</span> : null}
            </button>
            <select aria-label="Sort properties" value={sort} onChange={(event) => setSort(event.target.value)} className="input h-9 w-auto min-w-[140px] py-1.5 text-[10.5px]">
              <option value="newest">Newest first</option>
              <option value="price-low">Price low–high</option>
              <option value="price-high">Price high–low</option>
              <option value="area">Largest area</option>
              <option value="popular">Most viewed</option>
            </select>
          </div>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
          <span className="text-[9.5px] text-muted">Quick locations:</span>
          {cities.slice(0, 5).map((city) => (
            <button key={city} type="button" onClick={() => setFilters((current) => ({ ...current, city: current.city === city ? 'all' : city }))} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] ${filters.city === city ? 'border-accent/20 bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink'}`}><MapPin className="h-2.5 w-2.5" /> {city}</button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid gap-5 lg:grid-cols-[245px_1fr]">
        <aside className={`${mobileFilters ? 'block' : 'hidden'} lg:block`}>
          <div className="card p-4 lg:sticky lg:top-[88px]">
            <PropertyFilter value={filters} onChange={setFilters} onClear={clear} cities={cities} districts={districts} roleMode={isBuyer ? 'buyer' : isTenant ? 'tenant' : 'public'} activeCount={activeCount} />
            <div className="mt-3 rounded-lg bg-surface2 p-2.5">
              <p className="text-[9px] font-semibold text-ink">Saved favourites</p>
              <p className="mt-1 text-[8.5px] leading-relaxed text-muted">{savedIds.length} saved. Use the heart on any property card.</p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[10.5px] text-muted"><span className="font-semibold text-ink">{loading ? '…' : properties.length}</span> available properties</p>
            {activeCount > 0 ? <button type="button" onClick={clear} className="text-[10px] font-semibold text-accent hover:underline">Clear {activeCount} filter{activeCount > 1 ? 's' : ''}</button> : null}
          </div>
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <CardSkeleton key={index} />)}</div>
          ) : properties.length ? (
            <>
              <PropertyGrid properties={paginated} hrefFor={(property) => `/user/properties/${property.id}`} savedIds={savedIds} onSave={handleSave} />
              <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
                <Pagination page={page} pageSize={pageSize} total={properties.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="properties" />
              </div>
            </>
          ) : (
            <div className="card"><EmptyState icon={Compass} title="No properties match your search" description="Try a broader location, adjust the price range or clear the filters. Only approved listings are shown." action={<Button onClick={clear} variant="secondary">Clear all filters</Button>} /></div>
          )}
        </div>
      </div>
    </div>
  )
}
