import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BadgeCheck,
  Ban,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  Filter,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { getAdminUserStats, getUser, listUsers, setUserStatus, verifyUser } from '../../services/userService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import Pagination from '../../components/common/Pagination'
import Avatar from '../../components/common/Avatar'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Button from '../../components/common/Button'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { notify } from '../../components/common/Toast'
import { formatDate, fromNow } from '../../utils/format'
import { exportCsv } from '../../utils/export'

const roleBadge = {
  owner: 'badge bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/15 dark:bg-teal-950/30 dark:text-teal-300',
  tenant: 'badge bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15 dark:bg-rose-950/30 dark:text-rose-300',
  buyer: 'badge bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/15 dark:bg-indigo-950/30 dark:text-indigo-300',
}

export default function UserManagement() {
  usePageTitle('User management')
  const [params, setParams] = useSearchParams()
  const [role, setRole] = useState('all')
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 250)
  const [status, setStatus] = useState('all')
  const [verified, setVerified] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedId, setSelectedId] = useState(params.get('open') || null)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab, setDetailTab] = useState('overview')
  const [confirmUser, setConfirmUser] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const { data: users = [], loading, reload } = useApi(
    () => listUsers({ role, search: debouncedSearch, status, verified, sort }),
    [role, debouncedSearch, status, verified, sort],
  )
  const { data: stats, reload: reloadStats } = useApi(() => getAdminUserStats(), [])

  useEffect(() => {
    setPage(1)
  }, [role, debouncedSearch, status, verified, sort, pageSize])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      return
    }
    let active = true
    setDetailLoading(true)
    getUser(selectedId)
      .then((response) => {
        if (active && response.success) setDetail(response.data)
      })
      .finally(() => {
        if (active) setDetailLoading(false)
      })
    return () => {
      active = false
    }
  }, [selectedId])

  const openUser = (id) => {
    setSelectedId(id)
    setDetailTab('overview')
    const next = new URLSearchParams(params)
    next.set('open', id)
    setParams(next, { replace: true })
  }

  const closeUser = () => {
    setSelectedId(null)
    const next = new URLSearchParams(params)
    next.delete('open')
    setParams(next, { replace: true })
  }

  const refreshAll = async () => {
    reload()
    reloadStats()
    if (selectedId) {
      const response = await getUser(selectedId)
      if (response.success) setDetail(response.data)
    }
  }

  const handleVerify = async (person) => {
    const response = await verifyUser(person.id)
    notify[response.success ? 'success' : 'error'](response.success ? 'User verified' : 'Verification failed', response.message)
    if (response.success) refreshAll()
  }

  const handleStatus = async () => {
    if (!confirmUser) return
    setActionLoading(true)
    const next = confirmUser.status === 'active' ? 'blocked' : 'active'
    const response = await setUserStatus(confirmUser.id, next)
    setActionLoading(false)
    if (response.success) {
      notify.success(next === 'blocked' ? 'User blocked' : 'User unblocked', response.message)
      setConfirmUser(null)
      refreshAll()
    } else {
      notify.error('Could not update account', response.message)
    }
  }

  const tabs = [
    { value: 'all', label: 'All Users', count: stats?.total ?? 0 },
    { value: 'owner', label: 'Owners', count: stats?.owners ?? 0 },
    { value: 'tenant', label: 'Tenants', count: stats?.tenants ?? 0 },
    { value: 'buyer', label: 'Buyers', count: stats?.buyers ?? 0 },
  ]

  const paginated = useMemo(() => users.slice((page - 1) * pageSize, page * pageSize), [users, page, pageSize])

  const exportUsers = () => {
    exportCsv('smart-property-users.csv', [
      { label: 'Name', key: 'name' },
      { label: 'Email', key: 'email' },
      { label: 'Phone', key: 'phone' },
      { label: 'Role', key: 'role' },
      { label: 'Status', key: 'status' },
      { label: 'Verified', value: (row) => (row.verified ? 'Yes' : 'No') },
      { label: 'Joined', key: 'joinedAt' },
      { label: 'City', key: 'city' },
    ], users)
    notify.success('CSV exported', 'The currently filtered user list was exported.')
  }

  return (
    <div>
      <PageHeader
        title="User management"
        subtitle="Review owner, tenant and buyer accounts, account status and verification."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Users' }]}
        actions={
          <>
            <Button variant="secondary" onClick={exportUsers}><Download className="h-4 w-4" /> Export CSV</Button>
            <Button onClick={reload}><Users className="h-4 w-4" /> Refresh</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total accounts" value={stats?.total ?? '—'} icon={Users} tone="brand" hint="All non-admin demo users" />
        <StatCard label="Property owners" value={stats?.owners ?? '—'} icon={Building2} tone="green" hint={`${stats?.unverified ?? 0} unverified overall`} />
        <StatCard label="Tenants" value={stats?.tenants ?? '—'} icon={UserRound} tone="indigo" hint="Rental workspace accounts" />
        <StatCard label="Buyers" value={stats?.buyers ?? '—'} icon={UserCheck} tone="amber" hint={`${stats?.blocked ?? 0} blocked accounts`} />
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs tabs={tabs} value={role} onChange={setRole} className="border-b-0" />
        </div>
        <div className="flex flex-col gap-2.5 p-3.5 lg:flex-row lg:items-center">
          <SearchBar value={search} onChange={setSearch} placeholder="Search name, email, phone or city…" className="flex-1" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-[10.5px] text-muted"><Filter className="h-3.5 w-3.5" /> Filters</div>
            <select aria-label="Account status" value={status} onChange={(event) => setStatus(event.target.value)} className="input h-9 w-auto min-w-[125px] py-1.5 text-[11px]">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="blocked">Blocked</option>
            </select>
            <select aria-label="Verification" value={verified} onChange={(event) => setVerified(event.target.value)} className="input h-9 w-auto min-w-[130px] py-1.5 text-[11px]">
              <option value="all">All verification</option>
              <option value="true">Verified</option>
              <option value="false">Unverified</option>
            </select>
            <select aria-label="Sort users" value={sort} onChange={(event) => setSort(event.target.value)} className="input h-9 w-auto min-w-[140px] py-1.5 text-[11px]">
              <option value="newest">Newest joined</option>
              <option value="oldest">Oldest joined</option>
              <option value="name">Name A–Z</option>
              <option value="active">Recently active</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card mt-4 overflow-hidden">
        {loading ? (
          <LoadingState variant="table" rows={7} />
        ) : paginated.length ? (
          <>
            <div className="table-shell">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Contact</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Verification</th>
                    <th>Last active</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((person) => (
                    <tr key={person.id}>
                      <td>
                        <div className="flex min-w-[200px] items-center gap-2.5">
                          <Avatar name={person.name} src={person.avatarUrl} size="sm" />
                          <div>
                            <p className="text-[12px] font-semibold text-ink">{person.name}</p>
                            <p className="mt-0.5 text-[10px] text-muted">#{person.id.replace('u-', '')} · {person.city || '—'}</p>
                          </div>
                        </div>
                      </td>
                      <td><span className={roleBadge[person.role] || 'badge-neutral'}>{person.role}</span></td>
                      <td>
                        <p className="text-[11px] text-ink">{person.email}</p>
                        <p className="mt-0.5 text-[10px] text-muted">{person.phone}</p>
                      </td>
                      <td className="whitespace-nowrap text-muted">{formatDate(person.joinedAt)}</td>
                      <td><StatusBadge status={person.status} /></td>
                      <td>
                        {person.verified ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-success"><BadgeCheck className="h-3.5 w-3.5" /> Verified</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-warning"><ShieldAlert className="h-3.5 w-3.5" /> Pending</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-muted">{fromNow(person.lastActive)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openUser(person.id)} className="btn-secondary btn-sm h-8 px-2.5" aria-label={`View ${person.name}`}>
                            <Eye className="h-3.5 w-3.5" /> View
                          </button>
                          {!person.verified ? (
                            <button type="button" onClick={() => handleVerify(person)} className="btn-icon h-8 w-8 text-success hover:bg-success-soft" aria-label={`Verify ${person.name}`}>
                              <ShieldCheck className="h-4 w-4" />
                            </button>
                          ) : null}
                          <button type="button" onClick={() => setConfirmUser(person)} className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft" aria-label={person.status === 'active' ? `Block ${person.name}` : `Unblock ${person.name}`}>
                            <Ban className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={page}
              pageSize={pageSize}
              total={users.length}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              label="sample users"
            />
          </>
        ) : (
          <EmptyState
            icon={Users}
            title="No users match these filters"
            description="Try a different role, status or verification filter. Accounts shown here are demo records only."
            action={<Button variant="secondary" onClick={() => { setRole('all'); setStatus('all'); setVerified('all'); setSearch('') }}>Clear filters</Button>}
          />
        )}
      </div>
      <p className="mt-3 text-[9.5px] text-muted">
        Admin dashboard totals may include illustrative platform-scale values. This table shows the actual demo user records available locally.
      </p>

      <Drawer
        open={Boolean(selectedId)}
        onClose={closeUser}
        title="User details"
        description="Demo account overview and activity"
        size="lg"
      >
        {detailLoading || !detail ? (
          <LoadingState message="Loading user details…" />
        ) : (
          <div>
            <div className="flex items-start gap-3.5">
              <Avatar name={detail.user.name} src={detail.user.avatarUrl} size="xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="font-display text-lg font-bold text-ink">{detail.user.name}</h3>
                  <StatusBadge status={detail.user.status} />
                  {detail.user.verified ? <Badge tone="success"><BadgeCheck className="h-3 w-3" /> Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
                </div>
                <span className={`${roleBadge[detail.user.role] || 'badge-neutral'} mt-1.5`}>{detail.user.role}</span>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{detail.user.bio || 'No profile bio added.'}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Properties</p><p className="mt-1 text-sm font-bold text-ink">{detail.properties.length}</p></div>
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Enquiries</p><p className="mt-1 text-sm font-bold text-ink">{detail.enquiries.length}</p></div>
              <div className="rounded-lg bg-surface2 p-2.5"><p className="text-[9px] text-muted">Payments</p><p className="mt-1 text-sm font-bold text-ink">{detail.payments.length}</p></div>
            </div>

            <div className="mt-4 flex gap-1.5">
              <Button
                variant={detail.user.verified ? 'secondary' : 'primary'}
                size="sm"
                className="flex-1"
                disabled={detail.user.verified}
                onClick={() => handleVerify(detail.user)}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> {detail.user.verified ? 'Verified account' : 'Verify user'}
              </Button>
              <Button variant={detail.user.status === 'active' ? 'danger' : 'secondary'} size="sm" className="flex-1" onClick={() => setConfirmUser(detail.user)}>
                <Ban className="h-3.5 w-3.5" /> {detail.user.status === 'active' ? 'Block user' : 'Unblock user'}
              </Button>
            </div>

            <div className="mt-4 rounded-xl border border-line p-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Contact & account</p>
              <div className="space-y-2 text-[11px]">
                <p className="flex items-center gap-2 text-muted"><Mail className="h-3.5 w-3.5" /> {detail.user.email}</p>
                <p className="flex items-center gap-2 text-muted"><Phone className="h-3.5 w-3.5" /> {detail.user.phone}</p>
                <p className="flex items-center gap-2 text-muted"><MapPin className="h-3.5 w-3.5" /> {detail.user.city || 'City not set'}</p>
                <p className="flex items-center gap-2 text-muted"><CircleIcon /> Joined {formatDate(detail.user.joinedAt)}</p>
              </div>
            </div>

            <div className="mt-4 flex rounded-lg bg-surface2 p-1">
              {[
                { value: 'overview', label: 'Properties' },
                { value: 'activity', label: 'Activity' },
              ].map((tab) => (
                <button key={tab.value} type="button" onClick={() => setDetailTab(tab.value)} className={`flex-1 rounded-md py-1.5 text-[10.5px] font-semibold ${detailTab === tab.value ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}>
                  {tab.label}
                </button>
              ))}
            </div>

            {detailTab === 'overview' ? (
              <div className="mt-3">
                {detail.properties.length ? (
                  <div className="space-y-2">
                    {detail.properties.map((property) => (
                      <div key={property.id} className="flex items-center gap-2.5 rounded-lg border border-line p-2.5">
                        <img src={property.images?.[0]?.url} alt="" className="h-10 w-14 rounded-md object-cover" />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-1 text-[11px] font-semibold text-ink">{property.title}</p>
                          <p className="mt-0.5 text-[9.5px] text-muted">{property.location.city} · {property.purpose}</p>
                        </div>
                        <StatusBadge status={property.approvalStatus} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState compact icon={Building2} title="No linked properties" description="This demo user does not own or rent a property yet." />
                )}
              </div>
            ) : (
              <div className="mt-3">
                {detail.activity.length ? (
                  <ul className="space-y-3">
                    {detail.activity.map((item) => (
                      <li key={item.id} className="border-l-2 border-accent/30 pl-3">
                        <p className="text-[11px] font-medium text-ink">{item.title}</p>
                        <p className="mt-0.5 text-[9.5px] text-muted">{item.description}</p>
                        <p className="mt-0.5 text-[9px] text-muted/80">{fromNow(item.at)}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState compact icon={Users} title="No recent activity" description="Platform activity for this sample user will appear here." />
                )}
              </div>
            )}
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(confirmUser)}
        onClose={() => setConfirmUser(null)}
        onConfirm={handleStatus}
        loading={actionLoading}
        title={confirmUser?.status === 'active' ? 'Block this user?' : 'Unblock this user?'}
        description={
          confirmUser?.status === 'active'
            ? `${confirmUser?.name} will not be able to sign in until the account is unblocked. This changes local demo data only.`
            : `${confirmUser?.name} will regain access to their demo workspace.`
        }
        confirmLabel={confirmUser?.status === 'active' ? 'Block user' : 'Unblock user'}
        tone={confirmUser?.status === 'active' ? 'danger' : 'primary'}
      />
    </div>
  )
}

function CircleIcon() {
  return <span className="h-3.5 w-3.5 rounded-full border border-muted/50" aria-hidden="true" />
}
