import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Clock3,
  Download,
  Eye,
  FileLock2,
  FileSignature,
  FileText,
  LockKeyhole,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react'
import {
  deleteDocument,
  downloadDocumentFile,
  fetchDocumentPreviewBlobUrl,
  getDocumentStats,
  listDocuments,
  recordDocumentAccess,
  replaceDocumentFile,
  uploadDocument,
} from '../../services/documentService'
import { listProperties } from '../../services/propertyService'
import { documentTypes } from '../../data/mock/documents'
import { useApi, useDebouncedValue, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import StatCard from '../../components/common/StatCard'
import Tabs from '../../components/common/Tabs'
import SearchBar from '../../components/common/SearchBar'
import DocumentCard from '../../components/documents/DocumentCard'
import DocumentUploader from '../../components/common/DocumentUploader'
import AgreementAnalyzer from '../../components/ai/AgreementAnalyzer'
import Drawer from '../../components/common/Drawer'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Textarea from '../../components/common/Textarea'
import Badge from '../../components/common/Badge'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { formatDate, formatDateTime } from '../../utils/format'
import { formatBytes } from '../../utils/files'
import { downloadGenericPdf } from '../../utils/export'
import { notify } from '../../components/common/Toast'

export default function OwnerDocuments() {
  usePageTitle('Documents')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('documents')
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 250)
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [uploadOpen, setUploadOpen] = useState(false)
  const [selected, setSelected] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [previewLoading, setPreviewLoading] = useState(false)
  const replaceInputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [form, setForm] = useState({ name: '', type: 'Rental Agreement', propertyId: '', expiryDate: '', notes: '' })
  const [formError, setFormError] = useState('')

  const { data: documents = [], loading, reload } = useApi(
    () => listDocuments({ ownerId: user.id, search: debounced, type, status }),
    [user.id, debounced, type, status],
  )
  const { data: stats, reload: reloadStats } = useApi(() => getDocumentStats({ ownerId: user.id }), [user.id])
  const { data: properties = [] } = useApi(() => listProperties({ ownerId: user.id }), [user.id])

  const privateDocs = documents

  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!selected?.id) {
      setPreviewUrl('')
      return undefined
    }
    setPreviewLoading(true)
    fetchDocumentPreviewBlobUrl(selected.id)
      .then((res) => {
        if (!active) {
          if (res?.data?.startsWith('blob:')) URL.revokeObjectURL(res.data)
          return
        }
        if (res.success && res.data) {
          if (res.data.startsWith('blob:')) objectUrl = res.data
          setPreviewUrl(res.data)
        } else {
          setPreviewUrl('')
        }
      })
      .finally(() => {
        if (active) setPreviewLoading(false)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [selected?.id, selected?.fileName, selected?.versions?.length])

  const openUpload = () => {
    setFile(null)
    setForm({ name: '', type: 'Rental Agreement', propertyId: properties[0]?.id || '', expiryDate: '', notes: '' })
    setFormError('')
    setUploadOpen(true)
  }

  const submitUpload = async () => {
    if (!file?.file) {
      setFormError('Choose a PDF or scanned image file to upload.')
      return
    }
    if (!form.name.trim()) {
      setFormError('Add a document name.')
      return
    }
    if (!form.propertyId) {
      setFormError('Choose the related property.')
      return
    }
    setSaving(true)
    const response = await uploadDocument({
      ownerId: user.id,
      propertyId: form.propertyId,
      type: form.type,
      name: form.name,
      file: file.file,
      fileName: file.fileName,
      fileSize: file.fileSize,
      mimeType: file.mimeType,
      expiryDate: form.expiryDate,
      notes: form.notes,
      uploadedBy: user.name,
    })
    setSaving(false)
    if (response.success) {
      notify.success('Document saved', 'The file was stored privately in the database.')
      setUploadOpen(false)
      reload()
      reloadStats()
    } else setFormError(response.message)
  }

  const preview = async (document) => {
    setSelected(document)
    await recordDocumentAccess(document.id, user.name, 'Viewed')
  }

  const download = async (document) => {
    const res = await downloadDocumentFile(document.id, document.fileName)
    if (res.success) {
      notify.success('Download started', `${document.fileName} retrieved from private storage.`)
      reload()
    } else {
      notify.error('Could not download file', res.message)
    }
  }

  const replaceFile = async (event) => {
    const nextFile = event.target.files?.[0]
    event.target.value = ''
    if (!nextFile || !selected?.id) return
    setReplacing(true)
    const res = await replaceDocumentFile(selected.id, nextFile)
    setReplacing(false)
    if (res.success) {
      notify.success('Document replaced', `${nextFile.name} stored in private storage.`)
      setSelected(res.data)
      reload()
      reloadStats()
    } else {
      notify.error('Could not replace document', res.message)
    }
  }

  const remove = async () => {
    setDeleting(true)
    const response = await deleteDocument(deleteTarget.id)
    setDeleting(false)
    if (response.success) {
      notify.success('Document removed', response.message)
      setDeleteTarget(null)
      setSelected(null)
      reload()
      reloadStats()
    }
  }

  return (
    <div>
      <PageHeader
        title="Documents"
        subtitle="Keep agreements, ownership records, receipts and maintenance documents organised and private."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Documents' }]}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate('/owner/agreements')}><FileSignature className="h-4 w-4" /> Agreements</Button>
            <Button onClick={openUpload}><Plus className="h-4 w-4" /> Upload document</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Documents" value={stats?.total || 0} icon={FileText} tone="brand" hint="Private owner records" />
        <StatCard label="Private files" value={stats?.private || 0} icon={LockKeyhole} tone="indigo" hint="Not public property photos" />
        <StatCard label="Expiring soon" value={stats?.expiring || 0} icon={Clock3} tone="amber" hint="Review renewal dates" />
        <StatCard label="Pending review" value={stats?.pendingReview || 0} icon={ShieldCheck} tone="green" hint="Awaiting tenant acceptance" />
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={[
              { value: 'documents', label: 'Document vault', count: documents.length },
              { value: 'ai', label: 'AI agreement analyzer', icon: Sparkles },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        {tab === 'documents' ? (
          <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center">
            <SearchBar value={search} onChange={setSearch} placeholder="Search document name, type or file…" className="flex-1" />
            <select aria-label="Document type" value={type} onChange={(event) => setType(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="all">All document types</option>
              {documentTypes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select aria-label="Document status" value={status} onChange={(event) => setStatus(event.target.value)} className="input h-9 w-auto py-1.5 text-[11px]">
              <option value="all">All statuses</option>
              {['Active', 'Expiring Soon', 'Expired', 'Pending Review', 'Pending Signatures'].map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        ) : null}
      </div>

      {tab === 'documents' ? (
        <>
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-soft p-3">
            <FileLock2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            <p className="text-[9.5px] leading-relaxed text-warning">
              Private documents are stored separately from public property photos, with access restricted to authorized parties via signed links.
            </p>
          </div>

          {loading ? (
            <div className="mt-4"><LoadingState variant="cards" rows={4} /></div>
          ) : privateDocs.length ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {privateDocs.map((document) => (
                <DocumentCard key={document.id} document={document} onPreview={preview} onDownload={download} onDelete={setDeleteTarget} />
              ))}
            </div>
          ) : (
            <div className="card mt-4">
              <EmptyState icon={FileText} title="No documents match" description="Try a different search, type or status, or upload a new document to begin." action={<Button onClick={openUpload}><UploadCloud className="h-4 w-4" /> Upload document</Button>} />
            </div>
          )}
        </>
      ) : (
        <div className="card mt-4 p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="font-display text-[15px] font-bold text-ink">Agreement analyzer</h2>
            <p className="mt-1 text-[10.5px] text-muted">Review extracted terms, missing fields, and notable clauses from an uploaded agreement PDF.</p>
          </div>
          <AgreementAnalyzer />
        </div>
      )}

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload a private document"
        description="PDF up to 10 MB or scanned JPG/PNG/WEBP image. Stored privately for the selected property."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button onClick={submitUpload} loading={saving}><UploadCloud className="h-4 w-4" /> Add document</Button>
          </>
        }
      >
        <div className="space-y-4">
          <DocumentUploader value={file} onChange={setFile} label="Document file (PDF, JPG, PNG, WEBP)" acceptPdf={false} />
          <Input label="Document name" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Property tax receipt 2026–27" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Document type" required options={documentTypes} value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} />
            <Select label="Related property" required placeholder="Choose property" value={form.propertyId} onChange={(event) => setForm({ ...form, propertyId: event.target.value })}>
              {properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}
            </Select>
          </div>
          <Input label="Expiry date (optional)" type="date" value={form.expiryDate} onChange={(event) => setForm({ ...form, expiryDate: event.target.value })} />
          <Textarea label="Notes (optional)" rows={2} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Internal note about this document." />
          {formError ? <p className="rounded-lg bg-danger-soft px-3 py-2 text-[10.5px] text-danger">{formError}</p> : null}
          <p className="text-[9px] leading-relaxed text-muted">Files are stored in Rentora private storage and accessible only via authenticated requests.</p>
        </div>
      </Modal>

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Document details" description={selected?.type} size="lg">
        {selected ? (
          <div>
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><FileText className="h-5 w-5" /></span>
              <div className="min-w-0">
                <h3 className="text-[13px] font-semibold text-ink">{selected.name}</h3>
                <p className="mt-0.5 truncate text-[9.5px] text-muted">{selected.fileName}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5"><Badge tone="warning"><LockKeyhole className="h-2.5 w-2.5" /> Private</Badge><Badge tone="neutral">{selected.type}</Badge></div>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-surface2/40 p-4">
              {previewLoading ? (
                <div className="flex h-60 items-center justify-center rounded-lg bg-white text-[10.5px] text-muted">Loading document preview…</div>
              ) : previewUrl && String(selected.mimeType || '').startsWith('image/') ? (
                <div className="overflow-hidden rounded-lg bg-white p-2 shadow-sm ring-1 ring-slate-200">
                  <img src={previewUrl} alt={selected.name} className="max-h-96 w-full object-contain" />
                </div>
              ) : previewUrl && (selected.mimeType === 'application/pdf' || selected.fileName?.toLowerCase().endsWith('.pdf')) ? (
                <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-slate-200">
                  <iframe src={previewUrl} title={selected.name} className="h-96 w-full" />
                </div>
              ) : (
                <div className="mx-auto max-w-md bg-white p-6 text-slate-800 shadow-sm ring-1 ring-slate-200">
                  <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-slate-400">Document preview</p>
                  <h4 className="mt-2 font-serif text-base font-bold">{selected.name}</h4>
                  <p className="mt-1 text-[8px] text-slate-500">{selected.property?.title} · {selected.type}</p>
                  <hr className="my-3 border-slate-200" />
                  <div className="space-y-2 text-[8px] leading-relaxed text-slate-600">
                    <p><strong className="text-slate-800">File:</strong> {selected.fileName}</p>
                    <p><strong className="text-slate-800">Uploaded by:</strong> {selected.uploadedBy} on {formatDate(selected.uploadedAt)}</p>
                    <p><strong className="text-slate-800">Expiry:</strong> {selected.expiryDate ? formatDate(selected.expiryDate) : 'No expiry set'}</p>
                    <p className="rounded bg-slate-50 p-2 text-slate-500">Use Open original file or Download file below to view the stored document.</p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-semibold text-ink">Version history</p>
                <div className="mt-2 space-y-2">
                  {selected.versions?.map((version) => (
                    <div key={version.version} className="flex items-start justify-between gap-2 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                      <div><p className="text-[9.5px] font-medium text-ink">Version {version.version}</p><p className="mt-0.5 max-w-[140px] truncate text-[8.5px] text-muted">{version.fileName}</p></div>
                      <span className="text-[8.5px] text-muted">{formatDate(version.uploadedAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-line p-3">
                <p className="text-[10px] font-semibold text-ink">Access history</p>
                <div className="mt-2 space-y-2">
                  {selected.accessHistory?.slice(0, 5).map((access, index) => (
                    <div key={index} className="flex items-start justify-between gap-2 border-b border-line/60 pb-2 last:border-0 last:pb-0">
                      <p className="text-[9.5px] text-ink">{access.user}</p>
                      <div className="text-right"><p className="text-[8.5px] text-muted">{access.action}</p><p className="text-[8px] text-muted/70">{formatDateTime(access.at)}</p></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
              <input
                ref={replaceInputRef}
                type="file"
                accept="application/pdf,.pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={replaceFile}
              />
              <Button size="sm" onClick={() => downloadDocumentFile(selected.id, selected.fileName, { inline: true })}><Eye className="h-3.5 w-3.5" /> Open original file</Button>
              <Button size="sm" variant="secondary" onClick={() => download(selected)}><Download className="h-3.5 w-3.5" /> Download file</Button>
              <Button size="sm" variant="secondary" loading={replacing} onClick={() => replaceInputRef.current?.click()}><RefreshCw className="h-3.5 w-3.5" /> Replace file</Button>
              <Button size="sm" variant="danger" onClick={() => setDeleteTarget(selected)}>Delete record</Button>
            </div>
          </div>
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        loading={deleting}
        title="Delete this document record?"
        description={`“${deleteTarget?.name}” will be removed from your document records.`}
        confirmLabel="Delete record"
      />
    </div>
  )
}
