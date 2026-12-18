import { useEffect, useState } from 'react'
import { resolveMediaUrl } from '../../services/apiConfig'
import { fetchAuthorizedBlobUrl } from '../../services/http'

function isProtectedApiUrl(src) {
  if (!src || typeof src !== 'string') return false
  return src.startsWith('/api/v1/') || src.startsWith('/payments/') || src.startsWith('/maintenance/') || src.startsWith('/documents/') || src.startsWith('/purchases/') || src.startsWith('/agreements/')
}

export default function AuthorizedImage({ src, alt = '', fallbackSrc = '', className = '', ...props }) {
  const [resolvedSrc, setResolvedSrc] = useState(() => (isProtectedApiUrl(src) ? '' : resolveMediaUrl(src) || fallbackSrc))

  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!src) {
      setResolvedSrc(fallbackSrc || '')
      return undefined
    }
    if (!isProtectedApiUrl(src)) {
      setResolvedSrc(resolveMediaUrl(src) || fallbackSrc || '')
      return undefined
    }
    fetchAuthorizedBlobUrl(src)
      .then((url) => {
        if (!active) {
          if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
          return
        }
        if (url && url.startsWith('blob:')) objectUrl = url
        setResolvedSrc(url || fallbackSrc || '')
      })
      .catch(() => {
        if (active) setResolvedSrc(fallbackSrc || '')
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src, fallbackSrc])

  if (!resolvedSrc) return null
  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      onError={(event) => {
        if (fallbackSrc && event.currentTarget.src !== fallbackSrc) {
          event.currentTarget.src = fallbackSrc
        }
      }}
      {...props}
    />
  )
}
