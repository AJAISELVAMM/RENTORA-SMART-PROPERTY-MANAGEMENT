import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useEffect } from 'react'
import { ExternalLink, MapPin } from 'lucide-react'

export const propertyMarkerIcon = L.divIcon({
  className: 'bg-transparent',
  html: '<div class="map-pin"><span>⌂</span></div>',
  iconSize: [34, 34],
  iconAnchor: [17, 34],
  popupAnchor: [0, -30],
})

function Recenter({ lat, lng, zoom = 14 }) {
  const map = useMap()
  useEffect(() => {
    if (Number.isFinite(lat) && Number.isFinite(lng)) map.setView([lat, lng], zoom)
  }, [lat, lng, zoom, map])
  return null
}

export default function PropertyMap({ lat, lng, title, address, height = 'h-[300px]', className = '' }) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
    return (
      <div className={`flex ${height} flex-col items-center justify-center rounded-xl border border-line bg-surface2 text-muted`}>
        <MapPin className="h-6 w-6" />
        <p className="mt-2 text-sm">Location coordinates not set</p>
      </div>
    )
  }
  const position = [Number(lat), Number(lng)]
  return (
    <div className={`overflow-hidden rounded-xl border border-line ${height} ${className}`}>
      <MapContainer center={position} zoom={14} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Marker position={position} icon={propertyMarkerIcon}>
          <Popup>
            <div className="min-w-[160px] p-0.5">
              <p className="font-semibold text-slate-900">{title}</p>
              <p className="mt-0.5 text-xs text-slate-600">{address}</p>
            </div>
          </Popup>
        </Marker>
        <Recenter lat={Number(lat)} lng={Number(lng)} />
      </MapContainer>
      <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-3 py-2">
        <p className="text-[10.5px] text-muted">Map data © OpenStreetMap contributors</p>
        <a
          href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-accent hover:underline"
        >
          Open map <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  )
}
