import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Download,
  Eye,
  FileSignature,
  FileText,
  Info,
  LockKeyhole,
  PenLine,
  RefreshCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  downloadAgreementFile,
  listAgreements,
  recordSignature,
  tenantDecision,
  listSaleAgreements,
  recordSaleSignature,
} from '../../services/agreementService'
import { downloadDocumentFile, fetchDocumentPreviewBlobUrl, listDocuments } from '../../services/documentService'
import { listPayments } from '../../services/paymentService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import AgreementCard from '../../components/agreement/AgreementCard'
import AgreementPreview from '../../components/agreement/AgreementPreview'
import AgreementTimeline from '../../components/agreement/AgreementTimeline'
import AgreementStatus from '../../components/agreement/AgreementStatus'
import DocumentCard from '../../components/documents/DocumentCard'
import PaymentTable from '../../components/payments/PaymentTable'
import ReceiptPreview from '../../components/payments/ReceiptPreview'
import Drawer from '../../components/common/Drawer'
import Modal from '../../components/common/Modal'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import SignaturePad from '../../components/agreement/SignaturePad'
import Button from '../../components/common/Button'
import Badge, { StatusBadge } from '../../components/common/Badge'
import Textarea from '../../components/common/Textarea'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import { formatDate, formatDateTime, INR } from '../../utils/format'
import { formatBytes } from '../../utils/files'
import { downloadAgreement, downloadGenericPdf } from '../../utils/export'
import { notify } from '../../components/common/Toast'

export default function UserDocuments() {
  usePageTitle('Documents')
  const { user } = useAuth()
  const navigate = useNavigate()
  const isBuyer = user.role === 'buyer' && !user.activePropertyId
  const [tab, setTab] = useState(isBuyer ? 'documents' : 'agreements')
  const [selectedAgreementId, setSelectedAgreementId] = useState(null)
  const [selectedDocument, setSelectedDocument] = useState(null)
  const [reasonMode, setReasonMode] = useState('')
  const [reason, setReason] = useState('')
  const [acceptOpen, setAcceptOpen] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [saleSigningId, setSaleSigningId] = useState(null)
  const [docPreviewUrl, setDocPreviewUrl] = useState('')
  const [docPreviewLoading, setDocPreviewLoading] = useState(false)

  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (!selectedDocument?.id) {
      setDocPreviewUrl('')
      return undefined
    }
    setDocPreviewLoading(true)
    fetchDocumentPreviewBlobUrl(selectedDocument.id)
      .then((res) => {
        if (!active) {
          if (res?.data?.startsWith('blob:')) URL.revokeObjectURL(res.data)
          return
        }
        if (res.success && res.data) {
          if (res.data.startsWith('blob:')) objectUrl = res.data
          setDocPreviewUrl(res.data)
        } else {
          setDocPreviewUrl('')
        }
      })
      .finally(() => {
        if (active) setDocPreviewLoading(false)
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [selectedDocument?.id])

  const handleDownloadAgreement = async (item) => {
    if (localStorage.getItem('rentora_access_token') || item?.hasOriginalDocument || item?.hasDraftDocument || item?.hasFinalDocument) {
      const res = await downloadAgreementFile(item.id, `${item.agreementNumber || item.id}.pdf`)
      if (res.success) return
    }
    downloadAgreement(item, item.property, item.owner, item.tenant)
  }

  const { data: agreements = [], loading: agreementsLoading, reload: reloadAgreements } = useApi(
    () => listAgreements({ tenantId: user.id }),
    [user.id],
  )
  const { data: documents = [], loading: documentsLoading } = useApi(
    () => listDocuments({ tenantId: user.id }),
    [user.id],
  )
  const { data: payments = [] } = useApi(() => listPayments({ tenantId: user.id }), [user.id])
  const { data: saleAgreements = [], reload: reloadSale } = useApi(
    () => listSaleAgreements({ buyerId: user.id }),
    [user.id],
  )

  const selectedAgreement = agreements.find((item) => item.id === selectedAgreementId) || null
  const paidPayments = payments.filter((payment) => payment.status === 'Paid')
  const pendingAgreements = agreements.filter((item) => ['Pending Tenant Review', 'Changes Requested', 'Pending Signatures'].includes(item.status))
  const buyerDocs = useMemo(() => [
    { name: 'Sale deed', type: 'Ownership', updated: '2026-09-01', description: 'Registration and legal verification are required in a formal transaction.' },
    { name: 'Possession certificate', type: 'Handover', updated: '2026-09-10', description: 'Handover record for property possession.' },
    { name: 'Property tax receipt', type: 'Tax', updated: '2026-10-05', description: 'Municipal tax assessment reference record.' },
  ], [])

  const decide = async (decision) => {
    if (decision !== 'accept' && !reason.trim()) {
      notify.error('Add a reason', 'Please provide a reason before submitting.')
      return
    }
    setBusy(true)
    const response = await tenantDecision(selectedAgreement.id, decision, reason)
    setBusy(false)
    if (response.success) {
      notify.success(decision === 'accept' ? 'Terms accepted' : 'Agreement updated', response.message)
      setReasonMode('')
      setReason('')
      setAcceptOpen(false)
      reloadAgreements()
    } else notify.error('Could not update agreement', response.message)
  }

  const sign = async (signature) => {
    if (!signature?.dataUrl) {
      notify.error('Signature required', 'Draw your signature before saving.')
      return
    }
    setBusy(true)
    const response = await recordSignature(selectedAgreement.id, 'tenant', 'Electronic signature image', signature.dataUrl, selectedAgreement.version)
    setBusy(false)
    setSignOpen(false)
    if (response.success) {
      notify.success('Signature recorded', response.message)
      reloadAgreements()
    } else notify.error('Could not record signature', response.message)
  }

  const signSale = async (signature) => {
    if (!signature?.dataUrl) return
    setBusy(true)
    const response = await recordSaleSignature(saleSigningId, 'buyer', signature.dataUrl)
    setBusy(false)
    setSaleSigningId(null)
    if (response.success) {
      notify.success('Buyer signature saved', response.message)
      reloadSale()
    } else notify.error('Could not sign sale agreement', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Documents"
        subtitle={isBuyer ? 'Your ownership and handover documents.' : 'Review agreements, download receipts and keep track of signed records.'}
        breadcrumbs={[{ label: isBuyer ? 'Buyer' : 'Tenant', href: '/user/dashboard' }, { label: 'Documents' }]}
        actions={!isBuyer ? <Button variant="secondary" onClick={() => navigate('/user/payments')}><Download className="h-4 w-4" /> Payment receipts</Button> : null}
      />

      {!isBuyer ? (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-accent/15 bg-accent-soft/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" /><p className="text-[10px] leading-relaxed text-muted"><strong className="text-ink">{pendingAgreements.length} agreement{pendingAgreements.length === 1 ? '' : 's'}</strong> need your attention. Acceptance is separate from signing.</p></div>
          <button type="button" onClick={() => setTab('agreements')} className="shrink-0 text-[10px] font-semibold text-accent hover:underline">Review agreements →</button>
        </div>
      ) : null}

      <div className="card">
        <div className="border-b border-line px-4 pt-3">
          <Tabs
            tabs={isBuyer
              ? [{ value: 'documents', label: 'Ownership documents', count: buyerDocs.length }]
              : [
                  { value: 'agreements', label: 'Agreements', count: agreements.length },
                  { value: 'documents', label: 'Other documents', count: documents.length },
                  { value: 'receipts', label: 'Receipts', count: paidPayments.length },
                ]}
            value={tab}
            onChange={setTab}
          />
        </div>
        <div className="flex items-start gap-2 p-3.5">
          <LockKeyhole className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
          <p className="text-[9.5px] leading-relaxed text-muted">These are private records. They are not public property photos, and access is limited to the parties involved.</p>
        </div>
      </div>

      {tab === 'agreements' && !isBuyer ? (
        <div className="mt-4">
          {agreementsLoading ? <LoadingState variant="cards" rows={2} /> : agreements.length ? (
            <div className="space-y-3">{agreements.map((agreement) => (
              <AgreementCard key={agreement.id} agreement={agreement} perspective="tenant" onView={() => setSelectedAgreementId(agreement.id)} onDownload={handleDownloadAgreement} />
            ))}</div>
          ) : (
            <div className="card"><EmptyState icon={FileSignature} title="No agreements yet" description="When your owner sends a rental agreement, it will appear here for review." /></div>
          )}
        </div>
      ) : null}

      {((tab === 'agreements') || (isBuyer && tab === 'documents')) && saleAgreements.length ? (
        <div className="mt-6">
          <h2 className="mb-3 font-display text-sm font-bold text-ink">Sale agreements</h2>
          <div className="space-y-3">
            {saleAgreements.map((agreement) => (
              <div key={agreement.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-semibold text-ink">{agreement.title}</p>
                  <p className="mt-1 text-[10px] text-muted">{agreement.seller?.name} · {INR(agreement.salePrice)}</p>
                  <div className="mt-2 flex gap-2">
                    <Badge tone="neutral">{agreement.status}</Badge>
                    <Badge tone={agreement.sellerSignature?.status === 'Signed' ? 'success' : 'neutral'}>Seller {agreement.sellerSignature?.status}</Badge>
                    <Badge tone={agreement.buyerSignature?.status === 'Signed' ? 'success' : 'neutral'}>Buyer {agreement.buyerSignature?.status}</Badge>
                  </div>
                </div>
                {agreement.buyerSignature?.status !== 'Signed' ? (
                  <Button size="sm" onClick={() => setSaleSigningId(agreement.id)}><PenLine className="h-3.5 w-3.5" /> Sign as buyer</Button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'documents' ? (
        <div className="mt-4">
          {isBuyer && !documents.length ? (
            <div className="card"><EmptyState icon={FileText} title="No shared documents yet" description="Sale agreements, registration documents and payment receipts linked to your transactions will appear here." /></div>
          ) : documentsLoading ? <LoadingState variant="cards" rows={2} /> : documents.length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {documents.map((document) => (
                <DocumentCard key={document.id} document={document} onPreview={setSelectedDocument} onDownload={async (item) => {
                  const res = await downloadDocumentFile(item.id, item.fileName)
                  if (!res.success) notify.error('Could not download document', res.message)
                }} />
              ))}
            </div>
          ) : <div className="card"><EmptyState icon={FileText} title="No documents available" description="Agreements, inspection reports and receipts shared with you will appear here." /></div>}
        </div>
      ) : null}

      {tab === 'receipts' && !isBuyer ? (
        <div className="card mt-4 overflow-hidden">
          {paidPayments.length ? (
            <><div className="hidden md:block"><PaymentTable payments={paidPayments} perspective="tenant" onReceipt={setReceipt} /></div><div className="space-y-2 p-3 md:hidden">{paidPayments.map((payment) => <button key={payment.id} type="button" onClick={() => setReceipt(payment)} className="flex w-full items-center justify-between rounded-lg border border-line p-3 text-left"><span><span className="block text-[10.5px] font-semibold text-ink">{payment.period}</span><span className="mt-0.5 block text-[9px] text-muted">{INR(payment.amount)} · verified</span></span><Download className="h-4 w-4 text-accent" /></button>)}</div></>
          ) : <EmptyState icon={Download} title="No verified receipts yet" description="After the owner confirms a payment, you can download a PDF acknowledgement here." />}
        </div>
      ) : null}

      <Drawer open={Boolean(selectedAgreement)} onClose={() => setSelectedAgreementId(null)} title="Review agreement" description={selectedAgreement?.title} size="xl">
        {selectedAgreement ? (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-surface2 p-3">
              <AgreementStatus agreement={selectedAgreement} />
              <span className="text-[9.5px] text-muted">Acceptance and signing are tracked separately.</span>
            </div>
            {selectedAgreement.changeRequest ? <div className="mb-3 rounded-lg bg-warning-soft p-3"><p className="text-[9.5px] font-semibold text-warning">Your requested changes</p><p className="mt-1 text-[10px] text-warning/90">{selectedAgreement.changeRequest}</p></div> : null}
            <AgreementPreview agreement={selectedAgreement} onDownload={handleDownloadAgreement} compact />

            <div className="mt-4 flex flex-wrap gap-2">
              {['Pending Tenant Review', 'Changes Requested'].includes(selectedAgreement.status) && !selectedAgreement.tenantAccepted ? (
                <>
                  <Button onClick={() => setAcceptOpen(true)}><CheckCircle2 className="h-4 w-4" /> Accept terms</Button>
                  <Button variant="secondary" onClick={() => setReasonMode('changes')}><RefreshCcw className="h-4 w-4" /> Request changes</Button>
                  <Button variant="danger" onClick={() => setReasonMode('reject')}><X className="h-4 w-4" /> Reject</Button>
                </>
              ) : null}
              {selectedAgreement.tenantAccepted && selectedAgreement.tenantSignature?.status !== 'Signed' ? (
                <Button onClick={() => setSignOpen(true)}><PenLine className="h-4 w-4" /> Sign agreement</Button>
              ) : null}
              <Button variant="secondary" onClick={() => handleDownloadAgreement(selectedAgreement)}><Download className="h-4 w-4" /> Download PDF</Button>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <h3 className="text-[11px] font-bold text-ink">Agreement history</h3>
              <div className="mt-2"><AgreementTimeline history={selectedAgreement.history} /></div>
            </div>
            <div className="mt-4 rounded-lg bg-warning-soft p-3 text-[9px] leading-relaxed text-warning">Accepting terms moves the agreement to the signature stage. Formal legal registration should follow local statutory rules.</div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={Boolean(reasonMode)}
        onClose={() => setReasonMode('')}
        title={reasonMode === 'reject' ? 'Reject this agreement?' : 'Request changes'}
        description="Your response will be shared with the property owner."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReasonMode('')}>Cancel</Button>
            <Button variant={reasonMode === 'reject' ? 'danger' : 'primary'} onClick={() => decide(reasonMode)} loading={busy}>Submit response</Button>
          </>
        }
      >
        <Textarea label={reasonMode === 'reject' ? 'Reason for rejection' : 'Requested changes'} required rows={4} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={reasonMode === 'reject' ? 'Explain why you cannot accept the agreement.' : 'Describe the changes you would like the owner to make.'} />
      </Modal>

      <ConfirmDialog
        open={acceptOpen}
        onClose={() => setAcceptOpen(false)}
        onConfirm={() => decide('accept')}
        loading={busy}
        title="Accept the agreement terms?"
        description="This records your acceptance and moves the agreement to the signature stage. It is not a signature and does not make the document legally executed on its own."
        confirmLabel="Accept terms"
        tone="primary"
      />

      <SignaturePad
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onSave={sign}
        title="Tenant signature"
        partyName={selectedAgreement?.tenant?.name || user.name}
      />

      <SignaturePad
        open={Boolean(saleSigningId)}
        onClose={() => setSaleSigningId(null)}
        onSave={signSale}
        title="Buyer signature"
        partyName={user.name}
      />

      <ReceiptPreview open={Boolean(receipt)} onClose={() => setReceipt(null)} payment={receipt} />

      <Drawer open={Boolean(selectedDocument)} onClose={() => setSelectedDocument(null)} title="Document details" description={selectedDocument?.type} size="md">
        {selectedDocument ? (
          <div>
            <div className="flex items-start gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent"><FileText className="h-5 w-5" /></span><div><p className="text-[12px] font-semibold text-ink">{selectedDocument.name}</p><p className="mt-0.5 break-all text-[9px] text-muted">{selectedDocument.fileName}</p><p className="mt-1 text-[9px] text-muted">{formatBytes(selectedDocument.fileSize)} · Uploaded {formatDate(selectedDocument.uploadedAt)}</p></div></div>
            <div className="mt-4 rounded-xl border border-line bg-surface2/50 p-4">
              {docPreviewLoading ? (
                <div className="flex h-52 items-center justify-center rounded-lg bg-white text-[10px] text-muted">Loading document preview…</div>
              ) : docPreviewUrl && String(selectedDocument.mimeType || '').startsWith('image/') ? (
                <div className="overflow-hidden rounded-lg bg-white p-2 shadow-sm">
                  <img src={docPreviewUrl} alt={selectedDocument.name} className="max-h-80 w-full object-contain" />
                </div>
              ) : docPreviewUrl && (selectedDocument.mimeType === 'application/pdf' || selectedDocument.fileName?.toLowerCase().endsWith('.pdf')) ? (
                <div className="overflow-hidden rounded-lg bg-white shadow-sm">
                  <iframe src={docPreviewUrl} title={selectedDocument.name} className="h-80 w-full" />
                </div>
              ) : (
                <div className="bg-white p-4 text-slate-700 shadow-sm"><p className="text-[8px] font-bold uppercase tracking-wider text-slate-400">Document preview</p><p className="mt-2 text-[11px] font-semibold">{selectedDocument.name}</p><p className="mt-1 text-[8.5px] text-slate-500">{selectedDocument.property?.title} · {selectedDocument.type}</p><p className="mt-3 rounded bg-slate-50 p-2 text-[8px] leading-relaxed text-slate-500">Use Open original file or Download file below to inspect the stored document.</p></div>
              )}
            </div>
            <div className="mt-3 space-y-2">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-muted">Access history</p>
              {selectedDocument.accessHistory?.slice(0, 3).map((access, index) => <div key={index} className="flex justify-between text-[9.5px]"><span className="text-ink">{access.user}</span><span className="text-muted">{access.action} · {formatDateTime(access.at)}</span></div>)}
            </div>
            <div className="mt-4 flex gap-2">
              <Button size="sm" className="flex-1" onClick={() => downloadDocumentFile(selectedDocument.id, selectedDocument.fileName, { inline: true })}><Eye className="h-3.5 w-3.5" /> Open original file</Button>
              <Button size="sm" variant="secondary" className="flex-1" onClick={async () => {
                const res = await downloadDocumentFile(selectedDocument.id, selectedDocument.fileName)
                if (!res.success) notify.error('Could not download document', res.message)
              }}><Download className="h-3.5 w-3.5" /> Download file</Button>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  )
}
