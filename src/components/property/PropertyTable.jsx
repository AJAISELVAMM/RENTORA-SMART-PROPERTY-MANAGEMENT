import { Eye, MapPin, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { priceShort, formatDate } from '../../utils/format'
import { formatLandArea, isEmptyLand } from '../../utils/land'
import Badge, { StatusBadge } from '../common/Badge'
import Tooltip from '../common/Tooltip'

export default function PropertyTable({ properties = [], onView, onEdit, onDelete, showApproval = false, showOwner = false }) {
  return (
    <div className="table-shell">
      <table className="data-table">
        <thead>
          <tr>
            <th>Property</th>
            {showOwner ? <th>Owner</th> : null}
            <th>Type</th>
            <th>Purpose</th>
            <th>Price</th>
            <th>Status</th>
            {showApproval ? <th>Approval</th> : null}
            <th>Updated</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {properties.map((property) => (
            <tr key={property.id}>
              <td>
                <div className="flex min-w-[230px] items-center gap-3">
                  <img
                    src={property.coverImage || property.images?.[0]?.url}
                    alt=""
                    loading="lazy"
                    className="h-11 w-14 shrink-0 rounded-lg object-cover"
                    onError={(event) => {
                      event.currentTarget.src = '/images/apartment-2.jpg'
                    }}
                  />
                  <div className="min-w-0">
                    <p className="max-w-[220px] truncate font-semibold text-ink">{property.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                      <MapPin className="h-3 w-3" /> {property.location?.city} · {formatLandArea(property)}
                    </p>
                  </div>
                </div>
              </td>
              {showOwner ? (
                <td>
                  <span className="text-[12px] font-medium text-ink">{property.owner?.name || '—'}</span>
                  <span className="mt-0.5 block text-[10.5px] text-muted">{property.owner?.verified ? 'Verified' : 'Unverified'}</span>
                </td>
              ) : null}
              <td>{isEmptyLand(property) && property.landType ? `${property.category} (${property.landType})` : property.category}</td>
              <td>
                <Badge tone={property.purpose === 'Rent' ? 'info' : 'neutral'}>{property.purpose}</Badge>
              </td>
              <td className="font-semibold text-ink">{priceShort(property)}</td>
              <td>
                <StatusBadge status={property.status} />
              </td>
              {showApproval ? (
                <td>
                  <StatusBadge status={property.approvalStatus} />
                </td>
              ) : null}
              <td className="whitespace-nowrap text-muted">{formatDate(property.updatedAt)}</td>
              <td>
                <div className="flex items-center justify-end gap-0.5">
                  <Tooltip label="View property">
                    <button type="button" onClick={() => onView?.(property)} className="btn-icon h-8 w-8" aria-label={`View ${property.title}`}>
                      <Eye className="h-4 w-4" />
                    </button>
                  </Tooltip>
                  {onEdit ? (
                    <Tooltip label="Edit property">
                      <button type="button" onClick={() => onEdit(property)} className="btn-icon h-8 w-8" aria-label={`Edit ${property.title}`}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  ) : null}
                  {onDelete ? (
                    <Tooltip label="Delete property">
                      <button
                        type="button"
                        onClick={() => onDelete(property)}
                        className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft hover:text-danger"
                        aria-label={`Delete ${property.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>
                  ) : null}
                  {!onView && !onEdit && !onDelete ? <MoreHorizontal className="h-4 w-4 text-muted" /> : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
