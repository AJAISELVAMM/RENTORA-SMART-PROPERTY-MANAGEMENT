import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  BadgeIndianRupee,
  CalendarCheck,
  CalendarDays,
  CalendarX2,
  Clock3,
  Eye,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Send,
  UserRound,
} from 'lucide-react'
import { addEnquiryNote, listEnquiries, respondToVisit, scheduleVisit, updateEnquiryStatus } from '../../services/enquiryService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Drawer from '../../components/common/Drawer'
import Avatar from '../../components/common/Avatar'
import Textarea from '../../components/common/Textarea'
import Input from '../../components/common/Input'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { formatDate, formatDateTime, priceShort } from '../../utils/format'
import { notify } from '../../components/common/Toast'

const statuses = ['New', 'Contacted', 'Visit Scheduled', 'Visit Accepted', 'Negotiation', 'Information Requested', 'Approved', 'Rejected', 'Closed']

export default function OwnerEnquiries() {
  usePageTitle('Enquiries')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [status, setStatus] = useState('all')
  const [selectedId, setSelectedId] = useState(() => params.get('enquiry'))
  const [note, setNote] = useState('')
  const [visitDate, setVisitDate] = useState('')
  const [visitNotes, setVisitNotes] = useState('')
  const [busy, setBusy] = useState('')
  const { data: enquiries = [], loading, reload } = useApi(() => listEnquiries({ ownerId: user.id, search: debounced }), [user.id, debounced])

  useEffect(() => {
    const paramId = params.get('enquiry')
    if (paramId) setSelectedId(paramId)
  }, [params])

  useEffect(() => {
    const selected = enquiries.find((item) => item.id === selectedId)
    if (selected) {
      setVisitDate(selected.visitDate ? selected.visitDate.slice(0, 16) : '')
      setVisitNotes('')
    }
  }, [selectedId, enquiries])

  const counts = useMemo(() => ({
    all: enquiries.length,
    rental: enquiries.filter((item) => item.type === 'Rental enquiry').length,
    buyer: enquiries.filter((item) => item.type === 'Buyer enquiry').length,
    new: enquiries.filter((item) => item.status === 'New').length,
    visits: enquiries.filter((item) => item.status === 'Visit Scheduled').length,
  }), [enquiries])

  const filtered = useMemo(() => {
    let items = [...enquiries]
    if (tab === 'rental') items = items.filter((item) => item.type === 'Rental enquiry')
    if (tab === 'buyer') items = items.filter((item) => item.type === 'Buyer enquiry')
    if (status !== 'all') items = items.filter((item) => item.status === status)
    return items
  }, [enquiries, tab, status])

  const selected = enquiries.find((item) => item.id === selectedId) || null

  const applyStatus = async (nextStatus) => {
    if (!selected) return
    setBusy('status')
    const response = await updateEnquiryStatus(selected.id, nextStatus)
    setBusy('')
    if (response.success) {
      notify.success('Enquiry updated', response.message)
      reload()
    } else notify.error('Could not update enquiry', response.message)
  }

  const saveNote = async () => {
    if (!note.trim()) return
    setBusy('note')
    const response = await addEnquiryNote(selected.id, note, user.name)
    setBusy('')
    if (response.success) {
      setNote('')
      notify.success('Note added')
      reload()
    } else notify.error('Could not add note', response.message)
  }

  const saveVisit = async () => {
    if (!visitDate) {
      notify.error('Choose a visit date', 'Select the date and time for the scheduled visit.')
      return
    }
    setBusy('visit')
    const response = await scheduleVisit(selected.id, { date: visitDate, notes: visitNotes })
    setBusy('')
    if (response.success) {
      notify.success('Visit scheduled', 'The enquiry status is now Visit Scheduled and the visitor has been notified.')
      reload()
    } else notify.error('Could not schedule visit', response.message)
  }

  const handleVisitDecision = async (action) => {
    if (!selected) return
    setBusy(`visit-${action}`)
    const response = await respondToVisit(selected.id, {
      action,
      ownerNotes: visitNotes || (action === 'accept' ? 'Visit confirmed by owner.' : 'Visit request declined by owner.'),
      visitDate: visitDate || selected.visitDate || null,
    })
    setBusy('')
    if (response.success) {
      notify.success(action === 'accept' ? 'Visit accepted' : 'Visit rejected', response.message)
      reload()
    } else notify.error('Could not update visit request', response.message)
  }

  const closeDrawer = () => {
    setSelectedId(null)
    if (params.has('enquiry')) {
      params.delete('enquiry')
      setParams(params, { replace: true })
    }
  }

  return (
    <div>
      <PageHeader
        title="Enquiries"
        subtitle="Respond to rental and buyer enquiries, schedule visits and keep a clear contact history."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Enquiries' }]}
        actions={<Button variant="secondary" onClick={reload}><Clock3 className="h-4 w-4" /> Refresh</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card p-4"><p className="text-[9.5px] text-muted">All enquiries</p><p className="mt-1 text-xl font-bold text-ink">{counts.all}</p></div>
        <div className="card p-4"><p className="text-[9.5px] text-muted">New / unread</p><p className="mt-1 text-xl font-bold text-accent">{counts.new}</p></div>
        <div className="card p-4"><p className="text-[9.5px] text-muted">Visits scheduled</p><p className="mt-1 text-xl font-bold text-warning">{counts.visits}</p></div>
        <div className="card p-4"><p className="text-[9.5px] text-muted">Rental vs buyer</p><p className="mt-1 text-xl font-bold text-ink">{counts.rental} <span className="text-xs font-medium text-muted">/ {counts.buyer}</span></p></div>
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'all', label: 'All enquiries', count: counts.all },
              { value: 'rental', label: 'Rental enquiries', count: counts.rental },
              { value: 'buyer', label: 'Buyer enquiries', count: counts.buyer },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search contact, message or property…" className="flex-1" />
          <select aria-label="Enquiry status" value={status} onChange={(event) => setStatus(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
            <option value="all">All statuses</option>
            {statuses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        {loading ? (
          <LoadingState variant="table" rows={5} />
        ) : filtered.length ? (
          <div className="table-shell">
            <table className="data-table min-w-[860px]">
              <thead><tr><th>Contact</th><th>Property</th><th>Type</th><th>Message</th><th>Received</th><th>Status</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {filtered.map((enquiry) => (
                  <tr key={enquiry.id}>
                    <td>
                      <div className="flex min-w-[170px] items-center gap-2.5">
                        <Avatar name={enquiry.name} size="sm" />
                        <div><p className="text-[11px] font-semibold text-ink">{enquiry.name}</p><p className="mt-0.5 text-[9px] text-muted">{enquiry.phone}</p></div>
                      </div>
                    </td>
                    <td><p className="max-w-[190px] truncate text-[10.5px] text-ink">{enquiry.property?.title || '—'}</p><p className="mt-0.5 text-[9px] font-medium text-accent">{enquiry.property ? priceShort(enquiry.property) : ''}</p></td>
                    <td><Badge tone={enquiry.type === 'Rental enquiry' ? 'info' : 'neutral'}>{enquiry.type.replace(' enquiry', '')}</Badge></td>
                    <td><p className="line-clamp-2 max-w-[240px] text-[10px] leading-relaxed text-muted">{enquiry.message}</p></td>
                    <td className="whitespace-nowrap text-[10px] text-muted">{formatDate(enquiry.createdAt)}</td>
                    <td><StatusBadge status={enquiry.status} /></td>
                    <td><div className="flex justify-end"><Button variant="secondary" size="sm" onClick={() => setSelectedId(enquiry.id)}><Eye className="h-3.5 w-3.5" /> View</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={MessageSquare} title="No enquiries in this view" description="Try another type or status filter. New enquiries from tenants and buyers will appear here." />
        )}
      </div>

      <Drawer open={Boolean(selected)} onClose={closeDrawer} title={selected?.visitDate ? 'Visit request details' : 'Enquiry details'} description={selected ? `Received ${formatDate(selected.createdAt)}` : ''} size="lg">
        {selected ? (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar name={selected.name} size="lg" />
                <div><h3 className="font-display text-base font-bold text-ink">{selected.name}</h3><p className="mt-0.5 text-[10px] text-muted">{selected.type} · {selected.email}</p></div>
              </div>
              <StatusBadge status={selected.status} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`tel:${selected.phone}`} className="btn-secondary btn-sm"><Phone className="h-3.5 w-3.5" /> {selected.phone}</a>
              <a href={`mailto:${selected.email}`} className="btn-secondary btn-sm"><Mail className="h-3.5 w-3.5" /> Email</a>
            </div>

            <div className="mt-4 rounded-xl border border-line p-3">
              <div className="flex items-center gap-2.5">
                <img src={selected.property?.coverImage} alt="" className="h-12 w-16 rounded-lg object-cover" />
                <div className="min-w-0"><p className="truncate text-[11px] font-semibold text-ink">{selected.property?.title}</p><p className="mt-0.5 flex items-center gap-1 text-[9px] text-muted"><MapPin className="h-2.5 w-2.5" /> {selected.property?.location?.city} · {priceShort(selected.property)}</p></div>
              </div>
            </div>

            {selected.visitDate ? (
              <section className="mt-4 rounded-xl border border-accent/20 bg-accent-soft/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                    <CalendarCheck className="h-3.5 w-3.5" /> Property visit request
                  </p>
                  <StatusBadge status={selected.status} />
                </div>
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2 text-[10px]">
                  <div className="rounded-lg bg-surface px-2.5 py-2">
                    <p className="text-muted">Requested visit date</p>
                    <p className="mt-0.5 font-semibold text-ink">{formatDateTime(selected.visitDate)}</p>
                  </div>
                  <div className="rounded-lg bg-surface px-2.5 py-2">
                    <p className="text-muted">Visitor</p>
                    <p className="mt-0.5 font-semibold text-ink">{selected.name} · {selected.phone || selected.email}</p>
                  </div>
                </div>
                {!['Rejected', 'Closed'].includes(selected.status) ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selected.status !== 'Visit Accepted' ? (
                      <Button size="sm" onClick={() => handleVisitDecision('accept')} loading={busy === 'visit-accept'}>
                        <CalendarCheck className="h-3.5 w-3.5" /> Accept visit
                      </Button>
                    ) : null}
                    {selected.status === 'Visit Accepted' && selected.type === 'Buyer enquiry' ? (
                      <Button
                        size="sm"
                        onClick={() =>
                          navigate(
                            selected.purchaseId
                              ? `/owner/purchases?purchase=${selected.purchaseId}`
                              : `/owner/visits?visit=${selected.id}`,
                          )
                        }
                      >
                        <BadgeIndianRupee className="h-3.5 w-3.5" /> Discuss Purchase
                      </Button>
                    ) : null}
                    <Button size="sm" variant="danger" onClick={() => handleVisitDecision('reject')} loading={busy === 'visit-reject'}>
                      <CalendarX2 className="h-3.5 w-3.5" /> Reject visit
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}

            <div className="mt-4 rounded-xl bg-surface2 p-3">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Message</p>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink">{selected.message}</p>
            </div>

            {selected.type === 'Rental enquiry' && selected.totalMembers ? (
              <section className="mt-4 rounded-xl border border-accent/15 bg-accent-soft/40 p-3">
                <h4 className="text-[10px] font-semibold uppercase tracking-wider text-accent">Rental enquiry details</h4>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                  {[['Adults', selected.adultCount], ['Children', selected.childCount], ['Total members', selected.totalMembers], ['Occupancy type', selected.occupancyType], ['Expected move-in', selected.expectedMoveInDate ? formatDate(selected.expectedMoveInDate) : 'Not specified']].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-surface px-2.5 py-2"><p className="text-muted">{label}</p><p className="mt-0.5 font-semibold text-ink">{value}</p></div>
                  ))}
                </div>
                {selected.additionalRequirements ? <div className="mt-2 rounded-lg bg-surface px-2.5 py-2"><p className="text-[9px] text-muted">Additional requirements</p><p className="mt-0.5 text-[10px] text-ink">{selected.additionalRequirements}</p></div> : null}
                <p className="mt-2 text-[8.5px] leading-relaxed text-muted">Approving this enquiry does not create an active rental contract.</p>
              </section>
            ) : null}

            <div className="mt-4">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Update status</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {statuses.map((item) => (
                  <button key={item} type="button" onClick={() => applyStatus(item)} disabled={busy === 'status'} className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-medium transition ${selected.status === item ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:border-accent/30'}`}>
                    {item}
                  </button>
                ))}
              </div>
            </div>

            {selected.type === 'Rental enquiry' && !['Approved', 'Rejected'].includes(selected.status) ? (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
                <Button size="sm" onClick={() => applyStatus('Approved')} loading={busy === 'status'}>Approve enquiry</Button>
                <Button size="sm" variant="danger" onClick={() => applyStatus('Rejected')} loading={busy === 'status'}>Reject enquiry</Button>
                <Button size="sm" variant="secondary" onClick={() => applyStatus('Information Requested')} loading={busy === 'status'}>Request information</Button>
              </div>
            ) : null}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-ink"><CalendarDays className="h-3.5 w-3.5 text-accent" /> Schedule a visit</p>
                <Input label="Date & time" type="datetime-local" className="mt-2" value={visitDate} onChange={(event) => setVisitDate(event.target.value)} />
                <Textarea label="Note (optional)" rows={2} className="mt-2" value={visitNotes} onChange={(event) => setVisitNotes(event.target.value)} placeholder="Meeting point or instructions" />
                <Button size="sm" className="mt-2 w-full" onClick={saveVisit} loading={busy === 'visit'}><CalendarDays className="h-3.5 w-3.5" /> Save visit</Button>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-ink"><MessageSquare className="h-3.5 w-3.5 text-accent" /> Add a contact note</p>
                <Textarea label="Note" rows={4} className="mt-2" value={note} onChange={(event) => setNote(event.target.value)} placeholder="What was discussed? Next steps?" />
                <Button size="sm" className="mt-2 w-full" onClick={saveNote} loading={busy === 'note'} disabled={!note.trim()}><Send className="h-3.5 w-3.5" /> Add note</Button>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Contact history</p>
              <div className="mt-2 space-y-2">
                {selected.notes?.length ? selected.notes.map((item) => (
                  <div key={item.id} className="rounded-lg border border-line p-2.5">
                    <p className="text-[10px] leading-relaxed text-ink">{item.text}</p>
                    <p className="mt-1 text-[8.5px] text-muted">{item.author} · {formatDateTime(item.at)}</p>
                  </div>
                )) : <p className="rounded-lg bg-surface2 px-3 py-3 text-center text-[10px] text-muted">No notes yet. Add the first contact note above.</p>}
              </div>
            </div>

            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Status history</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {selected.history?.map((event, index) => (
                  <span key={index} className="inline-flex items-center gap-1 rounded-full bg-surface2 px-2 py-1 text-[8.5px] text-muted"><Clock3 className="h-2.5 w-2.5" /> {event.status} · {formatDate(event.at)}</span>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
