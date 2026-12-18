import { useMemo, useState } from 'react'
import {
  Building2,
  CalendarDays,
  Eye,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react'
import { getOwnerContacts } from '../../services/userService'
import { listAgreements } from '../../services/agreementService'
import { listEnquiries } from '../../services/enquiryService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import Avatar from '../../components/common/Avatar'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Drawer from '../../components/common/Drawer'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import { formatDate, INR } from '../../utils/format'

export default function TenantsBuyers() {
  usePageTitle('Tenants & buyers')
  const { user } = useAuth()
  const [tab, setTab] = useState('tenants')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [selected, setSelected] = useState(null)
  const { data, loading } = useApi(() => getOwnerContacts(user.id), [user.id])
  const { data: agreements = [] } = useApi(() => listAgreements({ ownerId: user.id }), [user.id])
  const { data: enquiries = [] } = useApi(() => listEnquiries({ ownerId: user.id }), [user.id])

  const tenants = data?.tenants || []
  const buyers = data?.buyers || []

  const filtered = useMemo(() => {
    const source = tab === 'tenants' ? tenants : buyers
    if (!debounced) return source
    const q = debounced.toLowerCase()
    return source.filter((contact) =>
      [contact.name, contact.email, contact.phone, contact.property?.title].join(' ').toLowerCase().includes(q),
    )
  }, [tab, tenants, buyers, debounced])

  const selectedRelationships = useMemo(() => {
    if (!selected) return { agreements: [], enquiries: [] }
    return {
      agreements: agreements.filter((agreement) => agreement.tenantId === selected.id),
      enquiries: enquiries.filter((enquiry) => enquiry.userId === selected.id),
    }
  }, [selected, agreements, enquiries])

  return (
    <div>
      <PageHeader
        title="Tenants & buyers"
        subtitle="See the people connected to your properties, their agreements and enquiry history."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Tenants & buyers' }]}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card p-4"><p className="flex items-center gap-1.5 text-[10px] text-muted"><UserRound className="h-3.5 w-3.5" /> Active tenants</p><p className="mt-1.5 text-xl font-bold text-ink">{tenants.length}</p></div>
        <div className="card p-4"><p className="flex items-center gap-1.5 text-[10px] text-muted"><Users className="h-3.5 w-3.5" /> Connected buyers</p><p className="mt-1.5 text-xl font-bold text-ink">{buyers.length}</p></div>
        <div className="card p-4"><p className="flex items-center gap-1.5 text-[10px] text-muted"><ShieldCheck className="h-3.5 w-3.5" /> Active agreements</p><p className="mt-1.5 text-xl font-bold text-ink">{agreements.filter((item) => item.status === 'Active').length}</p></div>
        <div className="card p-4"><p className="flex items-center gap-1.5 text-[10px] text-muted"><Wallet className="h-3.5 w-3.5" /> Deposits held</p><p className="mt-1.5 text-xl font-bold text-ink">{INR(agreements.filter((item) => item.status === 'Active').reduce((sum, item) => sum + item.securityDeposit, 0), { compact: true })}</p></div>
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'tenants', label: 'Tenants', count: tenants.length },
              { value: 'buyers', label: 'Buyers', count: buyers.length },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        <div className="p-3.5">
          <SearchBar value={search} onChange={setSearch} placeholder={`Search ${tab}…`} />
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        {loading ? (
          <LoadingState variant="table" rows={5} />
        ) : filtered.length ? (
          <div className="table-shell">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{tab === 'tenants' ? 'Tenant' : 'Buyer'}</th>
                  <th>Contact</th>
                  <th>Property</th>
                  {tab === 'tenants' ? <><th>Move in</th><th>Deposit</th><th>Agreement</th></> : <th>Enquiry status</th>}
                  <th className="text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((contact) => (
                  <tr key={contact.id}>
                    <td>
                      <div className="flex items-center gap-2.5">
                        <Avatar name={contact.name} src={contact.avatarUrl} size="sm" />
                        <div><p className="text-[11.5px] font-semibold text-ink">{contact.name}</p><p className="mt-0.5 text-[9.5px] text-muted">Since {formatDate(contact.joinedAt)}</p></div>
                      </div>
                    </td>
                    <td><p className="text-[10.5px] text-ink">{contact.email}</p><p className="mt-0.5 text-[9.5px] text-muted">{contact.phone}</p></td>
                    <td><p className="max-w-[180px] truncate text-[10.5px] text-ink">{contact.property?.title || '—'}</p><p className="mt-0.5 text-[9px] text-muted">{contact.property?.location?.city || ''}</p></td>
                    {tab === 'tenants' ? (
                      <>
                        <td className="whitespace-nowrap text-[10px] text-muted">{formatDate(contact.moveInDate)}</td>
                        <td className="text-[10.5px] font-medium text-ink">{contact.deposit ? INR(contact.deposit) : '—'}</td>
                        <td>{contact.agreement ? <AgreementStatus agreement={contact.agreement} compact /> : <Badge tone="neutral">No agreement</Badge>}</td>
                      </>
                    ) : (
                      <td><StatusBadge status={contact.enquiryStatus} /></td>
                    )}
                    <td><div className="flex justify-end"><Button variant="secondary" size="sm" onClick={() => setSelected(contact)}><Eye className="h-3.5 w-3.5" /> View</Button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={tab === 'tenants' ? UserRound : Users}
            title={`No ${tab} found`}
            description={search ? 'No matches for your search. Try a different name, phone number or property.' : `Connected ${tab} will appear here once there is an agreement or enquiry relationship.`}
          />
        )}
      </div>
      <p className="mt-3 text-[9.5px] text-muted">Contact details are visible to the property owner for relationship management. They are not shown on public listings.</p>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={tab === 'tenants' ? 'Tenant profile' : 'Buyer profile'} description="Relationship details and history" size="lg">
        {selected ? (
          <div>
            <div className="flex items-start gap-3.5">
              <Avatar name={selected.name} src={selected.avatarUrl} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-display text-lg font-bold text-ink">{selected.name}</h3>
                  <Badge tone={tab === 'tenants' ? 'info' : 'neutral'}>{selected.kind}</Badge>
                  {selected.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
                </div>
                <p className="mt-1 text-[10.5px] text-muted">Member since {formatDate(selected.joinedAt)} · {selected.city || 'City not set'}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <a href={`tel:${selected.phone}`} className="btn-secondary btn-sm"><Phone className="h-3.5 w-3.5" /> Call</a>
                  <a href={`mailto:${selected.email}`} className="btn-secondary btn-sm"><Mail className="h-3.5 w-3.5" /> Email</a>
                </div>
              </div>
            </div>

            {selected.property ? (
              <div className="mt-4 rounded-xl border border-line p-3">
                <p className="mb-2 text-[9.5px] font-semibold uppercase tracking-wider text-muted">Assigned property</p>
                <div className="flex items-center gap-2.5">
                  <img src={selected.property.images?.[0]?.url} alt="" className="h-11 w-14 rounded-lg object-cover" />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-ink">{selected.property.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[9px] text-muted"><MapPin className="h-2.5 w-2.5" /> {selected.property.location?.city} · {selected.property.type}</p>
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'tenants' ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Move-in</p><p className="mt-1 text-[10.5px] font-semibold text-ink">{formatDate(selected.moveInDate)}</p></div>
                  <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Move-out / agreement end</p><p className="mt-1 text-[10.5px] font-semibold text-ink">{formatDate(selected.moveOutDate)}</p></div>
                  <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Security deposit</p><p className="mt-1 text-[10.5px] font-semibold text-ink">{INR(selected.deposit)}</p></div>
                  <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Agreement status</p><div className="mt-1">{selected.agreement ? <StatusBadge status={selected.agreement.status} /> : '—'}</div></div>
                </div>
                {selectedRelationships.enquiries.some((enquiry) => enquiry.type === 'Rental enquiry' && enquiry.status === 'Approved' && enquiry.totalMembers) ? (
                  <section className="mt-3 rounded-xl border border-accent/15 bg-accent-soft/40 p-3">
                    <h4 className="text-[10px] font-semibold text-accent">Confirmed occupancy</h4>
                    {selectedRelationships.enquiries.filter((enquiry) => enquiry.type === 'Rental enquiry' && enquiry.status === 'Approved' && enquiry.totalMembers).slice(0, 1).map((enquiry) => (
                      <p key={enquiry.id} className="mt-1 text-[9.5px] text-ink">{enquiry.adultCount} adults · {enquiry.childCount} children · {enquiry.totalMembers} total · {enquiry.occupancyType}</p>
                    ))}
                    <p className="mt-1 text-[8.5px] text-muted">Enquiry approval alone does not activate a rental contract.</p>
                  </section>
                ) : null}
              </>
            ) : (
              <div className="mt-4 rounded-lg bg-surface2 p-3">
                <p className="text-[9px] uppercase tracking-wide text-muted">Latest enquiry</p>
                <div className="mt-1.5 flex items-center justify-between gap-2"><p className="text-[10.5px] text-ink">Property enquiry</p><StatusBadge status={selected.enquiryStatus} /></div>
              </div>
            )}

            <div className="mt-4">
              <h4 className="text-[10.5px] font-bold text-ink">Relationship history</h4>
              <div className="mt-2 space-y-2">
                {selectedRelationships.agreements.length ? selectedRelationships.agreements.map((agreement) => (
                  <div key={agreement.id} className="flex items-start gap-2.5 rounded-lg border border-line p-2.5">
                    <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-medium text-ink">{agreement.title}</p>
                      <p className="mt-0.5 text-[9px] text-muted">{formatDate(agreement.startDate)} – {formatDate(agreement.endDate)} · {INR(agreement.monthlyRent)}/mo</p>
                    </div>
                    <StatusBadge status={agreement.status} />
                  </div>
                )) : null}
                {selectedRelationships.enquiries.length ? selectedRelationships.enquiries.map((enquiry) => (
                  <div key={enquiry.id} className="flex items-start gap-2.5 rounded-lg border border-line p-2.5">
                    <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-1 text-[10px] font-medium text-ink">{enquiry.property?.title || 'Property enquiry'}</p>
                      <p className="mt-0.5 line-clamp-1 text-[9px] text-muted">{enquiry.message}</p>
                    </div>
                    <StatusBadge status={enquiry.status} />
                  </div>
                )) : null}
                {!selectedRelationships.agreements.length && !selectedRelationships.enquiries.length ? (
                  <p className="rounded-lg bg-surface2 px-3 py-4 text-center text-[10px] text-muted">No historical records are available for this contact.</p>
                ) : null}
              </div>
            </div>

            <div className="mt-4 flex gap-2 border-t border-line pt-3">
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => setSelected(null)}>Close</Button>
              <Button size="sm" className="flex-1" onClick={() => { setSelected(null); window.location.href = `mailto:${selected.email}`; }}><Mail className="h-3.5 w-3.5" /> Contact</Button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
