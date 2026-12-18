import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Database,
  Download,
  Eye,
  FileImage,
  FileText,
  FolderOpen,
  HardDrive,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { deleteStorageFile, getStorageOverview, listStorageFiles } from '../../services/storageService'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import ChartCard from '../../components/analytics/ChartCard'
import ChartTooltip from '../../components/analytics/ChartTooltip'
import StorageUsageCard from '../../components/common/StorageUsageCard'
import StorageWarning from '../../components/common/StorageWarning'
import SearchBar from '../../components/common/SearchBar'
import Drawer from '../../components/common/Drawer'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import Button from '../../components/common/Button'
import Badge from '../../components/common/Badge'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { formatDate } from '../../utils/format'
import { formatBytes } from '../../utils/files'
import { notify } from '../../components/common/Toast'

export default function StorageManagement() {
  usePageTitle('Storage management')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState('largest')
  const [selected, setSelected] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const { data: overview, loading, reload: reloadOverview } = useApi(() => getStorageOverview(), [])
  const { data: files = [], loading: filesLoading, reload: reloadFiles } = useApi(
    () => listStorageFiles({ category, search: debounced, sort }),
    [category, debounced, sort],
  )

  const categories = useMemo(() => ['all', ...new Set(files.map((file) => file.category))], [files])

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    const response = await deleteStorageFile(deleteTarget.id)
    setDeleting(false)
    if (response.success) {
      notify.success('Deletion simulated', response.message)
      setDeleteTarget(null)
      setSelected(null)
      reloadOverview()
      reloadFiles()
    }
  }

  if (loading || !overview) return <LoadingState message="Reading storage overview…" />

  return (
    <div>
      <PageHeader
        title="Storage management"
        subtitle="Monitor demo storage usage, review the largest files and simulate cleanup actions."
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Storage' }]}
        actions={
          <div className="flex items-center gap-1.5 rounded-xl border border-warning/20 bg-warning-soft px-3 py-2 text-[10px] font-semibold text-warning">
            <ShieldAlert className="h-3.5 w-3.5" /> Demo quota · no real objects deleted
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total capacity" value={`${overview.totalGB} GB`} icon={HardDrive} tone="brand" hint="Sample platform quota" />
        <StatCard label="Used storage" value={`${overview.usedGB} GB`} icon={Database} tone="amber" hint={`${overview.percentUsed}% of total`} />
        <StatCard label="Available" value={`${overview.availableGB} GB`} icon={FolderOpen} tone="green" hint="Before the 100% restriction" />
        <StatCard label="Files tracked" value={overview.fileCount.toLocaleString('en-IN')} icon={FileText} tone="indigo" hint="Visible sample file records" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.25fr_1fr]">
        <div className="space-y-3">
          <StorageWarning status={overview.status} percent={overview.percentUsed} />
          <StorageUsageCard used={overview.usedGB} total={overview.totalGB} breakdown={overview.breakdown} status={overview.status.description} />
        </div>
        <div className="space-y-4">
          <ChartCard title="Usage by category" description="Seeded storage distribution across file groups">
            <div className="grid grid-cols-[1fr_1.1fr] items-center gap-2 px-2 pb-3">
              <div className="h-[215px]" role="img" aria-label="Storage usage by category">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={overview.breakdown} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={3} stroke="none">
                      {overview.breakdown.map((item) => <Cell key={item.name} fill={item.color} />)}
                    </Pie>
                    <Tooltip content={<ChartTooltip formatter={(value) => `${value} GB`} />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5 pr-2">
                {overview.breakdown.map((item) => (
                  <div key={item.name}>
                    <div className="flex justify-between gap-2 text-[9.5px]">
                      <span className="flex items-center gap-1.5 text-muted"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}</span>
                      <span className="font-semibold text-ink">{item.value} GB</span>
                    </div>
                    <p className="mt-0.5 pl-3.5 text-[8.5px] text-muted">{item.files} files</p>
                  </div>
                ))}
              </div>
            </div>
          </ChartCard>
          <div className="card p-4">
            <h2 className="flex items-center gap-2 text-[12px] font-semibold text-ink"><AlertTriangle className="h-4 w-4 text-warning" /> Usage thresholds</h2>
            <div className="mt-2.5 grid grid-cols-2 gap-2 text-[9px] sm:grid-cols-4">
              {[
                ['70%', 'Warning', 'bg-warning-soft text-warning'],
                ['85%', 'High usage', 'bg-warning-soft text-warning'],
                ['95%', 'Critical', 'bg-danger-soft text-danger'],
                ['100%', 'Uploads restricted', 'bg-danger-soft text-danger'],
              ].map(([value, label, style]) => (
                <div key={value} className={`rounded-lg p-2 ${style}`}><p className="font-bold">{value}</p><p className="mt-0.5 opacity-90">{label}</p></div>
              ))}
            </div>
            <p className="mt-2.5 text-[9px] leading-relaxed text-muted">These are frontend display thresholds. A production backend and storage provider must enforce hard quotas and block uploads.</p>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_1.55fr]">
        <section className="card">
          <div className="border-b border-line px-4 py-3.5">
            <h2 className="flex items-center gap-2 font-display text-[13.5px] font-bold text-ink"><FileImage className="h-4 w-4 text-accent" /> Largest files</h2>
            <p className="mt-0.5 text-[10px] text-muted">Candidates for review and cleanup</p>
          </div>
          <div className="divide-y divide-line">
            {overview.largeFiles.map((file) => (
              <div key={file.id} className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
                  {file.type.startsWith('image') ? <FileImage className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[10.5px] font-semibold text-ink">{file.name}</p>
                  <p className="mt-0.5 text-[9px] text-muted">{file.category}</p>
                </div>
                <span className="shrink-0 text-[9.5px] font-semibold text-ink">{file.sizeMB.toFixed(1)} MB</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex flex-col gap-2.5 border-b border-line p-4 sm:flex-row sm:items-center">
            <SearchBar value={search} onChange={setSearch} placeholder="Search file name, path or category…" className="flex-1" />
            <select aria-label="File category" value={category} onChange={(event) => setCategory(event.target.value)} className="input h-10 w-auto py-1.5 text-[11px]">
              {categories.map((item) => <option key={item} value={item}>{item === 'all' ? 'All categories' : item}</option>)}
            </select>
            <select aria-label="Sort files" value={sort} onChange={(event) => setSort(event.target.value)} className="input h-10 w-auto py-1.5 text-[11px]">
              <option value="largest">Largest first</option>
              <option value="smallest">Smallest first</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="name">File name</option>
            </select>
          </div>
          {filesLoading ? (
            <LoadingState variant="table" rows={6} />
          ) : files.length ? (
            <div className="table-shell">
              <table className="data-table min-w-[680px]">
                <thead><tr><th>File</th><th>Category</th><th>Size</th><th>Visibility</th><th>Uploaded</th><th className="text-right">Actions</th></tr></thead>
                <tbody>
                  {files.map((file) => (
                    <tr key={file.id}>
                      <td>
                        <div className="flex min-w-[230px] items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface2 text-muted">
                            {file.type.startsWith('image') ? <FileImage className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-[210px] truncate text-[10.5px] font-medium text-ink">{file.name}</p>
                            <p className="max-w-[210px] truncate text-[8.5px] text-muted">{file.storagePath}</p>
                          </div>
                        </div>
                      </td>
                      <td className="text-[10px]">{file.category}</td>
                      <td className="whitespace-nowrap text-[10.5px] font-semibold">{file.sizeMB.toFixed(1)} MB</td>
                      <td><Badge tone={file.visibility === 'Private' ? 'warning' : 'neutral'}>{file.visibility}</Badge></td>
                      <td className="whitespace-nowrap text-[10px] text-muted">{formatDate(file.uploadedAt)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => setSelected(file)} className="btn-icon h-8 w-8" aria-label="View file details"><Eye className="h-3.5 w-3.5" /></button>
                          <button type="button" onClick={() => setDeleteTarget(file)} className="btn-icon h-8 w-8 text-danger hover:bg-danger-soft hover:text-danger" aria-label="Delete file record"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Search} title="No files match" description="Try a different search term or category filter." />
          )}
        </section>
      </div>
      <p className="mt-3 text-[9.5px] text-muted">File list and cleanup are simulated. No object storage is connected in this frontend build.</p>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="File details" description="Synthetic demo file metadata" size="md">
        {selected ? (
          <div>
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                {selected.type.startsWith('image') ? <FileImage className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
              </span>
              <div><p className="break-all text-[12px] font-semibold text-ink">{selected.name}</p><p className="mt-1 text-[10px] text-muted">{selected.type}</p></div>
            </div>
            <div className="mt-4 space-y-2 rounded-xl border border-line p-3 text-[10.5px]">
              {[
                ['Category', selected.category],
                ['Size', `${selected.sizeMB.toFixed(2)} MB`],
                ['Visibility', selected.visibility],
                ['Property ID', selected.propertyId || '—'],
                ['Owner ID', selected.ownerId || '—'],
                ['Dimensions', selected.dimensions || '—'],
                ['Uploaded', formatDate(selected.uploadedAt)],
                ['Storage path', selected.storagePath],
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                  <span className="text-muted">{label}</span><span className="max-w-[60%] break-all text-right font-medium text-ink">{value}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-lg bg-surface2 p-3 text-[9.5px] leading-relaxed text-muted">
              Preview and download are unavailable because this is a synthetic file record. Use the delete action to simulate
              cleanup in demo data.
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="danger" onClick={() => setDeleteTarget(selected)} className="flex-1"><Trash2 className="h-4 w-4" /> Delete record</Button>
              <Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Simulate file deletion?"
        description={`This removes the sample record for “${deleteTarget?.name}” from local demo data. No actual cloud file is deleted, and this cannot be undone in the demo without a data reset.`}
        confirmLabel="Delete sample file"
      />
    </div>
  )
}
