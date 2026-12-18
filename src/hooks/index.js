import { useCallback, useEffect, useRef, useState } from 'react'

export function usePageTitle() {
  useEffect(() => {
    document.title = 'Rentora | Smart Property Management'
  }, [])
}

export function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function useApi(loader, deps = []) {
  const [data, setData] = useState(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    Promise.resolve(loaderRef.current())
      .then((response) => {
        if (!active) return
        if (response?.success === false) {
          setError(response.message || 'Unable to load data.')
          setData(undefined)
        } else {
          setData(response?.data !== undefined ? response.data : response)
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Something went wrong while loading this page.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, refreshKey])

  const reload = useCallback(() => setRefreshKey((value) => value + 1), [])
  return { data, loading, error, reload, setData }
}

export function useClickOutside(callback) {
  const ref = useRef(null)
  useEffect(() => {
    const handler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) callback()
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('touchstart', handler)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [callback])
  return ref
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  )
  useEffect(() => {
    const media = window.matchMedia(query)
    const handler = (event) => setMatches(event.matches)
    setMatches(media.matches)
    media.addEventListener?.('change', handler)
    return () => media.removeEventListener?.('change', handler)
  }, [query])
  return matches
}
