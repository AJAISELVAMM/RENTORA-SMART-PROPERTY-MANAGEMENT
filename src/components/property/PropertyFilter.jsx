import { useEffect, useState } from 'react'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import Button from '../common/Button'
import LocationAutocomplete from '../common/LocationAutocomplete'
import { propertyCategories, propertyTypes, furnishingOptions, landTypeOptions, EMPTY_LAND_CATEGORY } from '../../data/mock/properties'

const emptyFilters = {
  city: 'all',
  district: 'all',
  locality: '',
  locationQuery: '',
  category: 'all',
  type: 'all',
  landType: 'all',
  bhk: 'all',
  furnishing: 'all',
  minPrice: '',
  maxPrice: '',
  minArea: '',
}

export default function PropertyFilter({
  value = emptyFilters,
  onChange,
  onClear,
  cities = [],
  districts = [],
  activeCount = 0,
  roleMode = 'public',
  className = '',
}) {
  const [draft, setDraft] = useState({ ...emptyFilters, ...value })

  useEffect(() => {
    setDraft({ ...emptyFilters, ...value })
  }, [value])

  const update = (key, next) => {
    const nextDraft = { ...draft, [key]: next }
    if (key === 'category') {
      if (next === EMPTY_LAND_CATEGORY) {
        nextDraft.type = 'all'
        nextDraft.bhk = 'all'
        nextDraft.furnishing = 'all'
      } else {
        nextDraft.landType = 'all'
      }
    }
    setDraft(nextDraft)
    if (!['minPrice', 'maxPrice', 'minArea', 'locality'].includes(key)) onChange?.(nextDraft)
  }

  const reset = () => {
    setDraft(emptyFilters)
    onClear?.()
  }

  return (
    <div className={className}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
          <SlidersHorizontal className="h-4 w-4 text-accent" /> Filters
          {activeCount > 0 ? (
            <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">{activeCount}</span>
          ) : null}
        </h2>
        <button type="button" onClick={reset} className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink">
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <LocationAutocomplete
            label="Area / Landmark search"
            value={draft.locationQuery || ''}
            placeholder="Area, landmark or pincode…"
            onChange={(val) => {
              const nextDraft = { ...draft, locationQuery: val }
              setDraft(nextDraft)
              onChange?.(nextDraft)
            }}
            onSelect={(loc) => {
              const term = loc.locality || loc.city || loc.address || loc.pincode || loc.displayName
              const nextDraft = {
                ...draft,
                locationQuery: term,
                ...(loc.city && cities.some((c) => c.toLowerCase() === loc.city.toLowerCase())
                  ? { city: cities.find((c) => c.toLowerCase() === loc.city.toLowerCase()) }
                  : {}),
              }
              setDraft(nextDraft)
              onChange?.(nextDraft)
            }}
          />
        </div>

        <div>
          <label className="label" htmlFor="filter-city">City</label>
          <select id="filter-city" className="input h-10 text-xs" value={draft.city} onChange={(event) => update('city', event.target.value)}>
            <option value="all">All cities</option>
            {cities.map((city) => <option key={city} value={city}>{city}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="label" htmlFor="filter-district">District</label>
            <select id="filter-district" className="input h-10 text-xs" value={draft.district || 'all'} onChange={(event) => update('district', event.target.value)}>
              <option value="all">All districts</option>
              {districts.map((district) => <option key={district} value={district}>{district}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-locality">Locality</label>
            <input
              id="filter-locality"
              type="text"
              placeholder="Any locality"
              className="input h-10 text-xs"
              value={draft.locality || ''}
              onChange={(event) => {
                const nextDraft = { ...draft, locality: event.target.value }
                setDraft(nextDraft)
                onChange?.(nextDraft)
              }}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="filter-category">Category</label>
          <select id="filter-category" className="input h-10 text-xs" value={draft.category} onChange={(event) => update('category', event.target.value)}>
            <option value="all">All categories</option>
            {propertyCategories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
          </select>
        </div>

        {draft.category === EMPTY_LAND_CATEGORY ? (
          <div>
            <label className="label" htmlFor="filter-land-type">Land type</label>
            <select id="filter-land-type" className="input h-10 text-xs" value={draft.landType || 'all'} onChange={(event) => update('landType', event.target.value)}>
              <option value="all">All land types</option>
              {landTypeOptions.map((landType) => <option key={landType} value={landType}>{landType}</option>)}
            </select>
          </div>
        ) : (
          <>
            <div>
              <label className="label" htmlFor="filter-type">Property type</label>
              <select id="filter-type" className="input h-10 text-xs" value={draft.type} onChange={(event) => update('type', event.target.value)}>
                <option value="all">All types</option>
                {propertyTypes.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label" htmlFor="filter-bhk">BHK</label>
                <select id="filter-bhk" className="input h-10 text-xs" value={draft.bhk} onChange={(event) => update('bhk', event.target.value)}>
                  <option value="all">Any</option>
                  {['1 BHK', '2 BHK', '3 BHK', '4 BHK', '5+ BHK'].map((bhk) => <option key={bhk} value={bhk}>{bhk}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="filter-furnishing">Furnishing</label>
                <select id="filter-furnishing" className="input h-10 text-xs" value={draft.furnishing} onChange={(event) => update('furnishing', event.target.value)}>
                  <option value="all">Any</option>
                  {furnishingOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </div>
            </div>
          </>
        )}

        <fieldset>
          <legend className="label">{roleMode === 'tenant' ? 'Monthly rent (₹)' : 'Budget (₹)'}</legend>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              inputMode="numeric"
              placeholder="Min"
              aria-label="Minimum price"
              className="input h-10 text-xs"
              value={draft.minPrice}
              onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })}
            />
            <input
              type="number"
              inputMode="numeric"
              placeholder="Max"
              aria-label="Maximum price"
              className="input h-10 text-xs"
              value={draft.maxPrice}
              onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })}
            />
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="filter-area">Minimum area (sq.ft)</label>
          <input
            id="filter-area"
            type="number"
            inputMode="numeric"
            placeholder="Any"
            className="input h-10 text-xs"
            value={draft.minArea}
            onChange={(event) => setDraft({ ...draft, minArea: event.target.value })}
          />
        </div>

        <Button variant="primary" className="w-full" onClick={() => onChange?.(draft)}>
          Apply filters
        </Button>
        <p className="text-center text-[10px] leading-relaxed text-muted">
          Filters apply to approved listings only in public discovery.
        </p>
      </div>
    </div>
  )
}

export { emptyFilters }
