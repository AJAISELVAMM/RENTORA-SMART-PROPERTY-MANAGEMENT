import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Download, Grid2X2, List, Plus, Search } from 'lucide-react'
import { deleteProperty, listProperties, markPropertyRented, markPropertySold, publishProperty, withdrawProperty } from '../../services/propertyService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import PropertyCard from '../../components/property/PropertyCard'
import PropertyTable from '../../components/property/PropertyTable'
import Pagination from '../../components/common/Pagination'
import Button from '../../components/common/Button'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { exportCsv } from '../../utils/export'
import { priceShort } from '../../utils/format'

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'Available', label: 'Available' },
  { value: 'Occupied', label: 'Occupied' },
  { value: 'Rented', label: 'Rented' },
  { value: 'Reserved', label: 'Reserved' },
  { value: 'Withdrawn', label: 'Withdrawn' },
  { value: 'Pending Approval', label: 'Pending' },
  { value: 'Sold', label: 'Sold' },
  { value: 'Draft', label: 'Drafts' },
]

export default function MyProperties() {
  usePageTitle('My properties')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [tab, setTab] = useState('all')
  const [purpose, setPurpose] = useState('all')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState('grid')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(6)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [soldTarget, setSoldTarget] = useState(null)
  const [markingSold, setMarkingSold] = useState(false)

  const { data: properties = [], loading, reload } = useApi(
    () => listProperties({ ownerId: user.id, search: debounced, purpose, sort }),
    [user.id, debounced, purpose, sort],
  )

  const counts = useMemo(() => ({
    all: properties.length,
    Available: properties.filter((item) => item.status === 'Available').length,
    Occupied: properties.filter((item) => item.status === 'Occupied').length,
    Rented: properties.filter((item) => item.status === 'Rented').length,
    Reserved: properties.filter((item) => item.status === 'Reserved').length,
    Withdrawn: properties.filter((item) => item.status === 'Withdrawn').length,
    'Pending Approval': properties.filter((item) => item.approvalStatus === 'Pending').length,
    Sold: properties.filter((item) => item.status === 'Sold').length,
    Draft: properties.filter((item) => item.status === 'Draft').length,
  }), [properties])

  const filtered = useMemo(() => {
    if (tab === 'all') return properties
    if (tab === 'Pending Approval') return properties.filter((item) => item.approvalStatus === 'Pending')
    return properties.filter((item) => item.status === tab)
  }, [properties, tab])

  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize)

  const handleDelete = async () => {
    setDeleting(true)
    const response = await deleteProperty(deleteTarget.id)
    setDeleting(false)
    if (response.success) {
      notify.success('Property deleted', response.message)
      setDeleteTarget(null)
      reload()
    }
  }

  const handleMarkSold = async () => {
    if (!soldTarget) return
    setMarkingSold(true)
    const response = await markPropertySold(soldTarget.id)
    setMarkingSold(false)
    if (response.success) {
      notify.success('Sale confirmed (SOLD)', `“${soldTarget.title}” is now permanently marked as SOLD.`)
      setSoldTarget(null)
      reload()
    } else {
      notify.error('Could not mark as sold', response.message)
    }
  }

  const handlePublish = async (property) => {
    const res = await publishProperty(property.id)
    if (res.success) {
      notify.success('Property published', `“${property.title}” is now live in Buyer / Tenant search.`)
      reload()
    } else {
      notify.error('Could not publish', res.message)
    }
  }

  const handleWithdraw = async (property) => {
    const res = await withdrawProperty(property.id)
    if (res.success) {
      notify.success('Property withdrawn', `“${property.title}” is hidden from public search.`)
      reload()
    } else {
      notify.error('Could not withdraw', res.message)
    }
  }

  const handleMarkRented = async (property) => {
    const res = await markPropertyRented(property.id)
    if (res.success) {
      notify.success('Marked as RENTED', `“${property.title}” is removed from available Tenant search.`)
      reload()
    } else {
      notify.error('Could not mark as rented', res.message)
    }
  }

  const exportListings = () => {
    exportCsv('my-properties.csv', [
      { label: 'Title', key: 'title' },
      { label: 'Category', key: 'category' },
      { label: 'Purpose', key: 'purpose' },
      { label: 'City', value: (row) => row.location.city },
      { label: 'Price', value: (row) => priceShort(row) },
      { label: 'Status', key: 'status' },
      { label: 'Approval', key: 'approvalStatus' },
      { label: 'Views', key: 'views' },
      { label: 'Enquiries', key: 'enquiriesCount' },
    ], filtered)
    notify.success('CSV exported', 'Your filtered property list was exported.')
  }

  return (
    <div>
      <PageHeader
        title="My properties"
        subtitle="Manage listings, availability, pricing and approval status across your portfolio."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'My properties' }]}
        actions={
          <>
            <Button variant="secondary" onClick={exportListings}><Download className="h-4 w-4" /> Export</Button>
            <Button onClick={() => navigate('/owner/properties/new')}><Plus className="h-4 w-4" /> Add property</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-3.5"><p className="text-[9.5px] text-muted">Portfolio listings</p><p className="mt-1 text-lg font-bold text-ink">{properties.length}</p></div>
        <div className="card p-3.5"><p className="text-[9.5px] text-muted">Completed details</p><p className="mt-1 text-lg font-bold text-ink">{properties.length ? Math.round((properties.filter((item) => item.images?.length > 1).length / properties.length) * 100) : 0}%</p></div>
        <div className="card p-3.5"><p className="text-[9.5px] text-muted">Total views</p><p className="mt-1 text-lg font-bold text-ink">{properties.reduce((sum, item) => sum + (item.views || 0), 0).toLocaleString('en-IN')}</p></div>
        <div className="card p-3.5"><p className="text-[9.5px] text-muted">Enquiries received</p><p className="mt-1 text-lg font-bold text-ink">{properties.reduce((sum, item) => sum + (item.enquiriesCount || 0), 0)}</p></div>
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs tabs={tabs.map((item) => ({ ...item, count: counts[item.value] ?? 0 }))} value={tab} onChange={(value) => { setTab(value); setPage(1) }} />
        </div>
        <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search by title, city or property type…" className="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Purpose" value={purpose} onChange={(event) => { setPurpose(event.target.value); setPage(1) }} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="all">All purposes</option>
              <option value="Rent">For rent</option>
              <option value="Sale">For sale</option>
              <option value="Sale & Rent">Sale &amp; Rent</option>
            </select>
            <select aria-label="Sort properties" value={sort} onChange={(event) => setSort(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="newest">Newest first</option>
              <option value="price-low">Price low–high</option>
              <option value="price-high">Price high–low</option>
              <option value="title">Title A–Z</option>
            </select>
            <div className="flex rounded-lg border border-line p-0.5">
              <button type="button" onClick={() => setView('grid')} className={`rounded-md p-1.5 ${view === 'grid' ? 'bg-accent-soft text-accent' : 'text-muted'}`} aria-label="Grid view"><Grid2X2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => setView('table')} className={`rounded-md p-1.5 ${view === 'table' ? 'bg-accent-soft text-accent' : 'text-muted'}`} aria-label="Table view"><List className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <LoadingState variant={view === 'grid' ? 'cards' : 'table'} rows={6} />
        ) : paginated.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={Building2}
              title={properties.length ? 'No properties in this view' : 'Add your first property'}
              description={
                properties.length
                  ? 'Try another status tab, search term or purpose filter.'
                  : 'Create a listing with room-wise photos, pricing and an OpenStreetMap location.'
              }
              action={<Button onClick={() => navigate('/owner/properties/new')}><Plus className="h-4 w-4" /> Add property</Button>}
            />
          </div>
        ) : view === 'grid' ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {paginated.map((property) => (
                <div key={property.id} className="space-y-2">
                  <PropertyCard property={property} href={`/owner/properties/${property.id}`} showStatus />
                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-surface p-2">
                    <Button variant="secondary" size="sm" className="flex-1" onClick={() => navigate(`/owner/properties/${property.id}`)}>View</Button>
                    <Button variant="secondary" size="sm" className="flex-1" onClick={() => navigate(`/owner/properties/${property.id}/edit`)}>Edit</Button>
                    {property.status !== 'Sold' && property.approvalStatus !== 'Rejected' && (property.approvalStatus !== 'Approved' || property.status === 'Withdrawn' || property.status === 'Draft') ? (
                      <Button variant="secondary" size="sm" onClick={() => handlePublish(property)}>Publish</Button>
                    ) : null}
                    {property.approvalStatus === 'Approved' && property.status === 'Available' ? (
                      <Button variant="secondary" size="sm" onClick={() => handleWithdraw(property)}>Withdraw</Button>
                    ) : null}
                    {(property.purpose === 'Rent' || property.purpose === 'Sale & Rent') && property.status === 'Available' ? (
                      <Button variant="secondary" size="sm" onClick={() => handleMarkRented(property)}>Mark RENTED</Button>
                    ) : null}
                    {(property.purpose === 'Sale' || property.purpose === 'Sale & Rent') && property.status !== 'Sold' ? (
                      <Button variant="secondary" size="sm" onClick={() => setSoldTarget(property)}>Mark SOLD</Button>
                    ) : null}
                    <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft" onClick={() => setDeleteTarget(property)} aria-label={`Delete ${property.title}`}>Delete</Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
              <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="properties" />
            </div>
          </>
        ) : (
          <div className="card overflow-hidden">
            <PropertyTable
              properties={paginated}
              onView={(property) => navigate(`/owner/properties/${property.id}`)}
              onEdit={(property) => navigate(`/owner/properties/${property.id}/edit`)}
              onDelete={setDeleteTarget}
              showApproval
            />
            <Pagination page={page} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={setPageSize} label="properties" />
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete this property?"
        description={`“${deleteTarget?.title}” will be removed from your portfolio. This action cannot be undone.`}
        confirmLabel="Delete property"
      />

      <ConfirmDialog
        open={Boolean(soldTarget)}
        onClose={() => setSoldTarget(null)}
        onConfirm={handleMarkSold}
        loading={markingSold}
        title="Confirm sale (Mark SOLD)?"
        description={`Marking “${soldTarget?.title}” as SOLD is permanent and hides it from Buyer search results.`}
        confirmLabel="Confirm SOLD"
      />
    </div>
  )
}
