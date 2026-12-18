import { Building2 } from 'lucide-react'
import PropertyCard from './PropertyCard'
import EmptyState from '../common/EmptyState'

export default function PropertyGrid({ properties = [], hrefFor, savedIds = [], onSave, showStatus = false, action, columns = 3 }) {
  if (!properties.length) {
    return (
      <div className="card">
        <EmptyState
          icon={Building2}
          title="No properties found"
          description="Try changing your search or filters to see more listings."
          action={action}
        />
      </div>
    )
  }
  const cols =
    columns === 4
      ? 'sm:grid-cols-2 xl:grid-cols-4'
      : columns === 2
        ? 'sm:grid-cols-2'
        : 'sm:grid-cols-2 xl:grid-cols-3'
  return (
    <div className={`grid grid-cols-1 gap-4 ${cols}`}>
      {properties.map((property) => (
        <PropertyCard
          key={property.id}
          property={property}
          href={hrefFor ? hrefFor(property) : `/user/properties/${property.id}`}
          saved={savedIds.includes(property.id)}
          onSave={onSave}
          showStatus={showStatus}
        />
      ))}
    </div>
  )
}
