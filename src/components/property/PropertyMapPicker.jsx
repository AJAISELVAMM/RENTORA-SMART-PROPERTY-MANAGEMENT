import { useEffect, useRef, useState } from 'react'
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { LocateFixed, MapPin, Search, Loader2, AlertCircle } from 'lucide-react'
import Button from '../common/Button'
import { propertyMarkerIcon } from './PropertyMap'
import { notify } from '../common/Toast'

function MapEvents({ onPick }) {
  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng)
    },
  })
  return null
}

function highlightMatch(value, query) {
  const index = value.toLowerCase().indexOf(query.trim().toLowerCase())
  if (index < 0 || !query.trim()) return value

  return (
    <>
      {value.slice(0, index)}
      <mark className="rounded bg-accent-soft text-ink">{value.slice(index, index + query.trim().length)}</mark>
      {value.slice(index + query.trim().length)}
    </>
  )
}

function validPostcode(value) {
  const postcode = String(value || '').trim()
  return /^\d{6}$/.test(postcode) ? postcode : ''
}

function MapController({ lat, lng, zoom = 14 }) {
  const map = useMap()
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      map.flyTo([lat, lng], zoom, { duration: 0.6 })
    }
  }, [lat, lng, zoom, map])
  return null
}

export default function PropertyMapPicker({ value = {}, onChange, onPlaceSelect }) {
  const lat = Number(value.lat) || 13.0827
  const lng = Number(value.lng) || 80.2707
  const [accuracy, setAccuracy] = useState(null)
  const [locating, setLocating] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [postcodeMessage, setPostcodeMessage] = useState('')
  const [activeIndex, setActiveIndex] = useState(-1)
  const [open, setOpen] = useState(false)
  const [resolvingPostcode, setResolvingPostcode] = useState(false)
  const searchRef = useRef(null)
  const selectedQuery = useRef('')
  const reverseController = useRef(null)

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchRef.current && !searchRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('touchstart', handleOutsideClick)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('touchstart', handleOutsideClick)
      reverseController.current?.abort()
    }
  }, [])

  useEffect(() => {
    const searchQuery = query.trim()
    setResults([])
    setActiveIndex(-1)
    setSearchError('')
    setPostcodeMessage('')
    if (!open || searchQuery.length < 3 || searchQuery === selectedQuery.current) {
      setSearching(false)
      return undefined
    }

    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      setSearching(true)
      try {
        const response = await fetch(`/api/v1/locations/geocode?q=${encodeURIComponent(searchQuery)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        if (!response.ok) throw new Error('Location search is temporarily unavailable.')
        const payload = await response.json()
        if (!Array.isArray(payload.data)) throw new Error('Location search returned an invalid response.')
        setResults(payload.data)
        if (!payload.data.length) setSearchError('No matching locations were found.')
      } catch (error) {
        if (error.name !== 'AbortError') {
          setSearchError(error.message || 'Location search could not connect. Please try again.')
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 450)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, open])

  const pick = (nextLat, nextLng) => {
    onChange?.({ lat: Number(nextLat.toFixed(6)), lng: Number(nextLng.toFixed(6)) })
    setAccuracy(null)
  }

  const locate = () => {
    if (!navigator.geolocation) {
      notify.error('Location not supported', 'This browser does not provide geolocation. You can place the marker manually.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy: finalAccuracy } = position.coords
        pick(latitude, longitude)
        setAccuracy(finalAccuracy)
        setLocating(false)
        notify.success(
          'Location captured',
          `Browser accuracy is approximately ${Math.round(finalAccuracy)} metres. Drag the marker to correct it if needed.`,
        )
      },
      (error) => {
        setLocating(false)
        const message =
          error.code === 1
            ? 'Location permission was denied. Enter an address or place the marker manually.'
            : 'Your current location could not be determined. Move the marker manually.'
        notify.error('Location unavailable', message)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  }

  const chooseResult = async (result) => {
    reverseController.current?.abort()
    const nextLat = Number(result.lat)
    const nextLng = Number(result.lon)
    pick(nextLat, nextLng)
    const address = result.address || {}
    const place = {
      address: result.display_name || '',
      fullAddress: result.display_name || '',
      locality: address.suburb || address.neighbourhood || address.quarter || address.residential || address.hamlet || '',
      city: address.city || address.town || address.village || address.municipality || address.city_district || address.county || '',
      district: address.state_district || address.county || address.city_district || '',
      state: address.state || '',
      country: address.country || '',
      pincode: validPostcode(address.postcode),
      landmark: '',
    }
    onPlaceSelect?.(place)
    setResults([])
    setActiveIndex(-1)
    setOpen(false)
    setQuery(result.display_name || query)
    selectedQuery.current = result.display_name || query
    setSearchError('')
    setPostcodeMessage('')
    notify.success('Location selected', 'Review the marker and address fields before saving.')

    if (!place.pincode) {
      const controller = new AbortController()
      reverseController.current = controller
      setResolvingPostcode(true)
      try {
        const response = await fetch(
          `/api/v1/locations/reverse-geocode?lat=${encodeURIComponent(nextLat)}&lon=${encodeURIComponent(nextLng)}`,
          { signal: controller.signal, headers: { Accept: 'application/json' } },
        )
        if (!response.ok) throw new Error('The postcode could not be verified.')
        const payload = await response.json()
        const postcode = validPostcode(payload.data?.address?.postcode)
        if (postcode) {
          onPlaceSelect?.({ ...place, pincode: postcode })
        } else {
          setPostcodeMessage('No verified postcode was found. Enter the pincode manually.')
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          setPostcodeMessage('The postcode could not be verified. Enter the pincode manually.')
        }
      } finally {
        if (!controller.signal.aborted) setResolvingPostcode(false)
      }
    }
  }

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown' && results.length) {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % results.length)
    } else if (event.key === 'ArrowUp' && results.length) {
      event.preventDefault()
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (results.length && activeIndex >= 0) chooseResult(results[activeIndex])
    } else if (event.key === 'Escape') {
      setOpen(false)
      setActiveIndex(-1)
    }
  }

  return (
    <div className="rounded-xl border border-line bg-surface2/50 p-3">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1" ref={searchRef}>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              reverseController.current?.abort()
              setResolvingPostcode(false)
              selectedQuery.current = ''
              setQuery(event.target.value)
              setOpen(true)
            }}
            placeholder="Search an address or landmark in India"
            className="input h-10 bg-surface pl-9 text-xs"
            aria-label="Search property location"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open && results.length > 0}
            aria-controls="property-location-suggestions"
            aria-activedescendant={activeIndex >= 0 ? `location-suggestion-${results[activeIndex]?.place_id}` : undefined}
            onFocus={() => setOpen(true)}
            onKeyDown={handleSearchKeyDown}
          />
          {searching || resolvingPostcode ? (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-accent" aria-label="Searching locations" />
          ) : null}
          {open && query.trim().length >= 3 && results.length ? (
            <div
              id="property-location-suggestions"
              role="listbox"
              aria-label="Location suggestions"
              className="absolute inset-x-0 top-full z-[500] mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-surface shadow-lg"
            >
              {results.map((result, index) => (
                <button
                  id={`location-suggestion-${result.place_id}`}
                  key={result.place_id}
                  type="button"
                  role="option"
                  aria-selected={activeIndex === index}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => chooseResult(result)}
                  className={`flex w-full items-start gap-2 border-b border-line/60 px-3 py-2.5 text-left text-[11px] leading-relaxed last:border-0 ${
                    activeIndex === index ? 'bg-accent-soft' : 'hover:bg-surface2'
                  }`}
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="line-clamp-2 text-ink">{highlightMatch(result.display_name || '', query)}</span>
                </button>
              ))}
            </div>
          ) : null}
          {open && query.trim().length >= 3 && !searching && !results.length && !searchError ? (
            <div className="absolute inset-x-0 top-full z-[500] mt-1 rounded-lg border border-line bg-surface px-3 py-2.5 text-[11px] text-muted shadow-lg">
              No matching locations were found.
            </div>
          ) : null}
          {open && query.trim().length < 3 ? (
            <div className="absolute inset-x-0 top-full z-[500] mt-1 rounded-lg border border-line bg-surface px-3 py-2.5 text-[11px] text-muted shadow-lg">
              Type at least 3 characters to search.
            </div>
          ) : null}
          {open && searchError ? (
            <p className="absolute inset-x-0 top-full z-[500] mt-1 flex items-start gap-1.5 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning shadow-lg" role="status">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {searchError}
            </p>
          ) : null}
          {postcodeMessage ? (
            <p className="absolute inset-x-0 top-full z-[500] mt-1 flex items-start gap-1.5 rounded-lg border border-warning/20 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning shadow-lg" role="status">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {postcodeMessage}
            </p>
          ) : null}
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={locate} loading={locating} className="h-10 flex-1 sm:flex-none">
            <LocateFixed className="h-3.5 w-3.5" /> My location
          </Button>
        </div>
      </div>

      <div className="h-[280px] overflow-hidden rounded-xl border border-line bg-slate-200">
        <MapContainer center={[lat, lng]} zoom={14} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Marker
            position={[lat, lng]}
            icon={propertyMarkerIcon}
            draggable
            eventHandlers={{
              dragend(event) {
                pick(event.target.getLatLng().lat, event.target.getLatLng().lng)
              },
            }}
          />
          {accuracy ? <Circle center={[lat, lng]} radius={accuracy} pathOptions={{ color: '#2563eb', fillColor: '#2563eb', fillOpacity: 0.08, weight: 1 }} /> : null}
          <MapEvents onPick={pick} />
          <MapController lat={lat} lng={lng} />
        </MapContainer>
      </div>

      <div className="mt-2.5 flex flex-col justify-between gap-2 text-[10.5px] text-muted sm:flex-row sm:items-center">
        <p>
          Selected: <span className="font-semibold text-ink">{lat.toFixed(5)}, {lng.toFixed(5)}</span>
          {accuracy ? <span className="ml-2 text-warning">± {Math.round(accuracy)} m accuracy</span> : null}
        </p>
        <p>Click the map or drag the pin to correct the location.</p>
      </div>
      <p className="mt-1 text-[10px] leading-relaxed text-muted/80">
        Browser location is approximate and depends on your device. Always verify the pin manually. Map search uses
        OpenStreetMap Nominatim.
      </p>
    </div>
  )
}
