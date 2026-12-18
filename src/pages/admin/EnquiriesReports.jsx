import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CheckCircle2,
  Clock3,
  Eye,
  FileWarning,
  MessageSquareWarning,
  Search,
  ShieldAlert,
  UserCheck,
  UserRound,
  Wallet,
} from 'lucide-react'
import { listEnquiries, listReports, updateReport } from '../../services/enquiryService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import Textarea from '../../components/common/Textarea'
import Select from '../../components/common/Select'
import { formatDate, formatDateTime } from '../../utils/format'
import { notify } from '../../components/common/Toast'

const reviewers = ['Arjun Mehta', 'Meera Joshi', 'Sanjay Pillai']

const kindIcon = {
  'Property report': FileWarning,
  'Payment dispute': Wallet,
  'User complaint': MessageSquareWarning,
  'Document report': FileWarning,
}

const statusFilters = [
  { value: 'all', label: 'All statuses' },
  { value: 'Open', label: 'Open' },
  { value: 'In Review', label: 'In review' },
  { value: 'Resolved', label: 'Resolved' },
]

export default function EnquiriesReports() {
  usePageTitle('Enquiries & reports')
  const [mode, setMode] = useState('reports')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [status, setStatus] = useState('all')
  const [kind, setKind] = useState('all')
  const [selected, setSelected] = useState(null)
  const [selectedEnquiry, setSelectedEnquiry] = useState(null)
  const [assignee, setAssignee] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [resolveOpen, setResolveOpen] = useState(false)

  const { data: reports = [], loading, reload } = useApi(() => listReports({ status, search: debounced }), [status, debounced])
  const { data: enquiries = [], loading: enquiriesLoading } = useApi(() => listEnquiries({ search: debounced }), [debounced])

  useEffect(() => {
    if (selected) {
      setAssignee(selected.assignedTo || '')
      setNotes(selected.resolutionNotes || '')
    }
  }, [selected])

  const filteredReports = useMemo(
    () => (kind === 'all' ? reports : reports.filter((report) => report.kind === kind)),
    [reports, kind],
  )

  const stats = useMemo(
    () => ({
      open: reports.filter((report) => report.status === 'Open').length,
      review: reports.filter((report) => report.status === 'In Review').length,
      resolved: reports.filter((report) => report.status === 'Resolved').length,
      high: reports.filter((report) => report.priority === 'High' && report.status !== 'Resolved').length,
    }),
    [reports],
  )

  const saveReview = async (nextStatus) => {
    if (!selected) return
    if (nextStatus === 'Resolved' && !notes.trim()) {
      notify.error('Add resolution notes', 'A resolution note is required before closing a report.')
      setResolveOpen(false)
      return
    }
    setSaving(true)
    const response = await updateReport(selected.id, {
      status: nextStatus,
      assignedTo: assignee,
      resolutionNotes: notes.trim(),
    })
    setSaving(false)
    if (response.success) {
      notify.success(nextStatus === 'Resolved' ? 'Report resolved' : 'Report updated', 'The demo report record has been updated.')
      setResolveOpen(false)
      const updated = { ...selected, status: nextStatus, assignedTo: assignee, resolutionNotes: notes.trim() }
      setSelected(updated)
      reload()
    } else {
      notify.error('Could not update report', response.message)
    }
  }

  return (
    <div>
      <PageHeader
        title="Enquiries & reports"
        subtitle="Handle user complaints, property reports, payment disputes and document issues in one review queue."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Enquiries & reports' }]}
        actions={<Button variant="secondary" onClick={() => { reload() }}><Clock3 className="h-4 w-4" /> Refresh queue</Button>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Open reports" value={stats.open} icon={ShieldAlert} tone="red" hint="Awaiting first action" />
        <StatCard label="In review" value={stats.review} icon={Clock3} tone="amber" hint="Assigned to a reviewer" />
        <StatCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="green" hint="Closed demo cases" />
        <StatCard label="High priority" value={stats.high} icon={FileWarning} tone="indigo" hint="Needs attention" />
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line px-4 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1">
            <button type="button" onClick={() => setMode('reports')} className={`border-b-2 px-3 py-2.5 text-[11.5px] font-semibold ${mode === 'reports' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}>
              Reports & disputes <span className="ml-1 rounded-full bg-surface2 px-1.5 py-0.5 text-[9px]">{reports.length}</span>
            </button>
            <button type="button" onClick={() => setMode('enquiries')} className={`border-b-2 px-3 py-2.5 text-[11.5px] font-semibold ${mode === 'enquiries' ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-ink'}`}>
              Platform enquiries <span className="ml-1 rounded-full bg-surface2 px-1.5 py-0.5 text-[9px]">{enquiries.length}</span>
            </button>
          </div>
          <p className="mb-2 text-[9px] text-muted sm:mb-0">Admin can review metadata; banking confirmation is never automatic.</p>
        </div>

        <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder={mode === 'reports' ? 'Search reports, people or property…' : 'Search enquiries by person, email or message…'} className="flex-1" />
          {mode === 'reports' ? (
            <>
              <select aria-label="Report kind" value={kind} onChange={(event) => setKind(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                <option value="all">All report types</option>
                <option value="User complaint">User complaints</option>
                <option value="Property report">Property reports</option>
                <option value="Payment dispute">Payment disputes</option>
                <option value="Document report">Document reports</option>
              </select>
              <select aria-label="Report status" value={status} onChange={(event) => setStatus(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
                {statusFilters.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </>
          ) : null}
        </div>
      </div>

      {mode === 'reports' ? (
        <div className="card mt-4 overflow-hidden">
          {loading ? (
            <LoadingState variant="table" rows={5} />
          ) : filteredReports.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No reports in this view" description="Try clearing the status or type filters. There are no matching demo reports." />
          ) : (
            <div className="table-shell">
              <table className="data-table min-w-[900px]">
                <thead>
                  <tr>
                    <th>Report</th>
                    <th>Type</th>
                    <th>Property</th>
                    <th>Reported by</th>
                    <th>Priority</th>
                    <th>Assigned</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReports.map((report) => {
                    const Icon = kindIcon[report.kind] || MessageSquareWarning
                    return (
                      <tr key={report.id}>
                        <td>
                          <div className="flex min-w-[280px] items-start gap-2.5">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger"><Icon className="h-3.5 w-3.5" /></span>
                            <div>
                              <p className="max-w-[280px] text-[11.5px] font-semibold text-ink">{report.subject}</p>
                              <p className="mt-0.5 max-w-[290px] truncate text-[9.5px] text-muted">{report.description}</p>
                              <p className="mt-0.5 text-[9px] text-muted/80">{formatDate(report.createdAt)}</p>
                            </div>
                          </div>
                        </td>
                        <td><Badge tone="neutral">{report.kind}</Badge></td>
                        <td><p className="max-w-[150px] truncate text-[10.5px] text-ink">{report.property?.title || '—'}</p></td>
                        <td><p className="text-[10.5px] text-ink">{report.reporterName}</p></td>
                        <td><Badge tone={report.priority === 'High' ? 'danger' : report.priority === 'Medium' ? 'warning' : 'neutral'}>{report.priority}</Badge></td>
                        <td className="text-[10.5px] text-muted">{report.assignedTo || 'Unassigned'}</td>
                        <td><StatusBadge status={report.status} /></td>
                        <td>
                          <div className="flex justify-end">
                            <Button variant="secondary" size="sm" onClick={() => setSelected(report)}><Eye className="h-3.5 w-3.5" /> Review</Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card mt-4 overflow-hidden">
          {enquiriesLoading ? (
            <LoadingState variant="table" rows={5} />
          ) : enquiries.length === 0 ? (
            <EmptyState icon={Search} title="No enquiries found" description="Platform property enquiries will appear here." />
          ) : (
            <div className="table-shell">
              <table className="data-table min-w-[820px]">
                <thead><tr><th>Contact</th><th>Property</th><th>Type</th><th>Message</th><th>Created</th><th>Status</th><th className="text-right">View</th></tr></thead>
                <tbody>
                  {enquiries.map((enquiry) => (
                    <tr key={enquiry.id}>
                      <td><p className="text-[11.5px] font-semibold text-ink">{enquiry.name}</p><p className="mt-0.5 text-[9.5px] text-muted">{enquiry.email}</p></td>
                      <td><p className="max-w-[180px] truncate text-[10.5px]">{enquiry.property?.title || '—'}</p></td>
                      <td><Badge tone={enquiry.type === 'Rental enquiry' ? 'info' : 'neutral'}>{enquiry.type}</Badge></td>
                      <td><p className="line-clamp-2 max-w-[240px] text-[10px] leading-relaxed text-muted">{enquiry.message}</p></td>
                      <td className="whitespace-nowrap text-[10px] text-muted">{formatDate(enquiry.createdAt)}</td>
                      <td><StatusBadge status={enquiry.status} /></td>
                      <td><div className="flex justify-end"><button type="button" onClick={() => setSelectedEnquiry(enquiry)} className="btn-icon h-8 w-8" aria-label="View enquiry"><Eye className="h-4 w-4" /></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Review report" description={selected?.kind} size="lg">
        {selected ? (
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={selected.status} />
              <Badge tone={selected.priority === 'High' ? 'danger' : selected.priority === 'Medium' ? 'warning' : 'neutral'}>{selected.priority} priority</Badge>
              <Badge tone="neutral">{selected.kind}</Badge>
            </div>
            <h3 className="mt-3 font-display text-lg font-bold leading-snug text-ink">{selected.subject}</h3>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{selected.description}</p>

            <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-surface2 p-3 text-[10.5px]">
              <div><p className="text-muted">Reported by</p><p className="mt-0.5 font-medium text-ink">{selected.reporterName}</p></div>
              <div><p className="text-muted">Received</p><p className="mt-0.5 font-medium text-ink">{formatDateTime(selected.createdAt)}</p></div>
              <div><p className="text-muted">Property</p><p className="mt-0.5 font-medium text-ink">{selected.property?.title || '—'}</p></div>
              <div><p className="text-muted">Reference</p><p className="mt-0.5 font-medium uppercase text-ink">{selected.id}</p></div>
            </div>

            {selected.kind === 'Property report' && selected.property ? (
              <Link to={`/admin/properties?open=${selected.propertyId}`} className="mt-3 inline-flex text-[10.5px] font-semibold text-accent hover:underline">Open property record →</Link>
            ) : null}

            {selected.kind === 'Payment dispute' ? (
              <div className="mt-3 flex gap-2 rounded-lg border border-warning/20 bg-warning-soft p-3">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                <p className="text-[9.5px] leading-relaxed text-warning">Admin can review payment metadata only. Do not claim that a bank transaction has been verified automatically. Resolve disputes using evidence supplied by both parties.</p>
              </div>
            ) : null}

            <div className="mt-5 space-y-3">
              <Select label="Assign reviewer" value={assignee} onChange={(event) => setAssignee(event.target.value)} placeholder="Unassigned">
                {reviewers.map((reviewer) => <option key={reviewer} value={reviewer}>{reviewer}</option>)}
              </Select>
              <Textarea
                label="Resolution notes"
                rows={4}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Record the evidence reviewed, actions taken and outcome. Required before closing."
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              <Button variant="secondary" onClick={() => saveReview('In Review')} loading={saving}><UserCheck className="h-4 w-4" /> Save & assign</Button>
              {selected.status !== 'Resolved' ? (
                <Button onClick={() => setResolveOpen(true)} disabled={!notes.trim()}><CheckCircle2 className="h-4 w-4" /> Resolve & close</Button>
              ) : (
                <Button variant="secondary" onClick={() => saveReview('Open')}>Reopen report</Button>
              )}
            </div>
            {selected.resolvedAt ? <p className="mt-2 text-[9.5px] text-muted">Resolved {formatDateTime(selected.resolvedAt)}</p> : null}
          </div>
        ) : null}
      </Drawer>

      <Drawer open={Boolean(selectedEnquiry)} onClose={() => setSelectedEnquiry(null)} title="Enquiry details" description="Read-only platform record" size="md">
        {selectedEnquiry ? (
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-ink">{selectedEnquiry.property?.title}</h3>
              <StatusBadge status={selectedEnquiry.status} />
            </div>
            <div className="mt-3 rounded-xl border border-line p-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">{selectedEnquiry.name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                <div><p className="text-[11.5px] font-semibold text-ink">{selectedEnquiry.name}</p><p className="text-[9.5px] text-muted">{selectedEnquiry.email} · {selectedEnquiry.phone}</p></div>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-line rounded-lg bg-surface2 p-3 text-[11px] leading-relaxed text-muted">{selectedEnquiry.message}</p>
            <div className="mt-4 space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Status history</p>
              {selectedEnquiry.history?.map((event, index) => (
                <div key={index} className="flex items-center gap-2 text-[10px] text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" /> {event.status} <span className="text-muted/70">· {formatDateTime(event.at)}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <Link to={`/admin/properties?open=${selectedEnquiry.propertyId}`} className="text-[10.5px] font-semibold text-accent hover:underline">Open property record →</Link>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        onConfirm={() => saveReview('Resolved')}
        loading={saving}
        tone="primary"
        title="Close this report?"
        description="The report will be marked resolved with your resolution notes. This closes the demo review case."
        confirmLabel="Resolve & close"
      />
    </div>
  )
}
