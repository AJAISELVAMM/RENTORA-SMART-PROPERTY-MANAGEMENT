import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Info,
  KeyRound,
  Landmark,
  PenTool,
  QrCode,
  Receipt,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react'
import Button from '../common/Button'
import Badge, { StatusBadge } from '../common/Badge'
import SignaturePad from '../agreement/SignaturePad'
import { notify } from '../common/Toast'
import { formatDate, formatDateTime, INR as formatINR } from '../../utils/format'
import {
  confirmPropertyHandover,
  fetchAuthorizedBlobUrl,
  formatPurchaseStatus,
  generateSaleAgreement,
  reviewSaleAgreement,
  signPurchaseAgreement,
  submitPurchasePayment,
  updateLoanTracking,
  updateRegistrationDetails,
  uploadRegistrationProof,
  verifyPurchasePayment,
} from '../../services/purchaseService'
import apiClient from '../../services/http'
import { getOwnerPaymentProfile, saveOwnerPaymentProfile } from '../../services/paymentService'

function AuthorizedPreviewModal({ url, title, onClose }) {
  if (!url) return null
  const isPdf = title?.toLowerCase().includes('pdf') || title?.toLowerCase().includes('agreement') || title?.toLowerCase().includes('receipt')
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h3 className="font-display text-sm font-bold text-ink">{title || 'Private Document'}</h3>
          <div className="flex items-center gap-2">
            <a
              href={url}
              download={`${(title || 'document').replace(/\s+/g, '-').toLowerCase()}`}
              className="btn-secondary btn-sm"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </a>
            <button type="button" onClick={onClose} className="btn-secondary btn-sm">
              Close
            </button>
          </div>
        </div>
        <div className="min-h-[420px] flex-1 overflow-auto bg-surface2 p-3">
          {isPdf ? (
            <iframe title={title} src={url} className="h-[72vh] w-full rounded-xl border border-line bg-white" />
          ) : (
            <img src={url} alt={title} className="mx-auto max-h-[72vh] rounded-xl object-contain" />
          )}
        </div>
      </div>
    </div>
  )
}

export default function PurchaseDocumentsAndPayments({
  purchase,
  isOwner,
  focusSection,
  onReload,
}) {
  const [busy, setBusy] = useState('')
  const [previewDoc, setPreviewDoc] = useState(null)
  const [qrBlobUrl, setQrBlobUrl] = useState('')

  // Agreement revision / change notes
  const [changeNotes, setChangeNotes] = useState('')
  const [reviewNotes, setReviewNotes] = useState('')
  const [sigOpen, setSigOpen] = useState(false)

  // Owner UPI settings inline configuration
  const [upiForm, setUpiForm] = useState({ upiId: '', displayName: '', mobileNumber: '', instructions: '' })
  const [qrFile, setQrFile] = useState(null)

  // Buyer payment submission form
  const [payStage, setPayStage] = useState('ADVANCE')
  const [payAmount, setPayAmount] = useState('')
  const [payMethod, setPayMethod] = useState('UPI')
  const [utrRef, setUtrRef] = useState('')
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [payFile, setPayFile] = useState(null)
  const [loanBank, setLoanBank] = useState('')
  const [loanStatus, setLoanStatus] = useState('NOT_APPLIED')
  const [loanDisbursed, setLoanDisbursed] = useState('')
  const [verifyRemarks, setVerifyRemarks] = useState({})

  // Registration & handover form
  const [regForm, setRegForm] = useState({
    saleDeedStatus: 'PENDING',
    appointmentDate: '',
    registrationStatus: 'REGISTRATION_PENDING',
    registrationOffice: '',
    registrationReferenceNumber: '',
  })
  const [regProofFile, setRegProofFile] = useState(null)
  const [handoverDate, setHandoverDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [handoverRemarks, setHandoverRemarks] = useState('')

  const status = purchase.status
  const agreement = purchase.sale_agreement
  const paymentSummary = purchase.payment_summary || {}
  const registration = purchase.registration
  const handover = purchase.handover

  const advancePending = Math.max(0, Number(paymentSummary.advance_required || 0) - Number(paymentSummary.verified_advance || 0))

  useEffect(() => {
    if (advancePending > 0) {
      setPayStage('ADVANCE')
      setPayAmount(String(Math.round(advancePending)))
    } else if (paymentSummary.remaining_balance > 0) {
      setPayStage('BALANCE')
      setPayAmount(String(Math.round(paymentSummary.remaining_balance)))
    }
    if (purchase.payment_method === 'HOME_LOAN') {
      setPayMethod('HOME_LOAN')
      setLoanStatus('APPLIED')
    }
  }, [
    purchase.id,
    purchase.payment_method,
    advancePending,
    paymentSummary.remaining_balance,
  ])

  useEffect(() => {
    if (registration) {
      setRegForm({
        saleDeedStatus: registration.sale_deed_status || 'PENDING',
        appointmentDate: registration.appointment_date || '',
        registrationStatus: registration.registration_status || 'REGISTRATION_PENDING',
        registrationOffice: registration.registration_office || '',
        registrationReferenceNumber: registration.registration_reference_number || '',
      })
    }
  }, [registration])

  useEffect(() => {
    let active = true
    let objectUrl = ''
    if (paymentSummary.has_upi_qr) {
      fetchAuthorizedBlobUrl(`/purchases/${purchase.id}/upi-qr`).then((url) => {
        if (active && url) {
          objectUrl = url
          setQrBlobUrl(url)
        }
      })
    } else {
      setQrBlobUrl('')
    }
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [purchase.id, paymentSummary.has_upi_qr, paymentSummary.upi_id])

  useEffect(() => {
    if (isOwner) {
      getOwnerPaymentProfile().then((res) => {
        if (res.success && res.data) {
          setUpiForm({
            upiId: res.data.upiId || '',
            displayName: res.data.ownerName || '',
            mobileNumber: res.data.mobileNumber || '',
            instructions: res.data.instructions || '',
          })
        }
      })
    }
  }, [isOwner])

  const openAuthorizedDoc = async (apiPath, title) => {
    setBusy(`doc-${apiPath}`)
    const url = await fetchAuthorizedBlobUrl(apiPath)
    setBusy('')
    if (!url) {
      notify.error('Document unavailable', 'Could not fetch this private document or authorization failed.')
      return
    }
    setPreviewDoc({ url, title })
  }

  const closePreview = () => {
    if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url)
    setPreviewDoc(null)
  }

  const handleGenerateAgreement = async () => {
    setBusy('generate-agreement')
    const res = await generateSaleAgreement(purchase.id, {
      changeNotes: changeNotes.trim() || undefined,
    })
    setBusy('')
    if (res.success) {
      setChangeNotes('')
      notify.success('Sale Agreement generated', res.message)
      onReload()
    } else {
      notify.error('Could not generate agreement', res.message)
    }
  }

  const handleReviewAgreement = async (action) => {
    if (action === 'request_changes' && !reviewNotes.trim()) {
      notify.error('Details needed', 'Please describe the requested changes before submitting.')
      return
    }
    setBusy(`review-${action}`)
    const res = await reviewSaleAgreement(purchase.id, {
      action,
      notes: reviewNotes.trim() || undefined,
    })
    setBusy('')
    if (res.success) {
      setReviewNotes('')
      notify.success('Agreement updated', res.message)
      onReload()
    } else {
      notify.error('Action failed', res.message)
    }
  }

  const handleSaveSignature = async ({ dataUrl }) => {
    setBusy('sign')
    const res = await signPurchaseAgreement(purchase.id, dataUrl)
    setBusy('')
    if (res.success) {
      setSigOpen(false)
      notify.success('Signature saved', res.message)
      onReload()
    } else {
      notify.error('Could not save signature', res.message)
    }
  }

  const handleSaveOwnerUpi = async (e) => {
    e.preventDefault()
    if (!upiForm.upiId.trim()) {
      notify.error('UPI ID required', 'Enter a valid UPI ID such as name@okicici.')
      return
    }
    setBusy('save-upi')
    const res = await saveOwnerPaymentProfile(null, {
      upiId: upiForm.upiId.trim(),
      displayName: upiForm.displayName.trim() || 'Property Owner',
      mobileNumber: upiForm.mobileNumber.trim() || undefined,
      instructions: upiForm.instructions.trim() || undefined,
      acceptedMethods: ['UPI', 'Bank Transfer', 'Home Loan'],
    })
    if (!res.success) {
      setBusy('')
      notify.error('Could not save UPI settings', res.message)
      return
    }
    if (qrFile) {
      const fd = new FormData()
      fd.append('file', qrFile)
      try {
        const qrRes = await apiClient.post('/payments/upi-qr', fd)
        if (!qrRes?.success) {
          setBusy('')
          notify.error('UPI QR upload failed', qrRes?.message || 'Could not save QR image.')
          return
        }
        setQrFile(null)
      } catch (err) {
        setBusy('')
        notify.error('UPI QR upload failed', err?.message || 'Could not upload QR image.')
        return
      }
    }
    setBusy('')
    notify.success('UPI details saved', 'Buyers will see your configured UPI ID and QR code.')
    onReload()
  }

  const handleSubmitPayment = async (e) => {
    e.preventDefault()
    if (!payAmount || Number(payAmount) <= 0) {
      notify.error('Invalid amount', 'Payment amount must be greater than zero.')
      return
    }
    if (!utrRef.trim()) {
      notify.error('UTR required', 'Enter the UTR or bank transaction reference number.')
      return
    }
    setBusy('submit-payment')
    const res = await submitPurchasePayment(purchase.id, {
      paymentStage: payStage,
      amount: Number(payAmount),
      paymentMethod: payMethod,
      utrReference: utrRef.trim(),
      paymentDate: payDate,
      screenshotFile: payFile,
      loanBankName: payMethod === 'HOME_LOAN' ? loanBank : undefined,
      loanApplicationStatus: payMethod === 'HOME_LOAN' ? loanStatus : undefined,
      loanDisbursedAmount: payMethod === 'HOME_LOAN' && loanDisbursed ? Number(loanDisbursed) : undefined,
    })
    setBusy('')
    if (res.success) {
      setUtrRef('')
      setPayFile(null)
      notify.success('Payment submitted', 'Submitted with Pending Verification status until the owner verifies.')
      onReload()
    } else {
      notify.error('Payment submission failed', res.message)
    }
  }

  const handleVerifyPayment = async (payId, action) => {
    setBusy(`verify-${payId}-${action}`)
    const res = await verifyPurchasePayment(purchase.id, payId, {
      action,
      remarks: verifyRemarks[payId] || undefined,
    })
    setBusy('')
    if (res.success) {
      notify.success(action === 'verify' ? 'Payment verified' : 'Payment rejected', res.message)
      onReload()
    } else {
      notify.error('Verification failed', res.message)
    }
  }

  const handleLoanUpdate = async (pay, nextLoanStatus) => {
    setBusy(`loan-${pay.id}`)
    const res = await updateLoanTracking(purchase.id, pay.id, {
      loanBankName: pay.loan_bank_name || undefined,
      loanApplicationStatus: nextLoanStatus,
      loanDisbursedAmount: pay.loan_disbursed_amount || undefined,
    })
    setBusy('')
    if (res.success) {
      notify.success('Loan status updated', res.message)
      onReload()
    } else {
      notify.error('Could not update loan', res.message)
    }
  }

  const handleSaveRegistration = async (e) => {
    e.preventDefault()
    setBusy('save-reg')
    const res = await updateRegistrationDetails(purchase.id, regForm)
    if (res.success && regProofFile) {
      const up = await uploadRegistrationProof(purchase.id, regProofFile)
      if (!up.success) notify.error('Proof upload failed', up.message)
      setRegProofFile(null)
    }
    setBusy('')
    if (res.success) {
      notify.success('Registration updated', res.message)
      onReload()
    } else {
      notify.error('Could not update registration', res.message)
    }
  }

  const handleConfirmHandover = async () => {
    setBusy('confirm-handover')
    const res = await confirmPropertyHandover(purchase.id, {
      handoverDate,
      remarks: handoverRemarks.trim() || undefined,
    })
    setBusy('')
    if (res.success) {
      notify.success('Handover updated', res.message)
      onReload()
    } else {
      notify.error('Could not confirm handover', res.message)
    }
  }

  const showAgreementBlock =
    focusSection === 'purchases' ||
    focusSection === 'agreements' ||
    focusSection === 'signatures' ||
    focusSection === 'history'

  const showPaymentBlock =
    focusSection === 'purchases' ||
    focusSection === 'payments' ||
    focusSection === 'history'

  const showClosingBlock =
    focusSection === 'purchases' ||
    focusSection === 'registration' ||
    focusSection === 'history'

  const canGenerateAgreement =
    isOwner &&
    ['TERMS_CONFIRMED', 'AGREEMENT_DRAFT', 'PENDING_BUYER_REVIEW'].includes(status)

  const canBuyerSign = !isOwner && status === 'PENDING_BUYER_SIGNATURE'
  const canOwnerSign = isOwner && status === 'PENDING_OWNER_SIGNATURE'

  const canBuyerPay =
    !isOwner &&
    ['SIGNED', 'ADVANCE_PENDING', 'ADVANCE_VERIFIED', 'BALANCE_PENDING', 'PAYMENT_REJECTED'].includes(status) &&
    Number(paymentSummary.remaining_balance || 0) > 0

  const canTrackRegistration = [
    'PAYMENT_COMPLETED',
    'REGISTRATION_PENDING',
    'REGISTRATION_SCHEDULED',
    'REGISTRATION_IN_PROGRESS',
    'REGISTERED',
    'POSSESSION_PENDING',
    'TRANSACTION_COMPLETED',
  ].includes(status)

  const canConfirmHandover = ['REGISTERED', 'POSSESSION_PENDING'].includes(status)

  return (
    <div className="space-y-4">
      {/* STEP 5 & 6: SALE AGREEMENT + E-SIGNATURES */}
      {showAgreementBlock ? (
        <section className="rounded-xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-accent" />
              <h4 className="font-display text-sm font-bold text-ink">Sale Agreement & E-Signatures</h4>
            </div>
            {agreement ? (
              <div className="flex items-center gap-2">
                <Badge tone="info">v{agreement.version || 1}</Badge>
                <StatusBadge status={formatPurchaseStatus(agreement.agreement_status || status)} />
              </div>
            ) : (
              <Badge tone="neutral">Not generated yet</Badge>
            )}
          </div>

          {!agreement ? (
            <div className="mt-3 space-y-3">
              <p className="text-[11px] text-muted">
                {status === 'TERMS_CONFIRMED'
                  ? 'Purchase terms are mutually confirmed. The owner can now generate Version 1 of the Sale Agreement PDF.'
                  : 'Complete offer acceptance, price negotiation, and mutual terms confirmation before generating the Sale Agreement.'}
              </p>
              {canGenerateAgreement ? (
                <Button size="sm" onClick={handleGenerateAgreement} loading={busy === 'generate-agreement'}>
                  <FileText className="h-3.5 w-3.5" /> Generate Sale Agreement
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-3 text-[11px]">
                <div className="rounded-lg bg-surface2 p-2.5">
                  <p className="text-muted">Agreement ID</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold text-ink">{agreement.agreement_number || agreement.id}</p>
                </div>
                <div className="rounded-lg bg-surface2 p-2.5">
                  <p className="text-muted">Final Purchase Amount</p>
                  <p className="mt-0.5 font-semibold text-ink">{formatINR(agreement.structured_terms?.agreed_sale_price || agreement.structured_terms?.final_price || purchase.current_agreed_price || purchase.offered_price)}</p>
                </div>
                <div className="rounded-lg bg-surface2 p-2.5">
                  <p className="text-muted">Document Hash (SHA-256)</p>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-ink" title={agreement.document_hash || ''}>
                    {agreement.document_hash || 'Generated with PDF'}
                  </p>
                </div>
              </div>

              {agreement.change_request ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                  <p className="font-semibold">Buyer Change Request</p>
                  <p className="mt-1">{agreement.change_request}</p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === `doc-/purchases/${purchase.id}/agreement/pdf`}
                  onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/agreement/pdf`, `Sale Agreement v${agreement.version} PDF`)}
                >
                  <ExternalLink className="h-3.5 w-3.5" /> View / Download Agreement PDF
                </Button>
                {canBuyerSign ? (
                  <Button size="sm" onClick={() => setSigOpen(true)}>
                    <PenTool className="h-3.5 w-3.5" /> Draw & Submit Buyer Signature
                  </Button>
                ) : null}
                {canOwnerSign ? (
                  <Button size="sm" onClick={() => setSigOpen(true)}>
                    <PenTool className="h-3.5 w-3.5" /> Draw & Submit Owner Signature
                  </Button>
                ) : null}
              </div>

              {!isOwner && status === 'PENDING_BUYER_REVIEW' ? (
                <div className="rounded-xl border border-accent/20 bg-accent-soft/40 p-3 space-y-2.5">
                  <p className="text-[11px] font-semibold text-ink">Buyer Agreement Review</p>
                  <textarea
                    rows={2}
                    className="input text-[11px]"
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Optional notes or required changes before approving..."
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => handleReviewAgreement('approve')} loading={busy === 'review-approve'}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve Agreement
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleReviewAgreement('request_changes')} loading={busy === 'review-request_changes'}>
                      Request Changes
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => handleReviewAgreement('reject')} loading={busy === 'review-reject'}>
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  </div>
                </div>
              ) : null}

              {canGenerateAgreement ? (
                <div className="rounded-xl border border-line bg-surface2/60 p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-ink">Revise & Generate Next Agreement Version</p>
                  <input
                    type="text"
                    className="input text-[11px]"
                    value={changeNotes}
                    onChange={(e) => setChangeNotes(e.target.value)}
                    placeholder="Revision summary (preserved in version history)..."
                  />
                  <Button size="sm" variant="secondary" onClick={handleGenerateAgreement} loading={busy === 'generate-agreement'}>
                    Generate Revised Agreement (v{(agreement.version || 1) + 1})
                  </Button>
                </div>
              ) : null}

              {/* Signatures panel */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line p-3 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">Buyer Signature</span>
                    <Badge tone={agreement.buyer_signed_at ? 'success' : 'warning'}>
                      {agreement.buyer_signed_at ? 'Signed' : 'Pending'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted">
                    {agreement.buyer_signed_at
                      ? `Signed on ${formatDateTime(agreement.buyer_signed_at)}`
                      : 'Buyer signs first after approving the agreement.'}
                  </p>
                </div>
                <div className="rounded-xl border border-line p-3 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">Owner Signature</span>
                    <Badge tone={agreement.seller_signed_at ? 'success' : 'warning'}>
                      {agreement.seller_signed_at ? 'Signed' : 'Pending'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-muted">
                    {agreement.seller_signed_at
                      ? `Signed on ${formatDateTime(agreement.seller_signed_at)}`
                      : 'Owner countersigns after Buyer signature is submitted.'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[10.5px] leading-relaxed text-blue-950">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <p>
                  <span className="font-semibold">Legal Notice:</span> A finger-drawn signature image on Rentora records internal platform acknowledgment only and is not a legally certified digital signature. Formal sale execution must comply with applicable Indian stamp duty, e-signature, and Sub-Registrar registration laws.
                </p>
              </div>

              {agreement.versions?.length ? (
                <div className="space-y-1.5 border-t border-line pt-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Version History</p>
                  {agreement.versions.map((ver) => (
                    <div key={ver.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface2 px-3 py-2 text-[10.5px]">
                      <div>
                        <span className="font-semibold text-ink">Version {ver.version}</span>
                        <span className="ml-2 text-muted">{formatDateTime(ver.created_at)}</span>
                        {ver.change_notes ? <p className="text-muted">Note: {ver.change_notes}</p> : null}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/agreement/pdf?version=${ver.version}`, `Agreement v${ver.version} PDF`)}
                      >
                        <Download className="h-3 w-3" /> v{ver.version} PDF
                      </Button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* STEP 7 & 8: ADVANCE + BALANCE PAYMENTS & HOME LOAN TRACKING */}
      {showPaymentBlock ? (
        <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-accent" />
              <h4 className="font-display text-sm font-bold text-ink">Payments & Verification</h4>
            </div>
            <Badge tone={paymentSummary.remaining_balance === 0 && paymentSummary.total_price > 0 ? 'success' : 'info'}>
              Remaining: {formatINR(paymentSummary.remaining_balance || 0)}
            </Badge>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-4 text-[11px]">
            <div className="rounded-lg bg-surface2 p-2.5">
              <p className="text-muted">Total Price</p>
              <p className="mt-0.5 font-bold text-ink">{formatINR(paymentSummary.total_price || 0)}</p>
            </div>
            <div className="rounded-lg bg-surface2 p-2.5">
              <p className="text-muted">Advance Verified</p>
              <p className="mt-0.5 font-bold text-emerald-700">{formatINR(paymentSummary.verified_advance || 0)}</p>
            </div>
            <div className="rounded-lg bg-surface2 p-2.5">
              <p className="text-muted">Balance Verified</p>
              <p className="mt-0.5 font-bold text-emerald-700">{formatINR(paymentSummary.verified_balance || 0)}</p>
            </div>
            <div className="rounded-lg bg-surface2 p-2.5">
              <p className="text-muted">Remaining Balance</p>
              <p className="mt-0.5 font-bold text-ink">{formatINR(paymentSummary.remaining_balance || 0)}</p>
            </div>
          </div>

          {/* Owner UPI Config (Owner can configure, Buyer views) */}
          {isOwner ? (
            <form onSubmit={handleSaveOwnerUpi} className="rounded-xl border border-line bg-surface2/60 p-3 space-y-2.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                <QrCode className="h-3.5 w-3.5 text-accent" /> Owner UPI ID & QR Configuration
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  className="input text-[11px]"
                  value={upiForm.upiId}
                  onChange={(e) => setUpiForm((f) => ({ ...f, upiId: e.target.value }))}
                  placeholder="UPI ID (e.g. rentoraowner@okicici)"
                />
                <input
                  type="text"
                  className="input text-[11px]"
                  value={upiForm.displayName}
                  onChange={(e) => setUpiForm((f) => ({ ...f, displayName: e.target.value }))}
                  placeholder="Account / Beneficiary Name"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setQrFile(e.target.files?.[0] || null)}
                  className="text-[10.5px] text-muted"
                />
                <Button type="submit" size="sm" variant="secondary" loading={busy === 'save-upi'}>
                  Save UPI & QR
                </Button>
                {qrBlobUrl ? (
                  <img src={qrBlobUrl} alt="Owner UPI QR" className="h-14 w-14 rounded-lg border border-line bg-white object-contain p-0.5" />
                ) : null}
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-line bg-surface2/60 p-3 text-[11px]">
              {qrBlobUrl ? (
                <img src={qrBlobUrl} alt="Owner UPI QR" className="h-24 w-24 rounded-xl border border-line bg-white object-contain p-1" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-line text-center text-[9.5px] text-muted">
                  UPI QR not uploaded
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-ink">Owner Payment Details (External Payment)</p>
                <p className="text-muted">
                  UPI ID: <span className="font-mono font-semibold text-ink">{paymentSummary.upi_id || 'Ask owner to configure UPI ID'}</span>
                </p>
                {paymentSummary.upi_display_name ? (
                  <p className="text-muted">Beneficiary: {paymentSummary.upi_display_name}</p>
                ) : null}
                <p className="text-[10px] text-muted">
                  Pay outside Rentora via UPI/Bank/Loan, then submit your UTR & screenshot below. Payments remain Pending Verification until confirmed by the owner.
                </p>
              </div>
            </div>
          )}

          {/* Buyer Payment Submission Form */}
          {canBuyerPay ? (
            <form onSubmit={handleSubmitPayment} className="rounded-xl border border-accent/20 bg-accent-soft/30 p-3.5 space-y-3">
              <p className="text-[11px] font-semibold text-ink">
                Submit {payStage === 'ADVANCE' ? 'Advance' : 'Balance'} Payment Proof
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">Payment Stage</label>
                  <select className="input text-[11px]" value={payStage} onChange={(e) => setPayStage(e.target.value)}>
                    <option value="ADVANCE">Advance Payment</option>
                    <option value="BALANCE">Balance Payment</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">Amount (INR) *</label>
                  <input type="number" min="1" step="1" className="input text-[11px]" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">Method</label>
                  <select className="input text-[11px]" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT / RTGS / IMPS)</option>
                    <option value="HOME_LOAN">Home Loan Disbursement</option>
                    <option value="CHEQUE">Cheque / DD</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">UTR / Transaction Reference *</label>
                  <input type="text" className="input text-[11px]" value={utrRef} onChange={(e) => setUtrRef(e.target.value)} placeholder="e.g. UTR412098765432" required />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">Payment Date *</label>
                  <input type="date" className="input text-[11px]" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold text-muted">Payment Screenshot (PNG/JPG/PDF)</label>
                  <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(e) => setPayFile(e.target.files?.[0] || null)} className="input py-1.5 text-[10.5px]" />
                </div>
              </div>

              {payMethod === 'HOME_LOAN' ? (
                <div className="grid gap-2.5 rounded-lg border border-line bg-surface p-2.5 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-muted">Bank / Institution</label>
                    <input type="text" className="input text-[11px]" value={loanBank} onChange={(e) => setLoanBank(e.target.value)} placeholder="e.g. SBI Home Loans" />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-muted">Loan Status</label>
                    <select className="input text-[11px]" value={loanStatus} onChange={(e) => setLoanStatus(e.target.value)}>
                      <option value="APPLIED">Applied</option>
                      <option value="UNDER_PROCESSING">Under Processing</option>
                      <option value="SANCTIONED">Sanctioned / Approved</option>
                      <option value="DISBURSED">Disbursed</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold text-muted">Disbursed Amount (INR)</label>
                    <input type="number" min="0" className="input text-[11px]" value={loanDisbursed} onChange={(e) => setLoanDisbursed(e.target.value)} placeholder="0" />
                  </div>
                </div>
              ) : null}

              <Button type="submit" size="sm" loading={busy === 'submit-payment'}>
                <Upload className="h-3.5 w-3.5" /> Submit Payment for Owner Verification
              </Button>
            </form>
          ) : null}

          {/* Payment History & Verification Records */}
          <div className="space-y-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">Submitted Payments</p>
            {purchase.payments?.length ? (
              purchase.payments.map((pay) => (
                <div key={pay.id} className="rounded-xl border border-line p-3 text-[11px] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={pay.payment_stage === 'ADVANCE' ? 'info' : 'neutral'}>{pay.payment_stage}</Badge>
                      <span className="font-bold text-ink">{formatINR(pay.amount)}</span>
                      <span className="text-muted">· {pay.payment_method}</span>
                      <span className="font-mono text-[10px] text-muted">UTR: {pay.utr_reference}</span>
                    </div>
                    <StatusBadge status={formatPurchaseStatus(pay.status)} />
                  </div>

                  <p className="text-[10px] text-muted">
                    Paid on {formatDate(pay.payment_date)} · Submitted {formatDateTime(pay.created_at)}
                    {pay.verification_remarks ? ` · Remarks: ${pay.verification_remarks}` : ''}
                  </p>

                  {pay.payment_method === 'HOME_LOAN' || pay.loan_bank_name ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface2 px-2.5 py-2 text-[10px]">
                      <span>
                        Home Loan: <span className="font-semibold text-ink">{pay.loan_bank_name || 'Bank not specified'}</span> · Status:{' '}
                        <span className="font-semibold text-ink">{pay.loan_application_status}</span>
                        {pay.loan_disbursed_amount ? ` · Disbursed: ${formatINR(pay.loan_disbursed_amount)}` : ''}
                      </span>
                      {pay.loan_application_status !== 'DISBURSED' ? (
                        <select
                          aria-label="Update loan status"
                          className="input h-7 w-auto py-0 text-[10px]"
                          value={pay.loan_application_status}
                          onChange={(e) => handleLoanUpdate(pay, e.target.value)}
                          disabled={busy === `loan-${pay.id}`}
                        >
                          <option value="APPLIED">Applied</option>
                          <option value="UNDER_PROCESSING">Under Processing</option>
                          <option value="SANCTIONED">Sanctioned</option>
                          <option value="DISBURSED">Disbursed</option>
                          <option value="REJECTED">Rejected</option>
                        </select>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {pay.has_screenshot ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/payments/${pay.id}/screenshot`, `Payment Screenshot (${pay.utr_reference})`)}
                      >
                        View Screenshot
                      </Button>
                    ) : null}
                    {pay.status === 'VERIFIED' ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/payments/${pay.id}/receipt.pdf`, `Payment Receipt (${pay.utr_reference}) PDF`)}
                      >
                        <Receipt className="h-3.5 w-3.5" /> Download Receipt PDF
                      </Button>
                    ) : null}
                  </div>

                  {isOwner && pay.status === 'PENDING_VERIFICATION' ? (
                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
                      <input
                        type="text"
                        className="input flex-1 text-[10.5px]"
                        placeholder="Verification remarks (optional)"
                        value={verifyRemarks[pay.id] || ''}
                        onChange={(e) => setVerifyRemarks((m) => ({ ...m, [pay.id]: e.target.value }))}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleVerifyPayment(pay.id, 'verify')}
                        loading={busy === `verify-${pay.id}-verify`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verify Payment
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleVerifyPayment(pay.id, 'reject')}
                        loading={busy === `verify-${pay.id}-reject`}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="rounded-lg bg-surface2 px-3 py-3 text-center text-[10.5px] text-muted">
                {['SIGNED', 'ADVANCE_PENDING'].includes(status)
                  ? 'No payments submitted yet. Buyer can submit Advance Payment after inspecting Owner UPI details.'
                  : 'Payments unlock once both parties sign the Sale Agreement.'}
              </p>
            )}
          </div>
        </section>
      ) : null}

      {/* STEP 9 & 10: REGISTRATION TRACKING & PROPERTY HANDOVER */}
      {showClosingBlock ? (
        <section className="rounded-xl border border-line bg-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-accent" />
              <h4 className="font-display text-sm font-bold text-ink">Registration Tracking & Possession Handover</h4>
            </div>
            {registration ? (
              <StatusBadge status={formatPurchaseStatus(registration.registration_status)} />
            ) : (
              <Badge tone="neutral">Awaiting payment completion</Badge>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[10.5px] leading-relaxed text-amber-950">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>
              <span className="font-semibold">Registration Tracking Notice:</span> Rentora only tracks your Sub-Registrar appointment and filing milestones. Actual Sale Deed execution and legal ownership transfer must be completed through the Sub-Registrar Office and applicable legal procedure.
            </p>
          </div>

          {canTrackRegistration ? (
            <>
              {isOwner ? (
                <form onSubmit={handleSaveRegistration} className="rounded-xl border border-line bg-surface2/60 p-3.5 space-y-3">
                  <p className="text-[11px] font-semibold text-ink">Update Registration & Deed Proof</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Sale Deed Preparation</label>
                      <select
                        className="input text-[11px]"
                        value={regForm.saleDeedStatus}
                        onChange={(e) => setRegForm((f) => ({ ...f, saleDeedStatus: e.target.value }))}
                      >
                        <option value="PENDING">Pending</option>
                        <option value="DRAFTED">Drafted</option>
                        <option value="READY">Ready for Registration</option>
                        <option value="EXECUTED">Executed</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Registration Status</label>
                      <select
                        className="input text-[11px]"
                        value={regForm.registrationStatus}
                        onChange={(e) => setRegForm((f) => ({ ...f, registrationStatus: e.target.value }))}
                      >
                        <option value="REGISTRATION_PENDING">Registration Pending</option>
                        <option value="REGISTRATION_SCHEDULED">Registration Scheduled</option>
                        <option value="REGISTRATION_IN_PROGRESS">Registration In Progress</option>
                        <option value="REGISTERED">Registered</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Appointment Date</label>
                      <input
                        type="date"
                        className="input text-[11px]"
                        value={regForm.appointmentDate}
                        onChange={(e) => setRegForm((f) => ({ ...f, appointmentDate: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Sub-Registrar Office</label>
                      <input
                        type="text"
                        className="input text-[11px]"
                        value={regForm.registrationOffice}
                        onChange={(e) => setRegForm((f) => ({ ...f, registrationOffice: e.target.value }))}
                        placeholder="e.g. Gandhipuram Sub-Registrar Office"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Registration Reference / Document No.</label>
                      <input
                        type="text"
                        className="input text-[11px]"
                        value={regForm.registrationReferenceNumber}
                        onChange={(e) => setRegForm((f) => ({ ...f, registrationReferenceNumber: e.target.value }))}
                        placeholder="e.g. DOC-CBE-2026-00412"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold text-muted">Upload Registration Proof (PDF/Image)</label>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={(e) => setRegProofFile(e.target.files?.[0] || null)}
                        className="input py-1.5 text-[10.5px]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" size="sm" loading={busy === 'save-reg'}>
                      Save Registration Update
                    </Button>
                    {registration?.has_proof ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/registration/proof`, 'Registration Proof Document')}
                      >
                        View Uploaded Proof
                      </Button>
                    ) : null}
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-line bg-surface2/60 p-3.5 text-[11px] space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <p><span className="text-muted">Sale Deed:</span> <span className="font-semibold text-ink">{registration?.sale_deed_status || 'PENDING'}</span></p>
                    <p><span className="text-muted">Appointment:</span> <span className="font-semibold text-ink">{registration?.appointment_date ? formatDate(registration.appointment_date) : 'Not scheduled'}</span></p>
                    <p><span className="text-muted">Office:</span> <span className="font-semibold text-ink">{registration?.registration_office || '—'}</span></p>
                    <p><span className="text-muted">Reference No:</span> <span className="font-mono font-semibold text-ink">{registration?.registration_reference_number || '—'}</span></p>
                  </div>
                  {registration?.has_proof ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openAuthorizedDoc(`/purchases/${purchase.id}/registration/proof`, 'Registration Proof Document')}
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View Registration Proof
                    </Button>
                  ) : null}
                </div>
              )}

              {/* Handover */}
              <div className="rounded-xl border border-line p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink">
                    <KeyRound className="h-4 w-4 text-accent" /> Possession Handover
                  </p>
                  {status === 'TRANSACTION_COMPLETED' ? (
                    <Badge tone="success">TRANSACTION COMPLETED · PROPERTY SOLD</Badge>
                  ) : null}
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 text-[11px]">
                  <div className="rounded-lg bg-surface2 p-2.5">
                    <p className="text-muted">Owner Handover Confirmation</p>
                    <p className="mt-0.5 font-semibold text-ink">
                      {handover?.owner_confirmed ? `Confirmed (${formatDateTime(handover.owner_confirmed_at)})` : 'Pending'}
                    </p>
                    {handover?.owner_remarks ? <p className="mt-0.5 text-muted">{handover.owner_remarks}</p> : null}
                  </div>
                  <div className="rounded-lg bg-surface2 p-2.5">
                    <p className="text-muted">Buyer Handover Confirmation</p>
                    <p className="mt-0.5 font-semibold text-ink">
                      {handover?.buyer_confirmed ? `Confirmed (${formatDateTime(handover.buyer_confirmed_at)})` : 'Pending'}
                    </p>
                    {handover?.buyer_remarks ? <p className="mt-0.5 text-muted">{handover.buyer_remarks}</p> : null}
                  </div>
                </div>

                {canConfirmHandover && ((isOwner && !handover?.owner_confirmed) || (!isOwner && !handover?.buyer_confirmed)) ? (
                  <div className="space-y-2 border-t border-line pt-2.5">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-muted">Handover Date</label>
                        <input
                          type="date"
                          className="input text-[11px]"
                          value={handoverDate}
                          onChange={(e) => setHandoverDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-muted">Handover Remarks</label>
                        <input
                          type="text"
                          className="input text-[11px]"
                          value={handoverRemarks}
                          onChange={(e) => setHandoverRemarks(e.target.value)}
                          placeholder="Keys & original documents handed over..."
                        />
                      </div>
                    </div>
                    <Button size="sm" onClick={handleConfirmHandover} loading={busy === 'confirm-handover'}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm {isOwner ? 'Possession Handover' : 'Property Handover'}
                    </Button>
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <p className="rounded-lg bg-surface2 px-3 py-3 text-center text-[10.5px] text-muted">
              Registration tracking unlocks once the full purchase payment is verified by the owner.
            </p>
          )}
        </section>
      ) : null}

      <SignaturePad
        open={sigOpen}
        onClose={() => setSigOpen(false)}
        onSave={handleSaveSignature}
        title={isOwner ? 'Owner E-Signature' : 'Buyer E-Signature'}
        partyName={isOwner ? purchase.owner_summary?.name : purchase.buyer_summary?.name}
      />

      <AuthorizedPreviewModal
        url={previewDoc?.url}
        title={previewDoc?.title}
        onClose={closePreview}
      />
    </div>
  )
}
