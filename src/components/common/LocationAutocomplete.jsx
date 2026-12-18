import { useEffect, useId, useRef, useState } from 'react'
import { Loader2, MapPin, X } from 'lucide-react'
import apiClient from '../../services/http'
import { useDebouncedValue } from '../../hooks'

function extractPlaceParts(item) {
  const addr = item && typeof item.address === 'object' ? item.address : {}
  const locality = addr.suburb || addr.neighbourhood || addr.quarter || addr.village || addr.town || ''
  const city = addr.city || addr.town || addr.village || addr.state_district || addr.county || ''
  const street = [addr.house_number, addr.road].filter(Boolean).join(' ')
  const landmark = (typeof item?.name === 'string' && item.name) || addr.amenity || locality || street || city || ''
  const district = addr.state_district || addr.county || ''
  const state = addr.state || ''
  const country = addr.country || 'India'
  const pincode = addr.postcode || ''
  const line =
    street ||
    [landmark, locality, city].filter((part, idx, arr) => part && arr.indexOf(part) === idx).join(', ') ||
    item?.display_name ||
    ''
  return {
    displayName: item?.display_name || line,
    address: line,
    locality,
    city,
    district,
    state,
    country,
    pincode,
    landmark,
    lat: item?.lat != null ? Number(item.lat) : undefined,
    lng: item?.lon != null ? Number(item.lon) : item?.lng != null ? Number(item.lng) : undefined,
  }
}

export default function LocationAutocomplete({
  label,
  value = '',
  onChange,
  onSelect,
  placeholder = 'Search city, area, street, landmark or pincode…',
  hint,
  error,
  required = false,
  className = '',
  id,
}) {
  const generatedId = useId()
  const inputId = id || generatedId
  const containerRef = useRef(null)
  const skipSearchRef = useRef(false)
  const lastEmittedRef = useRef(value || '')

  const [query, setQuery] = useState(value || '')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [results, setResults] = useState([])
  const [activeIndex, setActiveIndex] = useState(-1)

  const debounced = useDebouncedValue(query, 300)

  useEffect(() => {
    const incoming = value || ''
    if (incoming !== lastEmittedRef.current && incoming !== query) {
      skipSearchRef.current = true
      lastEmittedRef.current = incoming
      setQuery(incoming)
    }
  }, [value, query])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!open) return
    if (skipSearchRef.current) {
      skipSearchRef.current = false
      return
    }
    const trimmed = debounced.trim()
    if (trimmed.length < 3) {
      setResults([])
      setFetchError('')
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setFetchError('')
    apiClient
      .get('/locations/geocode', { params: { q: trimmed } })
      .then((res) => {
        if (cancelled) return
        const items = Array.isArray(res?.data) ? res.data : []
        setResults(items)
        setActiveIndex(items.length ? 0 : -1)
      })
      .catch((err) => {
        if (cancelled) return
        setResults([])
        setFetchError(err?.message || 'Unable to fetch location suggestions.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [debounced, open])

  const chooseItem = (item) => {
    const parts = extractPlaceParts(item)
    skipSearchRef.current = true
    lastEmittedRef.current = parts.displayName
    setQuery(parts.displayName)
    setOpen(false)
    setResults([])
    onChange?.(parts.displayName)
    onSelect?.(parts)
  }

  const handleKeyDown = (event) => {
    if (!open || !results.length) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((idx) => (idx + 1) % results.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((idx) => (idx - 1 + results.length) % results.length)
    } else if (event.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault()
      chooseItem(results[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  const showDropdown = open && query.trim().length >= 3

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label ? (
        <label htmlFor={inputId} className="label">
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={showDropdown}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onChange={(event) => {
            skipSearchRef.current = false
            const next = event.target.value
            lastEmittedRef.current = next
            setQuery(next)
            setOpen(true)
            onChange?.(next)
          }}
          className={`input pl-10 pr-9 ${error ? 'input-error' : ''}`}
        />
        {loading ? (
          <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-accent" />
        ) : query ? (
          <button
            type="button"
            aria-label="Clear location"
            onClick={() => {
              skipSearchRef.current = true
              lastEmittedRef.current = ''
              setQuery('')
              setResults([])
              setOpen(false)
              onChange?.('')
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {showDropdown ? (
        <div
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-xl"
        >
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-2.5 text-[11px] text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" /> Searching matching locations…
            </div>
          ) : fetchError ? (
            <div className="px-3 py-2.5 text-[11px] text-danger">{fetchError}</div>
          ) : results.length ? (
            results.map((item, idx) => {
              const parts = extractPlaceParts(item)
              return (
                <button
                  key={`${item.place_id || idx}-${item.lat}-${item.lon}`}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIndex}
                  onMouseDown={(event) => {
                    event.preventDefault()
                    chooseItem(item)
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] transition ${
                    idx === activeIndex ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-surface2'
                  }`}
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">
                      {parts.landmark || parts.locality || parts.city || parts.displayName}
                    </p>
                    <p className="truncate text-[9.5px] text-muted">{parts.displayName}</p>
                  </div>
                </button>
              )
            })
          ) : (
            <div className="px-3 py-2.5 text-[11px] text-muted">
              No matching addresses found. Try a street, landmark, city, or 6-digit pincode.
            </div>
          )}
        </div>
      ) : null}

      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[10px] text-muted">{hint}</p>
      ) : null}
    </div>
  )
}
