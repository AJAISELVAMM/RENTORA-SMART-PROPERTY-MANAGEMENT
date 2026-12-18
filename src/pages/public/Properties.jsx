import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Building2, Grid2X2, List, MapPin, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { getCities, getDistricts, listProperties } from '../../services/propertyService'
import PropertyGrid from '../../components/property/PropertyGrid'
import PropertyFilter, { emptyFilters } from '../../components/property/PropertyFilter'
import SearchBar from '../../components/common/SearchBar'
import Pagination from '../../components/common/Pagination'
import Button from '../../components/common/Button'
import { CardSkeleton } from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { useDebouncedValue, usePageTitle } from '../../hooks'

const cityOptions = ['Chennai', 'Coimbatore', 'Bengaluru', 'Mysuru', 'Erode', 'Tiruppur']

export default function Properties() {
  usePageTitle('Discover properties')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') || '')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [purpose, setPurpose] = useState(params.get('purpose') || 'all')
  const [sort, setSort] = useState('newest')
  const [filters, setFilters] = useState({
    ...emptyFilters,
    city: params.get('city') || 'all',
    category: params.get('category') || 'all',
  })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)
  const [items, setItems] = useState([])
  const [cities, setCities] = useState(cityOptions)
  const [districts, setDistricts] = useState([])
  const [loading, setLoading] = useState(true)
  const [mobileFilters, setMobileFilters] = useState(false)

  useEffect(() => {
    getCities('all').then((res) => {
      if (res?.success && Array.isArray(res.data)) {
        setCities([...new Set([...cityOptions, ...res.data])].sort())
      }
    })
    getDistricts('all').then((res) => {
      if (res?.success && Array.isArray(res.data)) {
        setDistricts(res.data)
      }
    })
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    listProperties({
      publicOnly: true,
      purpose,
      search: debouncedSearch,
      sort,
      ...filters,
    })
      .then((response) => {
        if (active && response.success) setItems(response.data)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [purpose, debouncedSearch, sort, filters])

  useEffect(() => {
    setPage(1)
  }, [purpose, debouncedSearch, sort, filters, pageSize])

  useEffect(() => {
    const next = new URLSearchParams()
    if (purpose !== 'all') next.set('purpose', purpose)
    if (filters.city !== 'all') next.set('city', filters.city)
    if (filters.category !== 'all') next.set('category', filters.category)
    if (search) next.set('q', search)
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purpose, filters.city, filters.category, search])

  const paginated = useMemo(
    () => items.slice((page - 1) * pageSize, page * pageSize),
    [items, page, pageSize],
  )

  const activeFilterCount = useMemo(
    () =>
      ['city', 'district', 'locality', 'category', 'type', 'landType', 'bhk', 'furnishing', 'minPrice', 'maxPrice', 'minArea'].filter(
        (key) => filters[key] && filters[key] !== 'all',
      ).length,
    [filters],
  )

  const clearFilters = () => {
    setFilters({ ...emptyFilters })
    setSearch('')
    setPurpose('all')
  }

  return (
    <div className="bg-app">
      <div className="border-b border-line bg-surface">
        <div className="container-page py-8 sm:py-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">Discover properties</p>
              <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-[30px]">Find the right space.</h1>
              <p className="mt-1.5 max-w-xl text-[12px] leading-relaxed text-muted">
                Browse approved rental and sale listings across South India with verified locations and structured enquiries.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-app px-3 py-2 text-[10.5px] text-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-success" /> Verified listing review workflow
            </div>
          </div>
        </div>
      </div>

      <div className="container-page py-6 sm:py-8">
        <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center">
          <div className="flex shrink-0 rounded-xl bg-surface2 p-1">
            {[
              { value: 'all', label: 'All' },
              { value: 'Rent', label: 'Rent' },
              { value: 'Sale', label: 'Buy' },
            ].map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setPurpose(tab.value)}
                className={`rounded-lg px-3.5 py-2 text-[11.5px] font-semibold transition ${
                  purpose === tab.value ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <SearchBar value={search} onChange={setSearch} placeholder="Search by locality, landmark or property type…" className="flex-1" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFilters((value) => !value)}
              className="btn-secondary h-10 px-3 lg:hidden"
              aria-expanded={mobileFilters}
            >
              <SlidersHorizontal className="h-4 w-4" /> Filters
              {activeFilterCount ? <span className="rounded-full bg-accent px-1.5 text-[9px] text-white">{activeFilterCount}</span> : null}
            </button>
            <select aria-label="Sort properties" value={sort} onChange={(event) => setSort(event.target.value)} className="input h-10 w-auto min-w-[145px] text-[11.5px]">
              <option value="newest">Newest listings</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="area">Largest area</option>
              <option value="popular">Most viewed</option>
            </select>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-medium text-muted">Popular:</span>
          {cityOptions.slice(0, 4).map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => setFilters((current) => ({ ...current, city: current.city === city ? 'all' : city }))}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium transition ${
                filters.city === city ? 'border-accent/20 bg-accent-soft text-accent' : 'border-line bg-surface text-muted hover:border-accent/30 hover:text-ink'
              }`}
            >
              <MapPin className="h-2.5 w-2.5" /> {city}
            </button>
          ))}
        </div>

        <div className="grid gap-5 lg:grid-cols-[252px_1fr]">
          <aside className={`${mobileFilters ? 'block' : 'hidden'} lg:block`}>
            <div className="lg:sticky lg:top-[88px]">
              <div className="card p-4">
                <PropertyFilter
                  value={filters}
                  onChange={setFilters}
                  onClear={() => setFilters({ ...emptyFilters })}
                  cities={cities}
                  districts={districts}
                  activeCount={activeFilterCount}
                />
              </div>
              <div className="mt-3 rounded-xl border border-accent/15 bg-accent-soft/60 p-3">
                <p className="text-[10.5px] font-semibold text-ink">Need help shortlisting?</p>
                <p className="mt-1 text-[9.5px] leading-relaxed text-muted">Create a free buyer account to save properties and schedule visits.</p>
                <Link to="/register?role=buyer" className="mt-2 inline-flex text-[10px] font-semibold text-accent hover:underline">Create account →</Link>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted">
                <span className="font-semibold text-ink">{loading ? '…' : items.length}</span> available properties found
              </p>
              <div className="hidden items-center gap-1 text-[10px] text-muted sm:flex"><Grid2X2 className="h-3.5 w-3.5" /> Grid view</div>
            </div>
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => <CardSkeleton key={index} />)}
              </div>
            ) : items.length ? (
              <>
                <PropertyGrid
                  properties={paginated}
                  hrefFor={(property) => `/properties/${property.id}`}
                  columns={3}
                />
                <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
                  <Pagination
                    page={page}
                    pageSize={pageSize}
                    total={items.length}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    label="properties"
                  />
                </div>
              </>
            ) : (
              <div className="card">
                <EmptyState
                  icon={Building2}
                  title="No matching properties"
                  description="Try clearing a filter, searching a different locality, or exploring both rent and buy listings."
                  action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
