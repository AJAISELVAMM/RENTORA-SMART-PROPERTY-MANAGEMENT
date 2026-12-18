import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  Compass,
  Eye,
  FileSignature,
  FileText,
  Heart,
  Layers3,
  MapPin,
  Maximize2,
  Pencil,
  Plus,
  Route,
  Sofa,
  Sprout,
  Trash2,
  UserRound,
} from 'lucide-react'
import { deleteProperty, getProperty, markPropertyRented, markPropertySold, publishProperty, withdrawProperty } from '../../services/propertyService'
import { listAgreements } from '../../services/agreementService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import PropertyGallery from '../../components/property/PropertyGallery'
import PropertyMap from '../../components/property/PropertyMap'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import LoadingState from '../../components/common/LoadingState'
import ErrorState from '../../components/common/ErrorState'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { notify } from '../../components/common/Toast'
import { formatDate, INR, priceLabel } from '../../utils/format'
import {
  formatLandArea,
  formatYesNo,
  getAgriculturalRows,
  getLandFacilityRows,
  getLandLegalRows,
  getLandOverviewRows,
  isEmptyLand,
} from '../../utils/land'

export default function OwnerPropertyDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [soldOpen, setSoldOpen] = useState(false)
  const [markingSold, setMarkingSold] = useState(false)
  const { data: property, loading, error, reload } = useApi(() => getProperty(id, { includePrivate: true }), [id])
  const { data: agreements = [] } = useApi(() => listAgreements({ propertyId: id, ownerId: user.id }), [id, user.id])
  usePageTitle(property?.title || 'Property details')

  const activeAgreement = useMemo(
    () => agreements.find((item) => ['Active', 'Pending Signatures', 'Pending Tenant Review'].includes(item.status)) || agreements[0],
    [agreements],
  )

  const handleDelete = async () => {
    setDeleting(true)
    const response = await deleteProperty(id)
    setDeleting(false)
    if (response.success) {
      notify.success('Property deleted', response.message)
      navigate('/owner/properties')
    }
  }

  const handleConfirmSold = async () => {
    setMarkingSold(true)
    const response = await markPropertySold(id)
    setMarkingSold(false)
    if (response.success) {
      setSoldOpen(false)
      notify.success('Sale confirmed (SOLD)', 'The property has been permanently marked as SOLD and removed from available buyer listings.')
      reload()
    } else {
      notify.error('Could not mark as sold', response.message)
    }
  }

  const handlePublish = async () => {
    const response = await publishProperty(id)
    if (response.success) {
      notify.success('Property published', 'This listing is now live in Buyer / Tenant search.')
      reload()
    } else {
      notify.error('Could not publish', response.message)
    }
  }

  const handleWithdraw = async () => {
    const response = await withdrawProperty(id)
    if (response.success) {
      notify.success('Property withdrawn', 'This listing has been hidden from public search.')
      reload()
    } else {
      notify.error('Could not withdraw', response.message)
    }
  }

  const handleMarkRented = async () => {
    const response = await markPropertyRented(id)
    if (response.success) {
      notify.success('Marked as RENTED', 'This listing has been removed from available Tenant search.')
      reload()
    } else {
      notify.error('Could not mark as rented', response.message)
    }
  }

  if (loading) return <LoadingState message="Loading property…" />
  if (error || !property) return <ErrorState title="Property unavailable" message={error} onRetry={reload} />
  if (property.ownerId && property.ownerId !== user.id) return <ErrorState title="Access restricted" message="This property does not belong to your portfolio." />
  const isLand = isEmptyLand(property)

  return (
    <div>
      <PageHeader
        title={property.title}
        subtitle={`${property.location.address}, ${property.location.city}, ${property.location.state} ${property.location.pincode}`}
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'My properties', href: '/owner/properties' }, { label: 'Property details' }]}
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/owner/properties')}><ArrowLeft className="h-4 w-4" /> Back</Button>
            {property.status !== 'Sold' && property.approvalStatus !== 'Rejected' && (property.approvalStatus !== 'Approved' || property.status === 'Withdrawn' || property.status === 'Draft') ? (
              <Button variant="secondary" onClick={handlePublish}><CheckCircle2 className="h-4 w-4" /> Publish listing</Button>
            ) : null}
            {property.approvalStatus === 'Approved' && property.status === 'Available' ? (
              <Button variant="secondary" onClick={handleWithdraw}>Withdraw</Button>
            ) : null}
            {(property.purpose === 'Rent' || property.purpose === 'Sale & Rent') && property.status === 'Available' ? (
              <Button variant="secondary" onClick={handleMarkRented}>Mark RENTED</Button>
            ) : null}
            {(property.purpose === 'Sale' || property.purpose === 'Sale & Rent') && property.status !== 'Sold' ? (
              <Button variant="secondary" onClick={() => setSoldOpen(true)}><CheckCircle2 className="h-4 w-4" /> Confirm sale (Mark SOLD)</Button>
            ) : null}
            <Button variant="danger" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" /> Delete</Button>
            <Button onClick={() => navigate(`/owner/properties/${id}/edit`)}><Pencil className="h-4 w-4" /> Edit property</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge status={property.status} />
        <StatusBadge status={property.approvalStatus} />
        <Badge tone="info">For {property.purpose}</Badge>
        <Badge tone="neutral">{property.category} · {property.type}</Badge>
        {property.featured ? <Badge tone="warning">Featured</Badge> : null}
        {property.reported ? <Badge tone="danger">Reported {property.reportCount}×</Badge> : null}
        {property.approvalStatus === 'Approved' ? (
          <Link to={`/properties/${id}`} target="_blank" className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-accent hover:underline"><Eye className="h-3 py-0.5" /> View public listing</Link>
        ) : null}
      </div>

      {property.approvalStatus === 'Rejected' ? (
        <div className="mb-4 rounded-xl border border-danger/20 bg-danger-soft p-3.5">
          <p className="text-[10.5px] font-semibold text-danger">This listing needs attention</p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-danger/90">{property.rejectionReason || 'The admin team rejected this listing. Edit the details and resubmit.'}</p>
          <Button size="sm" variant="danger" className="mt-2" onClick={() => navigate(`/owner/properties/${id}/edit`)}>Fix & resubmit</Button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_330px]">
        <div className="min-w-0">
          <PropertyGallery images={property.images} title={property.title} />

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(isLand
              ? [
                  [Compass, 'Land Type', property.landType || '—'],
                  [Maximize2, 'Total Area', formatLandArea(property)],
                  [Building2, 'Facing', property.facing || '—'],
                  [Route, 'Road Access', formatYesNo(property.roadAccess)],
                ]
              : [
                  [BedDouble, 'Bedrooms', property.bedrooms || '—'],
                  [Bath, 'Bathrooms', property.bathrooms || '—'],
                  [Maximize2, 'Area', `${property.area?.toLocaleString('en-IN')} sq.ft`],
                  [Sofa, 'Furnishing', property.furnishing],
                ]
            ).map(([Icon, label, value]) => (
              <div key={label} className="card p-3.5">
                <Icon className="h-4 w-4 text-accent" />
                <p className="mt-2 text-[9px] uppercase tracking-wide text-muted">{label}</p>
                <p className="mt-0.5 text-[11.5px] font-semibold text-ink">{value}</p>
              </div>
            ))}
          </div>

          {isLand ? (
            <>
              <section className="card mt-4 p-4 sm:p-5">
                <h2 className="section-title">Plot &amp; dimension details</h2>
                {property.description ? (
                  <p className="mt-2 whitespace-pre-line text-[11.5px] leading-relaxed text-muted">{property.description}</p>
                ) : null}
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  {[
                    ...getLandOverviewRows(property),
                    ['Available from', formatDate(property.availableFrom)],
                  ].map(([label, value]) => (
                    <div key={label}><p className="text-[9px] uppercase tracking-wide text-muted">{label}</p><p className="mt-0.5 text-[11px] font-medium text-ink">{value || '—'}</p></div>
                  ))}
                </div>
              </section>

              <section className="card mt-4 p-4 sm:p-5">
                <h2 className="section-title">Land facilities</h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {getLandFacilityRows(property).map(([label, value]) => (
                    <div key={label}><p className="text-[9px] uppercase tracking-wide text-muted">{label}</p><p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p></div>
                  ))}
                </div>
              </section>

              {property.landType === 'Agricultural' ? (
                <section className="card mt-4 p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <Sprout className="h-4 w-4 text-accent" />
                    <h2 className="section-title">Agricultural land details</h2>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {getAgriculturalRows(property).map(([label, value]) => (
                      <div key={label}><p className="text-[9px] uppercase tracking-wide text-muted">{label}</p><p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p></div>
                    ))}
                  </div>
                </section>
              ) : null}

              <section className="card mt-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-accent" />
                    <h2 className="section-title">Legal &amp; approval details</h2>
                  </div>
                  <Badge tone="neutral">Owner-provided declaration</Badge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-3">
                  {getLandLegalRows(property).map(([label, value]) => (
                    <div key={label}><p className="text-[9px] uppercase tracking-wide text-muted">{label}</p><p className="mt-0.5 text-[11px] font-medium text-ink">{value}</p></div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <section className="card mt-4 p-4 sm:p-5">
              <h2 className="section-title">Listing details</h2>
              <p className="mt-2 whitespace-pre-line text-[11.5px] leading-relaxed text-muted">{property.description}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 sm:grid-cols-3">
                {[
                  ['Property type', property.type],
                  ['Floor', property.floor === 0 ? 'Ground floor' : `${property.floor} / ${property.totalFloors}`],
                  ['Facing', property.facing],
                  ['Parking', property.parking ? `${property.parking} covered` : '—'],
                  ['Available from', formatDate(property.availableFrom)],
                  ['Property age', property.propertyAge || '—'],
                ].map(([label, value]) => (
                  <div key={label}><p className="text-[9px] uppercase tracking-wide text-muted">{label}</p><p className="mt-0.5 text-[11px] font-medium text-ink">{value || '—'}</p></div>
                ))}
              </div>
              {property.amenities?.length ? (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Amenities</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {property.amenities.map((amenity) => <Badge key={amenity} tone="neutral">{amenity}</Badge>)}
                  </div>
                </div>
              ) : null}
            </section>
          )}

          <section className="card mt-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="section-title">Location</h2>
              <span className="text-[9.5px] text-muted">{property.location.lat?.toFixed(5)}, {property.location.lng?.toFixed(5)}</span>
            </div>
            <div className="mt-3">
              <PropertyMap lat={property.location.lat} lng={property.location.lng} title={property.title} address={property.location.address} height="h-[250px]" />
            </div>
          </section>

          <section className="card mt-4 overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
              <div><h2 className="font-display text-[13.5px] font-bold text-ink">{isLand ? 'Land photo gallery' : 'Room-wise gallery'}</h2><p className="mt-0.5 text-[10px] text-muted">{property.images?.length || 0} photos · {property.images?.find((image) => image.isCover)?.room || 'No cover'} cover</p></div>
              <Button variant="secondary" size="sm" onClick={() => navigate(`/owner/properties/${id}/edit`)}><Plus className="h-3.5 w-3.5" /> Manage photos</Button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3">
              {property.images?.map((image, index) => (
                <div key={image.id || index} className="relative overflow-hidden rounded-lg border border-line">
                  <img src={image.url} alt={image.room} className="h-24 w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/55 px-2 py-1 text-[8.5px] text-white">{image.room}{image.isCover ? ' · Cover' : ''}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-[88px] lg:h-fit">
          <div className="card p-4">
            <p className="text-[9.5px] uppercase tracking-wide text-muted">Listing price</p>
            <p className="mt-1 font-display text-2xl font-bold text-ink">{priceLabel(property)}</p>
            {(property.purpose === 'Rent' || property.purpose === 'Sale & Rent') ? (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[10.5px]">
                <div className="flex justify-between gap-2"><span className="text-muted">Deposit</span><span className="font-medium text-ink">{INR(property.securityDeposit)}</span></div>
                <div className="flex justify-between gap-2"><span className="text-muted">Maintenance</span><span className="font-medium text-ink">{property.maintenanceCharges ? `${INR(property.maintenanceCharges)}/mo` : 'Included'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-muted">Rent due</span><span className="font-medium text-ink">{property.rentDueDay}th monthly</span></div>
              </div>
            ) : null}
            {(property.purpose === 'Sale' || property.purpose === 'Sale & Rent') ? (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[10.5px]">
                <div className="flex justify-between gap-2"><span className="text-muted">Negotiable</span><span className="font-medium text-ink">{property.negotiable ? 'Yes' : 'No'}</span></div>
                {property.area > 0 ? (
                  <div className="flex justify-between gap-2"><span className="text-muted">Rate</span><span className="font-medium text-ink">~{INR(Math.round(property.sellingPrice / property.area))}/sq.ft</span></div>
                ) : null}
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <div className="rounded-lg bg-surface2 p-2"><p className="text-[8.5px] text-muted">Views</p><p className="mt-0.5 text-[12px] font-bold text-ink">{property.views?.toLocaleString('en-IN')}</p></div>
              <div className="rounded-lg bg-surface2 p-2"><p className="text-[8.5px] text-muted">Enquiries</p><p className="mt-0.5 text-[12px] font-bold text-ink">{property.enquiriesCount}</p></div>
            </div>
          </div>

          {!isLand ? (
            <div className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-[12.5px] font-bold text-ink">Tenancy</h2>
                <AgreementStatus agreement={activeAgreement} compact />
              </div>
              {property.tenant ? (
                <div className="mt-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar name={property.tenant.name} size="sm" />
                    <div><p className="text-[11.5px] font-semibold text-ink">{property.tenant.name}</p><p className="mt-0.5 text-[9.5px] text-muted">{property.tenant.phone}</p></div>
                  </div>
                  {activeAgreement ? (
                    <div className="mt-3 rounded-lg bg-surface2 p-2.5 text-[9.5px] text-muted">
                      <p className="flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {formatDate(activeAgreement.startDate)} – {formatDate(activeAgreement.endDate)}</p>
                      <p className="mt-1 flex items-center gap-1"><FileSignature className="h-3 w-3" /> {activeAgreement.uploadedFileName}</p>
                    </div>
                  ) : null}
                  <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => navigate('/owner/tenants')}><UserRound className="h-3.5 w-3.5" /> View tenant</Button>
                </div>
              ) : (
                <div className="mt-3 rounded-lg bg-surface2 p-3 text-center">
                  <p className="text-[10.5px] font-medium text-ink">No active tenant linked</p>
                  <p className="mt-1 text-[9.5px] text-muted">Use the agreement workflow to connect a tenant to this property.</p>
                  <Button size="sm" className="mt-2" onClick={() => navigate('/owner/agreements?new=1')}><FileSignature className="h-3.5 w-3.5" /> Create agreement</Button>
                </div>
              )}
            </div>
          ) : null}

          <div className="card p-4">
            <h2 className="font-display text-[12.5px] font-bold text-ink">Quick actions</h2>
            <div className="mt-2.5 space-y-1.5">
              <button type="button" onClick={() => navigate(`/owner/properties/${id}/edit`)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[10.5px] text-ink hover:bg-surface2"><Pencil className="h-3.5 w-3.5 text-muted" /> Edit listing & photos</button>
              <button type="button" onClick={() => navigate('/owner/agreements?new=1')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[10.5px] text-ink hover:bg-surface2"><FileSignature className="h-3.5 w-3.5 text-muted" /> Create rental agreement</button>
              <button type="button" onClick={() => navigate('/owner/payments')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[10.5px] text-ink hover:bg-surface2"><Heart className="h-3.5 w-3.5 text-muted" /> View rent records</button>
              <button type="button" onClick={() => navigate('/owner/maintenance')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[10.5px] text-ink hover:bg-surface2"><Layers3 className="h-3.5 w-3.5 text-muted" /> Maintenance history</button>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-3.5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold text-ink"><MapPin className="h-3.5 w-3.5 text-muted" /> Private owner information</p>
            <p className="mt-1 text-[9.5px] leading-relaxed text-muted">Tenant contact information and documents are visible only where a relationship exists.</p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this property?"
        description={`“${property.title}” will be removed from your portfolio. Linked agreement and payment records will be checked before removal.`}
        confirmLabel="Delete property"
      />

      <ConfirmDialog
        open={soldOpen}
        onClose={() => setSoldOpen(false)}
        onConfirm={handleConfirmSold}
        loading={markingSold}
        title="Confirm property sale (Mark SOLD)?"
        description={`Marking “${property.title}” as SOLD is permanent. It will be hidden from Buyer search results and cannot be sold again.`}
        confirmLabel="Confirm SOLD"
      />
    </div>
  )
}
