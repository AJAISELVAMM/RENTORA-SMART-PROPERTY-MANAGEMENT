import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Home,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { getProperty, listProperties } from '../../services/propertyService'
import { listAgreements } from '../../services/agreementService'
import { listDocuments } from '../../services/documentService'
import { listPayments } from '../../services/paymentService'
import { listEnquiries } from '../../services/enquiryService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import PropertyGallery from '../../components/property/PropertyGallery'
import PropertyMap from '../../components/property/PropertyMap'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Avatar from '../../components/common/Avatar'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import ErrorState from '../../components/common/ErrorState'
import { formatDate, INR } from '../../utils/format'
import { downloadGenericPdf } from '../../utils/export'
import { notify } from '../../components/common/Toast'

function TenantView({ property, agreement, documents, owner, user, confirmedOccupancy }) {
  const navigate = useNavigate()
  const [showCheckout, setShowCheckout] = useState(false)
  const inspections = documents.filter((document) => document.type === 'Inspection Reports')
  const cover = property.images?.find((image) => image.isCover)?.url || property.images?.[0]?.url || '/images/apartment-2.jpg'

  return (
    <div>
      <div className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="card overflow-hidden">
          <div className="relative h-56 sm:h-72">
            <img src={cover} alt={property.title} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5">
              <div className="flex flex-wrap items-center gap-1.5"><span className="rounded bg-white/95 px-2 py-0.5 text-[9px] font-bold text-brand">YOUR RENTAL</span><StatusBadge status={property.status} /></div>
              <h2 className="mt-2 font-display text-xl font-bold text-white">{property.title}</h2>
              <p className="mt-1 flex items-center gap-1 text-[10.5px] text-slate-200"><MapPin className="h-3 w-3" /> {property.location.address}, {property.location.city}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
            <div><p className="text-[9px] text-muted">Monthly rent</p><p className="mt-0.5 text-[13px] font-bold text-ink">{INR(property.monthlyRent)}</p></div>
            <div><p className="text-[9px] text-muted">Security deposit</p><p className="mt-0.5 text-[13px] font-bold text-ink">{INR(agreement?.securityDeposit || property.securityDeposit)}</p></div>
            <div><p className="text-[9px] text-muted">Rental period</p><p className="mt-0.5 text-[10px] font-semibold text-ink">{formatDate(agreement?.startDate)} – {formatDate(agreement?.endDate)}</p></div>
            <div><p className="text-[9px] text-muted">Rent due</p><p className="mt-0.5 text-[13px] font-bold text-ink">{agreement?.rentDueDay || property.rentDueDay}th monthly</p></div>
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-3">
            <Button size="sm" variant="secondary" onClick={() => navigate('/user/payments')}><Wallet className="h-3.5 w-3.5" /> Payments</Button>
            <Button size="sm" variant="secondary" onClick={() => navigate('/user/maintenance')}><ClipboardCheck className="h-3.5 w-3.5" /> Maintenance</Button>
            <Button size="sm" variant="ghost" onClick={() => navigate('/user/documents')}><FileText className="h-3.5 w-3.5" /> Documents</Button>
          </div>
          {confirmedOccupancy ? (
            <div className="border-t border-line px-4 py-3">
              <h3 className="text-[10px] font-semibold text-ink">Confirmed occupancy</h3>
              <p className="mt-1 text-[9.5px] text-muted">{confirmedOccupancy.adultCount} adults · {confirmedOccupancy.childCount} children · {confirmedOccupancy.totalMembers} total · {confirmedOccupancy.occupancyType}</p>
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Agreement</h2>
            <div className="mt-2"><AgreementStatus agreement={agreement} /></div>
            <div className="mt-3 space-y-2 text-[10px]">
              <p className="flex justify-between gap-2"><span className="text-muted">Notice period</span><span className="font-medium text-ink">{agreement?.noticePeriod || '—'} days</span></p>
              <p className="flex justify-between gap-2"><span className="text-muted">Maintenance</span><span className="font-medium text-ink">{agreement?.maintenanceResponsibility || '—'}</span></p>
              <p className="flex justify-between gap-2"><span className="text-muted">Signed copy</span><span className="font-medium text-ink">{agreement?.uploadedFileName ? 'Available' : 'Pending'}</span></p>
            </div>
            <Button size="sm" variant="secondary" className="mt-3 w-full" onClick={() => navigate('/user/documents')}>Review agreement</Button>
          </div>
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Owner contact</h2>
            <div className="mt-2 flex items-center gap-2.5">
              <Avatar name={owner?.name || 'Owner'} size="md" />
              <div className="min-w-0"><p className="text-[11px] font-semibold text-ink">{owner?.name}</p><p className="mt-0.5 flex items-center gap-1 text-[9px] text-success"><ShieldCheck className="h-2.5 w-2.5" /> Platform-verified</p></div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <a href={`tel:${owner?.phone}`} className="btn-secondary btn-sm"><Phone className="h-3 w-3" /> Call</a>
              <a href={`mailto:${owner?.email}`} className="btn-secondary btn-sm"><Mail className="h-3 w-3" /> Email</a>
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Contact details are shared only because you have an active rental relationship.</p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title">Move-in inspection</h2>
            <Badge tone={inspections.length ? 'success' : 'warning'}>{inspections.length ? 'On file' : 'Not found'}</Badge>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">The move-in condition report records the property’s condition at the start of the tenancy. Review it with your agreement and photos.</p>
          {inspections.length ? (
            <div className="mt-3 space-y-2">
              {inspections.map((document) => (
                <div key={document.id} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 p-2.5">
                  <div><p className="text-[10px] font-semibold text-ink">{document.name}</p><p className="mt-0.5 text-[8.5px] text-muted">Uploaded {formatDate(document.uploadedAt)}</p></div>
                  <button type="button" onClick={() => navigate('/user/documents')} className="text-[9.5px] font-semibold text-accent hover:underline">View</button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-lg bg-surface2 p-3 text-[9.5px] text-muted">No inspection report has been shared. Ask your owner to upload the signed move-in condition report.</p>
          )}
          <p className="mt-2 text-[9px] text-muted">Reported move-in: {formatDate(agreement?.startDate)} · Tenant: {user.name}</p>
        </section>

        <section className="card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="section-title">Move-out inspection</h2>
            <Badge tone="neutral">Not scheduled</Badge>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted">A move-out inspection compares the property against the move-in report. It is normally scheduled near the end of the tenancy.</p>
          <div className="mt-3 rounded-lg bg-accent-soft/60 p-3">
            <p className="text-[10px] font-semibold text-ink">Your agreement ends {formatDate(agreement?.endDate)}</p>
            <p className="mt-1 text-[9.5px] leading-relaxed text-muted">Plan the inspection before your notice period begins. The owner and tenant should be present and sign the final condition record.</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setShowCheckout((value) => !value)}><ClipboardCheck className="h-3.5 w-3.5" /> {showCheckout ? 'Hide checklist' : 'Move-out checklist'}</Button>
            <Button size="sm" variant="ghost" onClick={() => downloadGenericPdf('SPM-Move-Out-Checklist.pdf', 'Move-out inspection checklist', ['Remove personal belongings', 'Clean kitchen and bathroom', 'Confirm utility meter readings', 'Return all keys and access cards', 'Agree condition and deposit deductions'])}><Download className="h-3.5 w-3.5" /> Checklist PDF</Button>
          </div>
          {showCheckout ? (
            <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-[9.5px] text-muted">
              {['Remove personal belongings', 'Clean kitchen and bathroom', 'Confirm utility meter readings', 'Return all keys and access cards', 'Agree condition and deposit deductions'].map((item) => <li key={item} className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-success" /> {item}</li>)}
            </ul>
          ) : null}
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="card p-4">
          <h2 className="section-title">Property photos</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {property.images?.slice(0, 6).map((image, index) => (
              <div key={index} className="relative overflow-hidden rounded-lg"><img src={image.url} alt={image.room} className="h-20 w-full object-cover" /><span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/55 px-1.5 py-0.5 text-[7.5px] text-white">{image.room}</span></div>
            ))}
          </div>
        </section>
        <section className="card p-4">
          <h2 className="section-title">GPS location</h2>
          <div className="mt-3"><PropertyMap lat={property.location.lat} lng={property.location.lng} title={property.title} address={property.location.address} height="h-[205px]" /></div>
        </section>
      </div>
    </div>
  )
}

function BuyerView({ property, owner, buyer, payments }) {
  const navigate = useNavigate()
  const salePayment = payments.find((payment) => payment.type === 'Sale booking')
  const handoverDate = salePayment?.verifiedAt || salePayment?.paymentDate || property.updatedAt
  const documents = [
    { name: 'Sale deed', status: 'Pending verification', type: 'Sale deed' },
    { name: 'Possession certificate', status: 'Pending', type: 'Handover' },
    { name: 'Property tax receipt', status: 'On file', type: 'Tax' },
  ]
  return (
    <div>
      <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <div>
          <PropertyGallery images={property.images} title={property.title} />
          <div className="card mt-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2"><Badge tone="success">Property record</Badge></div>
            <h2 className="mt-2 font-display text-xl font-bold text-ink">{property.title}</h2>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-muted"><MapPin className="h-3.5 w-3.5" /> {property.location.address}, {property.location.city}</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[8.5px] text-muted">Sale price</p><p className="mt-1 text-[12px] font-bold text-ink">{INR(property.sellingPrice)}</p></div>
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[8.5px] text-muted">Booking advance</p><p className="mt-1 text-[12px] font-bold text-ink">{salePayment ? INR(salePayment.amount) : '—'}</p></div>
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[8.5px] text-muted">Sale date</p><p className="mt-1 text-[10.5px] font-semibold text-ink">{formatDate(salePayment?.paymentDate || property.updatedAt)}</p></div>
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[8.5px] text-muted">Handover</p><p className="mt-1 text-[10.5px] font-semibold text-ink">{formatDate(handoverDate)}</p></div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Ownership & handover</h2>
            <div className="mt-2 space-y-2">
              {documents.map((document) => (
                <div key={document.name} className="flex items-center justify-between gap-2 rounded-lg bg-surface2 p-2.5">
                  <div><p className="text-[10px] font-semibold text-ink">{document.name}</p><p className="mt-0.5 text-[8.5px] text-muted">{document.type} · {document.status}</p></div>
                  <button type="button" onClick={() => downloadGenericPdf(`SPM-${document.name}.pdf`, document.name, ['Property ownership checklist summary.', `Property: ${property.title}`, `Buyer: ${buyer.name}`, 'Official sale and ownership documents must be verified through the legal registration process.'])} className="btn-icon h-7 w-7" aria-label={`Download ${document.name}`}><Download className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Real ownership transfer requires legal documentation and registration.</p>
          </div>
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Handover details</h2>
            <div className="mt-2 space-y-2 text-[10px]">
              <p className="flex justify-between gap-2"><span className="text-muted">Handover status</span><span className="font-medium text-ink">In progress</span></p>
              <p className="flex justify-between gap-2"><span className="text-muted">Keys / access</span><span className="font-medium text-ink">Pending handover</span></p>
              <p className="flex justify-between gap-2"><span className="text-muted">Inspection</span><span className="font-medium text-ink">Pending</span></p>
            </div>
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => navigate('/user/documents')}>View your documents</Button>
          </div>
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Seller contact</h2>
            <div className="mt-2 flex items-center gap-2.5"><Avatar name={owner?.name} size="md" /><div><p className="text-[11px] font-semibold text-ink">{owner?.name}</p><p className="mt-0.5 text-[9px] text-muted">{owner?.phone}</p></div></div>
            <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Contact details are shown because your account has an active purchase workflow.</p>
          </div>
          <div className="card p-4">
            <h2 className="font-display text-[13px] font-bold text-ink">Location</h2>
            <div className="mt-2"><PropertyMap lat={property.location.lat} lng={property.location.lng} title={property.title} address={property.location.address} height="h-[180px]" /></div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function MyProperty() {
  usePageTitle('My property')
  const { user } = useAuth()
  const navigate = useNavigate()
  const isTenant = user.role === 'tenant' || Boolean(user.activePropertyId)
  const { data, loading, error, reload } = useApi(async () => {
    if (isTenant) {
      if (!user.activePropertyId) return { property: null, properties: [] }
      const [propertyResponse, agreementsResponse, documentsResponse, enquiriesResponse] = await Promise.all([
        getProperty(user.activePropertyId, { includePrivate: true }),
        listAgreements({ tenantId: user.id }),
        listDocuments({ tenantId: user.id }),
        listEnquiries({ userId: user.id }),
      ])
      return {
        property: propertyResponse.data,
        agreements: agreementsResponse.data,
        documents: documentsResponse.data,
        confirmedOccupancy: enquiriesResponse.data?.find((item) => item.propertyId === user.activePropertyId && item.status === 'Approved' && item.totalMembers) || null,
      }
    }
    const response = await listProperties({ buyerId: user.id })
    if (!response.data.length) return { properties: [], purchases: [] }
    const [propertyResponse, paymentsResponse] = await Promise.all([
      getProperty(response.data[0].id, { includePrivate: true }),
      listPayments({ buyerId: user.id }),
    ])
    return { purchased: response.data[0], property: propertyResponse.data, payments: paymentsResponse.data }
  }, [user.id, user.activePropertyId, isTenant])

  if (loading) return <LoadingState message="Loading your property…" />
  if (error) return <ErrorState message={error} onRetry={reload} />

  if (!data?.property) {
    return (
      <div>
        <PageHeader title="My property" subtitle="Your connected property will appear here." breadcrumbs={[{ label: 'Tenant / Buyer', href: '/user/dashboard' }, { label: 'My property' }]} />
        <div className="card"><EmptyState icon={Home} title={isTenant ? 'No active rental yet' : 'No purchased property yet'} description={isTenant ? 'Once an owner creates and activates your rental agreement, the property details will appear here.' : 'Explore properties for sale and send an enquiry to start your purchase journey.'} action={<Button onClick={() => navigate('/user/discover')}>Discover properties</Button>} /></div>
      </div>
    )
  }

  const agreement = data.agreements?.find((item) => ['Active', 'Pending Signatures', 'Pending Tenant Review'].includes(item.status)) || data.agreements?.[0]

  return (
    <div>
      <PageHeader
        title="My property"
        subtitle={isTenant ? 'Your current rental, agreement, inspection records and owner contact.' : 'Your purchased property, sale details and handover documents.'}
        breadcrumbs={[{ label: isTenant ? 'Tenant' : 'Buyer', href: '/user/dashboard' }, { label: 'My property' }]}
        actions={<Link to="/user/discover" className="btn-secondary btn-sm">Discover more</Link>}
      />
      {isTenant ? <TenantView property={data.property} agreement={agreement} documents={data.documents || []} owner={data.property.owner} user={user} confirmedOccupancy={agreement?.status === 'Active' ? data.confirmedOccupancy : null} /> : <BuyerView property={data.property} owner={data.property.owner} buyer={user} payments={data.payments || []} />}
    </div>
  )
}
