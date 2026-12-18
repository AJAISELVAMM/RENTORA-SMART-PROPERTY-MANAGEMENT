import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Building2,
  Check,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Grid2X2,
  List,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react'
import {
  approveProperty,
  listProperties,
  markPropertySuspicious,
  rejectProperty,
} from '../../services/propertyService'
import { listReports } from '../../services/enquiryService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import PropertyTable from '../../components/property/PropertyTable'
import PropertyMap from '../../components/property/PropertyMap'
import Drawer from '../../components/common/Drawer'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Avatar from '../../components/common/Avatar'
import Pagination from '../../components/common/Pagination'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import Textarea from '../../components/common/Textarea'
import { notify } from '../../components/common/Toast'
import { formatDate, INR, priceShort } from '../../utils/format'
import { exportCsv } from '../../utils/export'
import { propertyCategories } from '../../data/mock/properties'
import { formatLandArea, formatYesNo, getLandLegalRows, isEmptyLand } from '../../utils/land'

const tabs = [
  { value: 'all', label: 'All Properties' },
  { value: 'pending', label: 'Pending Approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'reported', label: 'Reported' },
  { value: 'sold', label: 'Sold' },
]

export default function PropertyManagement() {
  usePageTitle('Property management')
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 250)
  const [view, setView] = useState('table')
  const [category, setCategory] = useState('all')
  const [purpose, setPurpose] = useState('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedId, setSelectedId] = useState(params.get('open') || null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [actionLoading, setActionLoading] = useState(false)

  const { data: properties = [], loading, reload } = useApi(() => listProperties({ sort: 'newest', adminView: true }), [])
  const { data: reports = [] } = useApi(() => listReports({}), [])

  useEffect(() => {
    setPage(1)
  }, [tab, debouncedSearch, category, purpose, pageSize, view])

  useEffect(() => {
    const id = params.get('open')
    if (id) setSelectedId(id)
  }, [params])

  const counts = useMemo(() => ({
    all: properties.length,
    pending: properties.filter((item) => item.approvalStatus === 'Pending').length,
    approved: properties.filter((item) => item.approvalStatus === 'Approved').length,
    rejected: properties.filter((item) => item.approvalStatus === 'Rejected').length,
    reported: properties.filter((item) => item.reported).length,
    sold: properties.filter((item) => item.status === 'Sold').length,
  }), [properties])

  const filtered = useMemo(() => {
    let items = [...properties]
    if (tab === 'pending') items = items.filter((item) => item.approvalStatus === 'Pending')
    if (tab === 'approved') items = items.filter((item) => item.approvalStatus === 'Approved')
    if (tab === 'rejected') items = items.filter((item) => item.approvalStatus === 'Rejected')
    if (tab === 'reported') items = items.filter((item) => item.reported)
    if (tab === 'sold') items = items.filter((item) => item.status === 'Sold')
    if (category !== 'all') items = items.filter((item) => item.category === category)
    if (purpose !== 'all') items = items.filter((item) => item.purpose === purpose)
    if (debouncedSearch) {
      const q = debouncedSearch.toLowerCase()
      items = items.filter((item) =>
        [item.title, item.location.city, item.owner?.name, item.category, item.type].join(' ').toLowerCase().includes(q),
      )
    }
    return items
  }, [properties, tab, category, purpose, debouncedSearch])

  const paginated = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize])
  const selected = properties.find((property) => property.id === selectedId) || null
  const propertyReports = reports.filter((report) => report.propertyId === selectedId)

  const openProperty = (property) => {
    setSelectedId(property.id)
    const next = new URLSearchParams(params)
    next.set('open', property.id)
    setParams(next, { replace: true })
  }

  const closeProperty = () => {
    setSelectedId(null)
    const next = new URLSearchParams(params)
    next.delete('open')
    setParams(next, { replace: true })
  }

  const handleApprove = async (property) => {
    setActionLoading(true)
    const response = await approveProperty(property.id)
    setActionLoading(false)
    if (response.success) {
      notify.success('Listing approved', response.message)
      reload()
    } else {
      notify.error('Approval failed', response.message)
    }
  }

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      notify.error('Add a rejection reason', 'The owner needs to understand what to correct.')
      return
    }
    setActionLoading(true)
    const response = await rejectProperty(rejectTarget.id, rejectReason)
    setActionLoading(false)
    if (response.success) {
      notify.success('Listing rejected', response.message)
      setRejectTarget(null)
      setRejectReason('')
      reload()
    } else {
      notify.error('Could not reject listing', response.message)
    }
  }

  const toggleSuspicious = async (property) => {
    const response = await markPropertySuspicious(property.id, !property.suspicious)
    if (response.success) {
      notify.success(response.message)
      reload()
    }
  }

  const exportListings = () => {
    exportCsv('smart-property-listings.csv', [
      { label: 'Title', key: 'title' },
      { label: 'Owner', value: (row) => row.owner?.name || '' },
      { label: 'Category', key: 'category' },
      { label: 'Type', key: 'type' },
      { label: 'Purpose', key: 'purpose' },
      { label: 'City', value: (row) => row.location?.city },
      { label: 'Price', value: (row) => row.price },
      { label: 'Status', key: 'status' },
      { label: 'Approval', key: 'approvalStatus' },
      { label: 'Created', key: 'createdAt' },
    ], filtered)
    notify.success('CSV exported', 'Filtered property records were exported.')
  }

  return (
    <div>
      <PageHeader
        title="Property management"
        subtitle="Review listings, inspect room photos and locations, and moderate every property on the platform."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Properties' }]}
        actions={
          <>
            <Button variant="secondary" onClick={exportListings}><Download className="h-4 w-4" /> Export</Button>
            <Button onClick={reload}><Building2 className="h-4 w-4" /> Refresh</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['All listings', counts.all, 'text-ink'],
          ['Pending', counts.pending, 'text-warning'],
          ['Approved', counts.approved, 'text-success'],
          ['Rejected', counts.rejected, 'text-danger'],
          ['Reported', counts.reported, 'text-danger'],
          ['Sold', counts.sold, 'text-muted'],
        ].map(([label, value, color]) => (
          <div key={label} className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[9.5px] text-muted">{label}</p>
            <p className={`mt-1 font-display text-xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs tabs={tabs.map((item) => ({ ...item, count: counts[item.value] }))} value={tab} onChange={setTab} />
        </div>
        <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search title, owner, city or type…" className="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Property category" value={category} onChange={(event) => setCategory(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="all">All categories</option>
              {propertyCategories.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
            <select aria-label="Purpose" value={purpose} onChange={(event) => setPurpose(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="all">Rent & sale</option>
              <option value="Rent">Rent</option>
              <option value="Sale">Sale</option>
              <option value="Sale & Rent">Sale &amp; Rent</option>
            </select>
            <div className="flex rounded-lg border border-line p-0.5">
              <button type="button" onClick={() => setView('table')} className={`rounded-md p-1.5 ${view === 'table' ? 'bg-accent-soft text-accent' : 'text-muted'}`} aria-label="Table view"><List className="h-4 w-4" /></button>
              <button type="button" onClick={() => setView('grid')} className={`rounded-md p-1.5 ${view === 'grid' ? 'bg-accent-soft text-accent' : 'text-muted'}`} aria-label="Card view"><Grid2X2 className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <div className="card"><LoadingState variant="table" rows={6} /></div>
        ) : paginated.length === 0 ? (
          <div className="card"><EmptyState icon={Building2} title="No properties match" description="Try another tab, search term or filter." /></div>
        ) : view === 'table' ? (
          <div className="card overflow-hidden">
            <PropertyTable properties={paginated} onView={openProperty} showApproval showOwner />
            <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="properties" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {paginated.map((property) => (
                <article key={property.id} className="card card-hover overflow-hidden">
                  <div className="relative">
                    <img src={property.coverImage} alt="" className="h-40 w-full object-cover" />
                    <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                      <Badge tone="info">{property.purpose}</Badge>
                      {property.reported ? <Badge tone="danger"><Flag className="h-2.5 w-2.5" /> {property.reportCount} reports</Badge> : null}
                    </div>
                    <span className="absolute right-2.5 top-2.5"><StatusBadge status={property.approvalStatus} /></span>
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/70 to-transparent px-3 pb-2.5 pt-8">
                      <p className="text-sm font-bold text-white">{priceShort(property)}</p>
                    </div>
                  </div>
                  <div className="p-3.5">
                    <h3 className="line-clamp-1 text-[12px] font-semibold text-ink">{property.title}</h3>
                    <p className="mt-1 flex items-center gap-1 text-[9.5px] text-muted"><MapPin className="h-3 w-3" /> {property.location.city} · {property.category}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span className="text-[9.5px] text-muted">{property.owner?.name}</span>
                      <span className="text-[9.5px]"><StatusBadge status={property.status} /></span>
                    </div>
                    <div className="mt-2.5 flex gap-1.5 border-t border-line pt-2.5">
                      <Button variant="secondary" size="sm" className="flex-1" onClick={() => openProperty(property)}><Eye className="h-3.5 w-3.5" /> Review</Button>
                      {property.approvalStatus !== 'Approved' ? (
                        <Button size="sm" className="flex-1" onClick={() => handleApprove(property)}><Check className="h-3.5 w-3.5" /> Approve</Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
              <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="properties" />
            </div>
          </>
        )}
      </div>

      <Drawer open={Boolean(selected)} onClose={closeProperty} title={selected?.title || 'Property review'} description="Review listing information, photos and reports." size="xl">
        {selected ? (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="info">{selected.purpose}</Badge>
              <Badge tone="neutral">{selected.category}</Badge>
              <StatusBadge status={selected.approvalStatus} />
              <StatusBadge status={selected.status} />
              {selected.suspicious ? <Badge tone="danger"><ShieldAlert className="h-3 w-3" /> Marked suspicious</Badge> : null}
            </div>
            {selected.rejectionReason ? (
              <div className="mt-3 rounded-lg border border-danger/20 bg-danger-soft p-3">
                <p className="text-[10px] font-semibold text-danger">Previous rejection reason</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-danger/90">{selected.rejectionReason}</p>
              </div>
            ) : null}

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {selected.images?.map((image, index) => (
                <div key={image.id || index} className="relative overflow-hidden rounded-lg border border-line">
                  <img src={image.url} alt={image.room} className="h-24 w-full object-cover" />
                  <span className="absolute inset-x-0 bottom-0 truncate bg-slate-950/60 px-1.5 py-1 text-[8px] text-white">{image.room}{image.isCover ? ' · Cover' : ''}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-3 text-[10.5px]">
              <div><p className="text-muted">Price</p><p className="mt-0.5 font-semibold text-ink">{selected.purpose === 'Rent' ? `${INR(selected.monthlyRent)}/mo` : INR(selected.sellingPrice)}</p></div>
              <div><p className="text-muted">Area</p><p className="mt-0.5 font-semibold text-ink">{formatLandArea(selected)}</p></div>
              {isEmptyLand(selected) ? (
                <>
                  <div><p className="text-muted">Land type / Facing</p><p className="mt-0.5 font-semibold text-ink">{selected.landType || '—'} · {selected.facing || '—'}</p></div>
                  <div><p className="text-muted">Road access</p><p className="mt-0.5 font-semibold text-ink">{formatYesNo(selected.roadAccess)}</p></div>
                </>
              ) : (
                <div><p className="text-muted">Bedrooms / bath</p><p className="mt-0.5 font-semibold text-ink">{selected.bedrooms} / {selected.bathrooms}</p></div>
              )}
              <div><p className="text-muted">Listed</p><p className="mt-0.5 font-semibold text-ink">{formatDate(selected.createdAt)}</p></div>
            </div>

            {isEmptyLand(selected) ? (
              <div className="mt-4 rounded-xl border border-line p-3">
                <h3 className="text-[11px] font-bold text-ink">Legal &amp; approval declarations (Owner-provided)</h3>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                  {getLandLegalRows(selected).map(([label, value]) => (
                    <div key={label}><span className="text-muted">{label}:</span> <span className="font-medium text-ink">{value}</span></div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="mt-4">
              <h3 className="text-[11px] font-bold text-ink">Description</h3>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{selected.description}</p>
            </div>

            <div className="mt-4 rounded-xl border border-line p-3">
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-muted">Owner</h3>
              <div className="mt-2 flex items-center gap-2.5">
                <Avatar name={selected.owner?.name || 'Owner'} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-ink">{selected.owner?.name}</p>
                  <p className="mt-0.5 text-[9.5px] text-muted">{selected.owner?.verified ? 'Verified owner' : 'Unverified owner'} · {selected.owner?.city}</p>
                </div>
                {selected.owner?.id ? <Link to={`/admin/users?open=${selected.owner.id}`} className="text-[10px] font-semibold text-accent hover:underline">View profile</Link> : null}
              </div>
            </div>

            <div className="mt-4">
              <h3 className="text-[11px] font-bold text-ink">Location</h3>
              <p className="mb-2 mt-1 flex items-start gap-1 text-[10.5px] text-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {selected.location.address}, {selected.location.city}, {selected.location.pincode}</p>
              <PropertyMap lat={selected.location.lat} lng={selected.location.lng} title={selected.title} address={selected.location.address} height="h-[200px]" />
            </div>

            {propertyReports.length ? (
              <div className="mt-4 rounded-xl border border-danger/15 bg-danger-soft/40 p-3">
                <h3 className="flex items-center gap-1.5 text-[10.5px] font-semibold text-danger"><Flag className="h-3.5 w-3.5" /> Reports for this listing</h3>
                <div className="mt-2 space-y-2">
                  {propertyReports.map((report) => (
                    <div key={report.id} className="rounded-lg bg-surface p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[10px] font-semibold text-ink">{report.subject}</p>
                        <StatusBadge status={report.status} />
                      </div>
                      <p className="mt-1 text-[9.5px] leading-relaxed text-muted">{report.description}</p>
                    </div>
                  ))}
                </div>
                <Link to="/admin/enquiries" className="mt-2 inline-flex text-[10px] font-semibold text-accent hover:underline">Open reports workspace →</Link>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
              {selected.approvalStatus !== 'Approved' ? (
                <Button onClick={() => handleApprove(selected)} loading={actionLoading}><Check className="h-4 w-4" /> Approve listing</Button>
              ) : null}
              {selected.approvalStatus !== 'Rejected' ? (
                <Button variant="danger" onClick={() => { setRejectTarget(selected); setRejectReason('') }}><X className="h-4 w-4" /> Reject</Button>
              ) : null}
              <Button variant="secondary" onClick={() => toggleSuspicious(selected)}>
                <ShieldAlert className="h-4 w-4" /> {selected.suspicious ? 'Remove suspicious flag' : 'Mark suspicious'}
              </Button>
              {selected.approvalStatus === 'Approved' ? (
                <a href={`/properties/${selected.id}`} target="_blank" rel="noreferrer" className="btn-secondary"><ExternalLink className="h-4 w-4" /> Public page</a>
              ) : null}
            </div>
            <p className="mt-3 text-[9px] leading-relaxed text-muted">Moderation actions update the PostgreSQL database immediately and notify the property owner.</p>
          </div>
        ) : (
          <LoadingState />
        )}
      </Drawer>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject this listing?"
        description="The owner will see this reason in their dashboard."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleReject} loading={actionLoading}>Reject listing</Button>
          </>
        }
      >
        <Textarea
          label="Reason for rejection"
          required
          rows={4}
          value={rejectReason}
          onChange={(event) => setRejectReason(event.target.value)}
          placeholder="Explain what needs to be corrected — for example, unclear ownership documents or mismatched address details."
        />
        <p className="mt-2 text-[10px] leading-relaxed text-muted">The owner will be notified inside Rentora with this review reason.</p>
      </Modal>
    </div>
  )
}
