import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, CheckCircle2, Clock3, Info, Phone, Plus, Wrench } from 'lucide-react'
import { createMaintenance, listMaintenance } from '../../services/maintenanceService'
import { getTenantDashboard } from '../../services/analyticsService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Tabs from '../../components/common/Tabs'
import ComplaintCard from '../../components/maintenance/ComplaintCard'
import ComplaintForm from '../../components/maintenance/ComplaintForm'
import MaintenanceTimeline from '../../components/maintenance/MaintenanceTimeline'
import Modal from '../../components/common/Modal'
import Drawer from '../../components/common/Drawer'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import AuthorizedImage from '../../components/common/AuthorizedImage'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { formatDate, INR } from '../../utils/format'

const tabs = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
]

export default function TenantMaintenance() {
  usePageTitle('Maintenance')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [saving, setSaving] = useState(false)
  const { data: requests = [], loading, reload } = useApi(() => listMaintenance({ tenantId: user.id }), [user.id])
  const { data: dashboard } = useApi(() => getTenantDashboard(user.id), [user.id])
  const property = dashboard?.property
  const selected = requests.find((item) => item.id === selectedId) || null

  const filtered = useMemo(() => {
    if (tab === 'open') return requests.filter((item) => ['Submitted', 'Reviewing', 'Assigned'].includes(item.status))
    if (tab === 'progress') return requests.filter((item) => item.status === 'In Progress')
    if (tab === 'completed') return requests.filter((item) => item.status === 'Completed')
    return requests
  }, [requests, tab])

  const counts = {
    all: requests.length,
    open: requests.filter((item) => ['Submitted', 'Reviewing', 'Assigned'].includes(item.status)).length,
    progress: requests.filter((item) => item.status === 'In Progress').length,
    completed: requests.filter((item) => item.status === 'Completed').length,
  }

  const submit = async (values) => {
    setSaving(true)
    const response = await createMaintenance(user.id, values)
    setSaving(false)
    if (response.success) {
      notify.success('Maintenance request submitted', 'The owner can now review your request and respond.')
      setCreateOpen(false)
      reload()
    } else notify.error('Could not submit request', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Maintenance"
        subtitle="Report an issue with photos, then follow the owner’s response and completion updates."
        breadcrumbs={[{ label: 'Tenant', href: '/user/dashboard' }, { label: 'Maintenance' }]}
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Raise request</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="All requests" value={counts.all} icon={Wrench} tone="brand" hint="Your request history" />
        <StatCard label="Awaiting review" value={counts.open} icon={Clock3} tone="amber" hint="Owner action pending" />
        <StatCard label="In progress" value={counts.progress} icon={Wrench} tone="indigo" hint="Work under way" />
        <StatCard label="Completed" value={counts.completed} icon={CheckCircle2} tone="green" hint="Resolved requests" />
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs tabs={tabs.map((item) => ({ ...item, count: counts[item.value] }))} value={tab} onChange={setTab} />
        </div>
        <div className="flex items-start gap-2 p-3.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="text-[10px] leading-relaxed text-muted">A request is visible to you and your property owner. Upload clear photos and avoid sharing unnecessary personal information. Emergencies should be reported through appropriate local services.</p>
        </div>
      </div>

      <div className="mt-4">
        {loading ? (
          <LoadingState variant="cards" rows={3} />
        ) : filtered.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {filtered.map((request) => <ComplaintCard key={request.id} complaint={request} perspective="tenant" onView={() => setSelectedId(request.id)} />)}
          </div>
        ) : (
          <div className="card"><EmptyState icon={Wrench} title="No maintenance requests" description={tab === 'all' ? 'Raise a request if something in your home needs attention.' : 'There are no requests in this status.'} action={<Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Raise request</Button>} /></div>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Raise a maintenance request"
        description={property ? `For ${property.title}` : 'Select your property'}
        size="md"
      >
        {property ? (
          <ComplaintForm properties={[property]} defaultPropertyId={property.id} onSubmit={submit} submitting={saving} />
        ) : (
          <div className="text-center">
            <p className="text-[11px] text-muted">No active property is linked to this account.</p>
            <Button className="mt-3" onClick={() => { setCreateOpen(false); navigate('/user/discover') }}>Browse rentals</Button>
          </div>
        )}
      </Modal>

      <Drawer open={Boolean(selected)} onClose={() => setSelectedId(null)} title="Maintenance request" description={selected ? `${selected.category} · ${selected.priority} priority` : ''} size="lg">
        {selected ? (
          <div>
            <div className="flex flex-wrap items-center gap-1.5"><StatusBadge status={selected.status} /><Badge tone={selected.priority === 'High' || selected.priority === 'Urgent' ? 'danger' : 'warning'}>{selected.priority}</Badge></div>
            <h3 className="mt-2.5 font-display text-lg font-bold leading-snug text-ink">{selected.title}</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">{selected.description}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-3 text-[10px]">
              <div><p className="text-muted">Property</p><p className="mt-0.5 font-medium text-ink">{selected.property?.title}</p></div>
              <div><p className="text-muted">Submitted</p><p className="mt-0.5 font-medium text-ink">{formatDate(selected.submittedAt?.slice(0, 10))}</p></div>
            </div>

            {selected.images?.length ? (
              <div className="mt-4"><p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Your photos</p><div className="mt-2 grid grid-cols-3 gap-2">{selected.images.map((image, index) => <AuthorizedImage key={index} src={image} alt="Maintenance photo" className="h-24 w-full rounded-lg border border-line object-cover" />)}</div></div>
            ) : null}

            <div className="mt-4 rounded-xl border border-line p-3">
              <p className="text-[10px] font-semibold text-ink">Owner response</p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">{selected.ownerResponse || 'The owner has not added a response yet.'}</p>
              {selected.assignedProvider ? (
                <div className="mt-3 rounded-lg border border-accent/20 bg-accent-soft/50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-accent">Worker assigned</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                    <p><span className="text-muted">Worker</span><br /><strong className="text-ink">{selected.assignedProvider}</strong></p>
                    <p><span className="text-muted">Mobile</span><br /><strong className="text-ink">{selected.providerPhone}</strong></p>
                    <p><span className="text-muted">Service</span><br /><strong className="text-ink">{selected.assignedServiceCategory || selected.category}</strong></p>
                    <p><span className="text-muted">Visit</span><br /><strong className="text-ink">{selected.expectedVisitDate ? formatDate(selected.expectedVisitDate) : 'To be confirmed'} {selected.expectedVisitTime || ''}</strong></p>
                  </div>
                  {selected.providerPhone ? (
                    <a
                      href={`tel:+91${selected.providerPhone.replace(/\D/g, '').replace(/^91/, '')}`}
                      className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[10px] font-semibold text-white"
                    >
                      <Phone className="h-3.5 w-3.5" /> Call worker
                    </a>
                  ) : null}
                </div>
              ) : null}
              {(selected.actualCost > 0 || selected.estimatedCost > 0) ? <div className="mt-2 flex gap-2"><span className="rounded bg-surface2 px-2 py-1 text-[9px] text-muted">Estimated {INR(selected.estimatedCost || 0)}</span><span className="rounded bg-surface2 px-2 py-1 text-[9px] text-muted">Actual {INR(selected.actualCost || 0)}</span></div> : null}
            </div>

            {selected.afterImages?.length ? (
              <div className="mt-4"><p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted"><Camera className="h-3 w-3" /> Completion photos</p><div className="mt-2 grid grid-cols-3 gap-2">{selected.afterImages.map((image, index) => <AuthorizedImage key={index} src={image} alt="Completion photo" className="h-24 w-full rounded-lg border border-line object-cover" />)}</div></div>
            ) : null}

            <div className="mt-4">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Timeline</p>
              <div className="mt-2"><MaintenanceTimeline timeline={selected.timeline || []} /></div>
            </div>
            <div className="mt-4 flex justify-between border-t border-line pt-3"><Button size="sm" variant="secondary" onClick={() => setSelectedId(null)}>Close</Button><Button size="sm" variant="ghost" onClick={() => navigate('/user/documents')}>Related documents</Button></div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
