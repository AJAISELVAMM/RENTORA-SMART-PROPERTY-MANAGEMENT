import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Camera,
  CheckCircle2,
  Clock3,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Send,
  Sparkles,
  UserRound,
  Wrench,
} from 'lucide-react'
import {
  addMaintenanceNote,
  assignProvider,
  getMaintenanceStats,
  listMaintenance,
  updateMaintenanceDetails,
  updateMaintenanceStatus,
} from '../../services/maintenanceService'
import { getPredictions } from '../../services/aiService'
import { maintenanceCategories, maintenanceStatuses, maintenancePriorities } from '../../data/mock/maintenance'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import ComplaintCard from '../../components/maintenance/ComplaintCard'
import MaintenanceTimeline from '../../components/maintenance/MaintenanceTimeline'
import PredictiveMaintenance from '../../components/ai/PredictiveMaintenance'
import Drawer from '../../components/common/Drawer'
import Input from '../../components/common/Input'
import Textarea from '../../components/common/Textarea'
import Select from '../../components/common/Select'
import ImageUploader from '../../components/common/ImageUploader'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { prepareImage } from '../../utils/files'

const tabs = [
  { value: 'All', label: 'All' },
  { value: 'Submitted', label: 'New' },
  { value: 'Reviewing', label: 'Reviewing' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'In Progress', label: 'In progress' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Rejected', label: 'Rejected' },
]

export default function OwnerMaintenance() {
  usePageTitle('Maintenance')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const aiView = params.get('view') === 'ai'
  const [tab, setTab] = useState('All')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [category, setCategory] = useState('all')
  const [priority, setPriority] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [provider, setProvider] = useState('')
  const [providerPhone, setProviderPhone] = useState('')
  const [serviceCategory, setServiceCategory] = useState('')
  const [visitDate, setVisitDate] = useState('')
  const [visitTime, setVisitTime] = useState('')
  const [estimate, setEstimate] = useState('')
  const [assignmentNote, setAssignmentNote] = useState('')
  const [actual, setActual] = useState('')
  const [ownerResponse, setOwnerResponse] = useState('')
  const [note, setNote] = useState('')
  const [completionImage, setCompletionImage] = useState(null)
  const [busy, setBusy] = useState('')

  const { data: requests = [], loading, reload } = useApi(
    () => listMaintenance({ ownerId: user.id, search: debounced, category, priority }),
    [user.id, debounced, category, priority],
  )
  const { data: stats } = useApi(() => getMaintenanceStats(user.id), [user.id])
  const { data: predictions = [] } = useApi(() => getPredictions(user.id), [user.id])

  const selected = requests.find((item) => item.id === selectedId) || null

  useEffect(() => {
    if (selected) {
      setProvider(selected.assignedProvider || '')
      setProviderPhone(selected.providerPhone || '')
      setServiceCategory(selected.assignedServiceCategory || selected.category || '')
      setVisitDate(selected.expectedVisitDate || '')
      setVisitTime(selected.expectedVisitTime || '')
      setEstimate(selected.estimatedCost || '')
      setAssignmentNote('')
      setActual(selected.actualCost || '')
      setOwnerResponse(selected.ownerResponse || '')
      setNote('')
      setCompletionImage(null)
    }
  }, [selectedId, selected?.id])

  const counts = useMemo(() => {
    const countsMap = { All: requests.length }
    maintenanceStatuses.forEach((status) => {
      countsMap[status] = requests.filter((item) => item.status === status).length
    })
    return countsMap
  }, [requests])

  const filtered = tab === 'All' ? requests : requests.filter((item) => item.status === tab)

  const refresh = () => reload()

  const assign = async () => {
    if (!provider.trim()) {
      notify.error('Enter a provider', 'Add the service provider’s name before assigning the work.')
      return
    }
    if (!/^(\+91\s?)?[6-9]\d{9}$/.test(providerPhone.trim())) {
      notify.error('Valid mobile number required', 'Enter a valid 10-digit Indian worker mobile number.')
      return
    }
    if (!serviceCategory) {
      notify.error('Choose a service category', 'Select the category of work the worker will perform.')
      return
    }
    if (!visitDate || !visitTime) {
      notify.error('Schedule is incomplete', 'Choose both the expected visit date and time.')
      return
    }
    setBusy('assign')
    const response = await assignProvider(selected.id, {
      provider,
      phone: providerPhone,
      serviceCategory,
      visitDate,
      visitTime,
      estimatedCost: estimate,
      note: assignmentNote,
    })
    setBusy('')
    if (response.success) {
      notify.success('Provider assigned', 'The request has been assigned to the service provider.')
      refresh()
    } else notify.error('Could not assign provider', response.message)
  }

  const changeStatus = async (nextStatus) => {
    setBusy(nextStatus)
    const response = await updateMaintenanceStatus(selected.id, nextStatus, nextStatus === 'Completed' ? 'Work completed and reviewed by owner.' : 'Status updated by owner.')
    setBusy('')
    if (response.success) {
      notify.success('Request updated', `Status changed to ${nextStatus}.`)
      refresh()
    } else notify.error('Could not update request', response.message)
  }

  const saveExpenses = async () => {
    setBusy('expenses')
    const response = await updateMaintenanceDetails(selected.id, { actualCost: Number(actual) || 0, estimatedCost: Number(estimate) || 0, ownerResponse })
    setBusy('')
    if (response.success) {
      notify.success('Maintenance details saved')
      refresh()
    } else notify.error('Could not save details', response.message)
  }

  const saveNote = async () => {
    if (!note.trim()) return
    setBusy('note')
    const response = await addMaintenanceNote(selected.id, note, user.name)
    setBusy('')
    if (response.success) {
      notify.success('Work note added')
      setNote('')
      refresh()
    } else notify.error('Could not add note', response.message)
  }

  const addCompletionPhoto = async () => {
    if (!completionImage) {
      notify.error('Add a photo first', 'Choose a completion photo before saving it to the request.')
      return
    }
    setBusy('photo')
    const response = await updateMaintenanceDetails(selected.id, {
      completionFile: completionImage.file,
      afterImages: [...(selected.afterImages || []), completionImage.dataUrl],
    })
    setBusy('')
    if (response.success) {
      notify.success('Completion photo added', 'The photo has been attached to the maintenance record.')
      setCompletionImage(null)
      refresh()
    } else notify.error('Could not attach photo', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Maintenance"
        subtitle="Review tenant requests, coordinate service providers and record the work and expenses."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Maintenance' }]}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/owner/inspections')}><Camera className="h-4 w-4" /> Inspection compare</Button>
            <Button variant={aiView ? 'secondary' : 'primary'} onClick={() => { const next = new URLSearchParams(params); if (aiView) next.delete('view'); else next.set('view', 'ai'); setParams(next, { replace: true }) }}>
              <Sparkles className="h-4 w-4" /> {aiView ? 'Requests' : 'AI insights'}
            </Button>
          </>
        }
      />

      {aiView ? (
        <div className="card p-4 sm:p-5">
          <PredictiveMaintenance predictions={predictions} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard label="Open requests" value={(stats?.submitted || 0) + (stats?.reviewing || 0) + (stats?.assigned || 0) + (stats?.inProgress || 0)} icon={Wrench} tone="brand" hint={`${stats?.submitted || 0} new`} />
            <StatCard label="In progress" value={stats?.inProgress || 0} icon={Clock3} tone="amber" hint="Work under way" />
            <StatCard label="Completed" value={stats?.completed || 0} icon={CheckCircle2} tone="green" hint="Historical demo records" />
            <StatCard label="Actual expenses" value={INR(stats?.totalExpenses || 0)} icon={MessageSquare} tone="indigo" hint="Across all requests" />
          </div>

          <div className="card mt-4">
            <div className="border-b border-line px-4 pt-3">
              <Tabs tabs={tabs.map((item) => ({ ...item, count: counts[item.value] ?? 0 }))} value={tab} onChange={setTab} />
            </div>
            <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
              <SearchBar value={search} onChange={setSearch} placeholder="Search title, description or category…" className="flex-1" />
              <select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                <option value="all">All categories</option>
                {maintenanceCategories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <select aria-label="Priority" value={priority} onChange={(event) => setPriority(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                <option value="all">All priorities</option>
                {maintenancePriorities.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
          </div>

          <div className="mt-4">
            {loading ? (
              <LoadingState variant="cards" rows={4} />
            ) : filtered.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {filtered.map((request) => (
                  <ComplaintCard key={request.id} complaint={request} perspective="owner" onView={() => setSelectedId(request.id)} />
                ))}
              </div>
            ) : (
              <div className="card"><EmptyState icon={Wrench} title="No maintenance requests" description="There are no requests matching this status and filter combination." /></div>
            )}
          </div>
        </>
      )}

      <Drawer open={Boolean(selected)} onClose={() => setSelectedId(null)} title="Maintenance request" description={selected ? `${selected.category} · ${selected.priority} priority` : ''} size="xl">
        {selected ? (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={selected.status} />
              <Badge tone={selected.priority === 'High' || selected.priority === 'Urgent' ? 'danger' : selected.priority === 'Medium' ? 'warning' : 'success'}>{selected.priority}</Badge>
              <Badge tone="neutral">{selected.category}</Badge>
            </div>
            <h3 className="mt-2.5 font-display text-lg font-bold leading-snug text-ink">{selected.title}</h3>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{selected.description}</p>

            <div className="mt-3 grid gap-2 rounded-xl bg-surface2 p-3 text-[10px] sm:grid-cols-2">
              <p className="flex items-center gap-1.5 text-muted"><MapPin className="h-3.5 w-3.5" /> {selected.property?.title}</p>
              <p className="flex items-center gap-1.5 text-muted"><UserRound className="h-3.5 w-3.5" /> {selected.tenant?.name}</p>
              <p className="flex items-center gap-1.5 text-muted"><Clock3 className="h-3.5 w-3.5" /> Submitted {formatDate(selected.submittedAt?.slice(0, 10))}</p>
              <a href={`tel:${selected.tenant?.phone}`} className="flex items-center gap-1.5 font-medium text-accent"><Phone className="h-3.5 w-3.5" /> {selected.tenant?.phone}</a>
            </div>

            {selected.images?.length ? (
              <div className="mt-4">
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-wider text-muted">Tenant photos</p>
                <div className="grid grid-cols-3 gap-2">
                  {selected.images.map((image, index) => <AuthorizedImage key={index} src={image} alt="Tenant problem photo" className="h-24 w-full rounded-lg border border-line object-cover" />)}
                </div>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-semibold text-ink">Assign a service provider</p>
                <p className="mt-0.5 text-[9px] text-muted">Maintenance providers are coordinated manually; there is no separate provider dashboard.</p>
                <div className="mt-2 space-y-2">
                  <Input label="Provider name" value={provider} onChange={(event) => setProvider(event.target.value)} placeholder="e.g. Senthil Plumbing Works" />
                  <Input label="Phone" value={providerPhone} onChange={(event) => setProviderPhone(event.target.value)} placeholder="+91" />
                  <Select label="Service category" required value={serviceCategory} onChange={(event) => setServiceCategory(event.target.value)} options={maintenanceCategories} placeholder="Select service" />
                  <div className="grid grid-cols-2 gap-2">
                    <Input label="Expected visit date" type="date" required value={visitDate} onChange={(event) => setVisitDate(event.target.value)} />
                    <Input label="Expected visit time" type="time" required value={visitTime} onChange={(event) => setVisitTime(event.target.value)} />
                  </div>
                  <Input label="Estimated expense (₹)" type="number" value={estimate} onChange={(event) => setEstimate(event.target.value)} placeholder="1800" />
                  <Textarea label="Assignment note" rows={2} value={assignmentNote} onChange={(event) => setAssignmentNote(event.target.value)} placeholder="Inspection slot or instructions" />
                  <Button size="sm" className="w-full" onClick={assign} loading={busy === 'assign'}><Wrench className="h-3.5 w-3.5" /> Assign provider</Button>
                </div>
              </div>

              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-semibold text-ink">Expenses & response</p>
                <div className="mt-2 space-y-2">
                  <Input label="Actual expense (₹)" type="number" value={actual} onChange={(event) => setActual(event.target.value)} placeholder="0" />
                  <Textarea label="Message to tenant" rows={3} value={ownerResponse} onChange={(event) => setOwnerResponse(event.target.value)} placeholder="What should the tenant know about the repair?" />
                  <Button size="sm" className="w-full" variant="secondary" onClick={saveExpenses} loading={busy === 'expenses'}>Save expenses & response</Button>
                </div>
                <div className="mt-3 border-t border-line pt-2">
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-muted">Add completion photo</p>
                  <div className="mt-1.5">
                    <ImageUploader label="" value={completionImage} onChange={setCompletionImage} />
                  </div>
                  <Button size="sm" className="mt-2 w-full" variant="secondary" onClick={addCompletionPhoto} loading={busy === 'photo'} disabled={!completionImage}><Camera className="h-3.5 w-3.5" /> Attach photo</Button>
                </div>
              </div>
            </div>

            {selected.afterImages?.length ? (
              <div className="mt-4">
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-wider text-muted">Completion photos</p>
                <div className="grid grid-cols-3 gap-2">
                  {selected.afterImages.map((image, index) => <AuthorizedImage key={index} src={image} alt="Completion photo" className="h-24 w-full rounded-lg border border-line object-cover" />)}
                </div>
              </div>
            ) : null}

            <div className="mt-4 rounded-xl border border-line p-3">
              <p className="text-[10px] font-semibold text-ink">Update status</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {maintenanceStatuses.map((status) => (
                  <button key={status} type="button" onClick={() => changeStatus(status)} disabled={busy === status} className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition ${selected.status === status ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:border-accent/30'}`}>
                    {status}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add a work note…" className="input h-9 flex-1 py-1.5 text-[10.5px]" />
                <Button size="sm" onClick={saveNote} loading={busy === 'note'} disabled={!note.trim()}><Send className="h-3.5 w-3.5" /></Button>
              </div>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Timeline</p>
                <div className="mt-2"><MaintenanceTimeline timeline={selected.timeline || []} /></div>
              </div>
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Work notes</p>
                <p className="mt-2 whitespace-pre-line rounded-lg bg-surface2 p-3 text-[10px] leading-relaxed text-muted">{selected.workNotes || 'No work notes yet.'}</p>
                {selected.ownerResponse ? (
                  <><p className="mt-3 text-[9px] font-semibold uppercase tracking-wider text-muted">Owner response</p><p className="mt-1.5 rounded-lg bg-accent-soft/60 p-2.5 text-[10px] leading-relaxed text-muted">{selected.ownerResponse}</p></>
                ) : null}
                {selected.actualCost || selected.estimatedCost ? (
                  <div className="mt-3 flex gap-2">
                    <div className="flex-1 rounded-lg bg-surface2 p-2"><p className="text-[8.5px] text-muted">Estimated</p><p className="mt-0.5 text-[11px] font-semibold text-ink">{INR(selected.estimatedCost || 0)}</p></div>
                    <div className="flex-1 rounded-lg bg-surface2 p-2"><p className="text-[8.5px] text-muted">Actual</p><p className="mt-0.5 text-[11px] font-semibold text-ink">{INR(selected.actualCost || 0)}</p></div>
                  </div>
                ) : null}
              </div>
            </div>
            <p className="mt-4 border-t border-line pt-3 text-[9px] leading-relaxed text-muted">Status and expense updates are saved to your maintenance log.</p>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
