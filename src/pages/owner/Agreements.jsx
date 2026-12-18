import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Download,
  Eye,
  FileSignature,
  FileText,
  Info,
  Plus,
  Send,
  ShieldCheck,
  PenLine,
  RefreshCw,
} from 'lucide-react'
import {
  listAgreements as loadAgreements,
  createAgreement,
  downloadAgreementFile,
  getAgreementStats,
  recordSignature,
  reviseAgreement,
  createSaleAgreement,
  listSaleAgreements,
  recordSaleSignature,
} from '../../services/agreementService'
import { agreementStatuses } from '../../data/mock/agreements'
import { getOwnerContacts } from '../../services/userService'
import { agreementSchema } from '../../validations'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import Tabs from '../../components/common/Tabs'
import StatCard from '../../components/common/StatCard'
import AgreementCard from '../../components/agreement/AgreementCard'
import AgreementPreview from '../../components/agreement/AgreementPreview'
import AgreementTimeline from '../../components/agreement/AgreementTimeline'
import Drawer from '../../components/common/Drawer'
import Modal from '../../components/common/Modal'
import Button from '../../components/common/Button'
import Input from '../../components/common/Input'
import Select from '../../components/common/Select'
import Textarea from '../../components/common/Textarea'
import DocumentUploader from '../../components/common/DocumentUploader'
import LoadingState from '../../components/common/LoadingState'
import EmptyState from '../../components/common/EmptyState'
import Badge from '../../components/common/Badge'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import SignaturePad from '../../components/agreement/SignaturePad'
import { notify } from '../../components/common/Toast'
import { formatDate, INR } from '../../utils/format'
import { downloadAgreement } from '../../utils/export'

const filters = ['All', 'Draft', 'Pending Tenant Review', 'Changes Requested', 'Pending Signatures', 'Active', 'Expired']

export default function OwnerAgreements() {
  usePageTitle('Rental agreements')
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState('All')
  const [selectedId, setSelectedId] = useState(null)
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1')
  const [uploaded, setUploaded] = useState(null)
  const [extraTerms, setExtraTerms] = useState('')
  const [saving, setSaving] = useState(false)
  const [signOpen, setSignOpen] = useState(false)
  const [reviseOpen, setReviseOpen] = useState(false)
  const [revisedTerms, setRevisedTerms] = useState('')
  const [saleOpen, setSaleOpen] = useState(false)
  const [saleSigningId, setSaleSigningId] = useState(null)
  const [saleDraft, setSaleDraft] = useState({
    propertyId: '',
    buyerId: '',
    salePrice: '',
    advanceAmount: '',
    remainingBalance: '',
    paymentSchedule: '',
    expectedCompletionDate: '',
    possessionTerms: '',
    cancellationRefund: '',
    disputeResolution: '',
    additionalTerms: '',
  })

  const { data: agreements = [], loading, reload } = useApi(() => loadAgreements({ ownerId: user.id }), [user.id])
  const { data: stats, reload: reloadStats } = useApi(() => getAgreementStats(user.id), [user.id])
  const { data: contacts } = useApi(() => getOwnerContacts(user.id), [user.id])
  const properties = contacts?.properties || []
  const tenants = contacts?.tenants || []
  const buyers = contacts?.buyers || []
  const { data: saleAgreements = [], reload: reloadSale } = useApi(
    () => listSaleAgreements({ sellerId: user.id }),
    [user.id],
  )

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(agreementSchema),
    defaultValues: {
      propertyId: '',
      tenantId: '',
      agreementType: 'Residential Rental Agreement',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
      monthlyRent: '',
      securityDeposit: '',
      rentDueDay: 5,
      noticePeriod: 60,
      maintenanceResponsibility: 'Tenant',
    },
  })
  const propertyId = watch('propertyId')
  const selectedProperty = properties.find((property) => property.id === propertyId)
  const selected = agreements.find((agreement) => agreement.id === selectedId) || null

  useEffect(() => {
    if (selectedProperty) {
      setValue('monthlyRent', selectedProperty.monthlyRent || '')
      setValue('securityDeposit', selectedProperty.securityDeposit || '')
      setValue('rentDueDay', selectedProperty.rentDueDay || 5)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId])

  useEffect(() => {
    if (selected) setRevisedTerms(selected.terms?.join('\n') || '')
  }, [selected])

  useEffect(() => {
    if (!createOpen) return
    if (properties.length && !watch('propertyId')) {
      const first = properties[0]
      setValue('propertyId', first.id)
      setValue('monthlyRent', first.monthlyRent || '')
      setValue('securityDeposit', first.securityDeposit || '')
      setValue('rentDueDay', first.rentDueDay || 5)
    }
    if (tenants.length && !watch('tenantId')) setValue('tenantId', tenants[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen, properties, tenants])

  const counts = useMemo(() => {
    const map = { All: agreements.length }
    agreementStatuses.forEach((status) => { map[status] = agreements.filter((item) => item.status === status).length })
    return map
  }, [agreements])

  const filtered = filter === 'All' ? agreements : agreements.filter((agreement) => agreement.status === filter)

  const openCreate = () => {
    reset({
      propertyId: properties[0]?.id || '',
      tenantId: tenants[0]?.id || '',
      agreementType: 'Residential Rental Agreement',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)).toISOString().slice(0, 10),
      monthlyRent: properties[0]?.monthlyRent || '',
      securityDeposit: properties[0]?.securityDeposit || '',
      rentDueDay: properties[0]?.rentDueDay || 5,
      noticePeriod: 60,
      maintenanceResponsibility: 'Tenant',
    })
    setUploaded(null)
    setExtraTerms('')
    setCreateOpen(true)
  }

  const closeCreate = () => {
    setCreateOpen(false)
    const next = new URLSearchParams(params)
    next.delete('new')
    setParams(next, { replace: true })
  }

  const submitAgreement = async (values) => {
    setSaving(true)
    const baseTerms = [
      `The tenant shall pay monthly rent on or before the ${values.rentDueDay}th day of each English calendar month.`,
      'The security deposit is refundable after deduction of unpaid dues and documented damages.',
      `Either party may terminate this tenancy by giving ${values.noticePeriod} days’ written notice.`,
      `Maintenance responsibility: ${values.maintenanceResponsibility}.`,
    ]
    const customTerms = extraTerms.split('\n').map((line) => line.trim()).filter(Boolean)
    const response = await createAgreement(user.id, {
      ...values,
      agreementType: values.agreementType,
      uploadedFile: uploaded?.file || null,
      uploadedFileName: uploaded?.fileName,
      uploadedFileSize: uploaded?.fileSize,
      terms: [...baseTerms, ...customTerms],
    })
    setSaving(false)
    if (response.success) {
      notify.success('Agreement sent', 'The tenant can review the agreement from their Documents area.')
      closeCreate()
      reload()
      reloadStats()
      setSelectedId(response.data.id)
    } else notify.error('Could not create agreement', response.message)
  }

  const signAsOwner = async (signature) => {
    if (!signature?.dataUrl) {
      notify.error('Signature required', 'Draw your signature before saving.')
      return
    }
    setSaving(true)
    const response = await recordSignature(selected.id, 'owner', 'Electronic signature image', signature.dataUrl, selected.version)
    setSaving(false)
    setSignOpen(false)
    if (response.success) {
      notify.success('Owner signature recorded', response.message)
      reload()
      reloadStats()
    } else notify.error('Could not record signature', response.message)
  }

  const handleDownloadAgreement = async (item) => {
    if (localStorage.getItem('rentora_access_token') || item?.hasOriginalDocument || item?.hasDraftDocument || item?.hasFinalDocument) {
      const res = await downloadAgreementFile(item.id, `${item.agreementNumber || item.id}.pdf`)
      if (res.success) return
    }
    downloadAgreement(item, item.property, item.owner, item.tenant)
  }

  const revise = async () => {
    setSaving(true)
    const terms = revisedTerms.split('\n').map((line) => line.trim()).filter(Boolean)
    const response = await reviseAgreement(selected.id, { terms })
    setSaving(false)
    setReviseOpen(false)
    if (response.success) {
      notify.success('Agreement re-sent', 'The revised agreement is back with the tenant for review.')
      reload()
      reloadStats()
    } else notify.error('Could not revise agreement', response.message)
  }

  const submitSaleAgreement = async (event) => {
    event.preventDefault()
    if (!saleDraft.propertyId || !saleDraft.buyerId || !Number(saleDraft.salePrice) ||
        !saleDraft.paymentSchedule?.trim() || !saleDraft.expectedCompletionDate ||
        !saleDraft.possessionTerms?.trim() || !saleDraft.cancellationRefund?.trim() ||
        !saleDraft.disputeResolution?.trim()) {
      notify.error('Complete the sale terms', 'Enter the buyer, sale price, payment, completion, possession and required terms.')
      return
    }
    setSaving(true)
    const response = await createSaleAgreement(user.id, saleDraft)
    setSaving(false)
    if (response.success) {
      notify.success('Sale agreement created', 'The buyer can review the agreement from Documents.')
      setSaleOpen(false)
      reloadSale()
    } else notify.error('Could not create sale agreement', response.message)
  }

  const signSale = async (signature) => {
    if (!signature?.dataUrl) return
    setSaving(true)
    const response = await recordSaleSignature(saleSigningId, 'seller', signature.dataUrl)
    setSaving(false)
    setSaleSigningId(null)
    if (response.success) {
      notify.success('Seller signature saved', response.message)
      reloadSale()
    } else notify.error('Could not sign sale agreement', response.message)
  }

  return (
    <div>
      <PageHeader
        title="Rental agreements"
        subtitle="Create terms, collect tenant review decisions and track signatures with acceptance clearly separated."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Documents', href: '/owner/documents' }, { label: 'Agreements' }]}
        actions={
          <>
            <Button variant="secondary" onClick={() => setSaleOpen(true)}><FileSignature className="h-4 w-4" /> New sale agreement</Button>
            <Button onClick={openCreate}><Plus className="h-4 w-4" /> New rental agreement</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total agreements" value={stats?.total || 0} icon={FileText} tone="brand" hint="Across your properties" />
        <StatCard label="Active" value={stats?.active || 0} icon={ShieldCheck} tone="green" hint="Current tenancies" />
        <StatCard label="Awaiting tenant" value={stats?.pendingReview || 0} icon={Eye} tone="amber" hint="Review decisions pending" />
        <StatCard label="Signature pending" value={stats?.pendingSignatures || 0} icon={PenLine} tone="indigo" hint="Signature is separate from acceptance" />
      </div>

      <div className="card mt-4">
        <div className="border-b border-line px-4 pt-3">
          <Tabs tabs={filters.map((item) => ({ value: item, label: item, count: counts[item] ?? 0 }))} value={filter} onChange={setFilter} />
        </div>
        <div className="flex items-center gap-2 p-3.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-accent" />
          <p className="text-[10px] leading-relaxed text-muted">
            Tenant acceptance of terms is not a legally valid signature. Actual signing and registration must follow applicable legal requirements.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {loading ? (
          <LoadingState variant="cards" rows={3} />
        ) : filtered.length ? (
          filtered.map((agreement) => (
            <AgreementCard
              key={agreement.id}
              agreement={agreement}
              perspective="owner"
              onView={() => setSelectedId(agreement.id)}
              onDownload={handleDownloadAgreement}
              actions={
                agreement.status === 'Changes Requested' ? <Badge tone="warning">Changes requested</Badge> : null
              }
            />
          ))
        ) : (
          <div className="card">
            <EmptyState
              icon={FileSignature}
              title="No agreements in this view"
              description="Create a rental agreement for one of your properties or choose another status filter."
              action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New agreement</Button>}
            />
          </div>
        )}
      </div>

      {saleAgreements.length ? (
        <div className="mt-6">
          <h2 className="mb-3 font-display text-sm font-bold text-ink">Sale agreements</h2>
          <div className="space-y-3">
            {saleAgreements.map((agreement) => (
              <div key={agreement.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[12px] font-semibold text-ink">{agreement.title}</p>
                  <p className="mt-1 text-[10px] text-muted">{agreement.buyer?.name} · {INR(agreement.salePrice)}</p>
                  <div className="mt-2 flex gap-2">
                    <Badge tone="neutral">{agreement.status}</Badge>
                    <Badge tone={agreement.sellerSignature?.status === 'Signed' ? 'success' : 'neutral'}>
                      Seller {agreement.sellerSignature?.status}
                    </Badge>
                    <Badge tone={agreement.buyerSignature?.status === 'Signed' ? 'success' : 'neutral'}>
                      Buyer {agreement.buyerSignature?.status}
                    </Badge>
                  </div>
                </div>
                {agreement.sellerSignature?.status !== 'Signed' ? (
                  <Button size="sm" onClick={() => setSaleSigningId(agreement.id)}><PenLine className="h-3.5 w-3.5" /> Sign as seller</Button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <Drawer open={Boolean(selected)} onClose={() => setSelectedId(null)} title="Agreement details" description={selected?.title} size="xl">
        {selected ? (
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone={selected.status === 'Active' ? 'success' : selected.status === 'Changes Requested' ? 'warning' : 'info'}>{selected.status}</Badge>
              <Badge tone={selected.tenantAccepted ? 'success' : 'neutral'}>{selected.tenantAccepted ? 'Terms accepted' : 'Acceptance pending'}</Badge>
              <Badge tone={selected.ownerSignature?.status === 'Signed' ? 'success' : 'neutral'}>Owner {selected.ownerSignature?.status || 'pending'}</Badge>
              <Badge tone={selected.tenantSignature?.status === 'Signed' ? 'success' : 'neutral'}>Tenant {selected.tenantSignature?.status || 'pending'}</Badge>
            </div>

            {selected.changeRequest ? (
              <div className="mb-3 rounded-lg border border-warning/20 bg-warning-soft p-3">
                <p className="text-[10px] font-semibold text-warning">Tenant requested changes</p>
                <p className="mt-1 text-[10px] leading-relaxed text-warning/90">{selected.changeRequest}</p>
              </div>
            ) : null}
            {selected.rejectionReason ? (
              <div className="mb-3 rounded-lg border border-danger/20 bg-danger-soft p-3">
                <p className="text-[10px] font-semibold text-danger">Tenant rejected the agreement</p>
                <p className="mt-1 text-[10px] leading-relaxed text-danger/90">{selected.rejectionReason}</p>
              </div>
            ) : null}

            <AgreementPreview agreement={selected} onDownload={handleDownloadAgreement} compact />

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => handleDownloadAgreement(selected)}><Download className="h-4 w-4" /> Download PDF</Button>
              {selected.tenantAccepted && selected.ownerSignature?.status !== 'Signed' ? (
                <Button onClick={() => setSignOpen(true)}><PenLine className="h-4 w-4" /> Sign agreement</Button>
              ) : null}
              {selected.status === 'Changes Requested' ? (
                <Button onClick={() => setReviseOpen(true)}><RefreshCw className="h-4 w-4" /> Revise & resend</Button>
              ) : null}
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <h3 className="text-[11px] font-bold text-ink">Agreement history</h3>
              <div className="mt-2"><AgreementTimeline history={selected.history} /></div>
            </div>

            <div className="mt-4 rounded-lg bg-warning-soft p-3">
              <p className="text-[9px] leading-relaxed text-warning">
                Acceptance and signature flows are tracked separately. Formal execution should follow local registration requirements.
              </p>
            </div>
          </div>
        ) : null}
      </Drawer>

      <Modal
        open={createOpen}
        onClose={closeCreate}
        title="Create rental agreement"
        description="Select a property and tenant, set the terms, then send it for tenant review."
        size="lg"
      >
        <form onSubmit={handleSubmit(submitAgreement)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Property" required error={errors.propertyId?.message} placeholder="Select a property" {...register('propertyId')}>
              {properties.map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}
            </Select>
            <Select label="Tenant" required error={errors.tenantId?.message} placeholder="Select a tenant" {...register('tenantId')}>
              {tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}
            </Select>
          </div>
          <Select
            label="Agreement type"
            required
            error={errors.agreementType?.message}
            options={[
              'Residential Rental Agreement',
              'Commercial Rental Agreement',
              'PG / Hostel Agreement',
              'Industrial Property Agreement',
              'Parking Rental Agreement',
              'Other Rental Arrangement',
            ]}
            {...register('agreementType')}
          />
          {!tenants.length ? <p className="rounded-lg bg-warning-soft p-2.5 text-[10px] text-warning">No tenant accounts are currently linked. Use an enquiry to establish a tenant relationship first.</p> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Start date" type="date" required error={errors.startDate?.message} {...register('startDate')} />
            <Input label="End date" type="date" required error={errors.endDate?.message} {...register('endDate')} />
            <Input label="Monthly rent (₹)" type="number" required error={errors.monthlyRent?.message} {...register('monthlyRent')} />
            <Input label="Security deposit (₹)" type="number" required error={errors.securityDeposit?.message} {...register('securityDeposit')} />
            <Input label="Rent due day" type="number" min={1} max={28} required error={errors.rentDueDay?.message} {...register('rentDueDay')} />
            <Input label="Notice period (days)" type="number" required error={errors.noticePeriod?.message} {...register('noticePeriod')} />
            <Select label="Maintenance responsibility" options={['Tenant', 'Owner', 'Shared']} error={errors.maintenanceResponsibility?.message} {...register('maintenanceResponsibility')} />
          </div>
          <div>
            <p className="label">Agreement document</p>
            <DocumentUploader label="" value={uploaded} onChange={setUploaded} hint="Optional. Upload an existing PDF or leave empty to use a generated agreement draft." />
          </div>
          <Textarea label="Additional terms (optional)" rows={3} value={extraTerms} onChange={(event) => setExtraTerms(event.target.value)} placeholder="Add one term per line. The core rental terms are generated automatically." />
          <div className="rounded-lg bg-surface2 p-3">
            <p className="text-[9.5px] leading-relaxed text-muted">The agreement will be sent to the tenant for review before either party signs.</p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeCreate}>Cancel</Button>
            <Button type="submit" loading={saving}><Send className="h-4 w-4" /> Send to tenant</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={reviseOpen}
        onClose={() => setReviseOpen(false)}
        title="Revise agreement"
        description="Update the terms in response to the tenant’s requested changes."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviseOpen(false)}>Cancel</Button>
            <Button onClick={revise} loading={saving}><Send className="h-4 w-4" /> Send revised agreement</Button>
          </>
        }
      >
        <Textarea label="Terms (one per line)" rows={8} value={revisedTerms} onChange={(event) => setRevisedTerms(event.target.value)} />
        <p className="mt-2 text-[10px] text-muted">Resending resets acceptance and both signature records. The tenant must review again.</p>
      </Modal>

      <Modal
        open={saleOpen}
        onClose={() => setSaleOpen(false)}
        title="Create sale agreement"
        description="Enter the agreed sale terms. Missing property or party information must not be invented."
        size="lg"
      >
        <form onSubmit={submitSaleAgreement} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Sale property" required value={saleDraft.propertyId} onChange={(event) => setSaleDraft((current) => ({ ...current, propertyId: event.target.value }))} placeholder="Select property">
              {properties.filter((property) => property.purpose === 'Sale').map((property) => <option key={property.id} value={property.id}>{property.title}</option>)}
            </Select>
            <Select label="Buyer" required value={saleDraft.buyerId} onChange={(event) => setSaleDraft((current) => ({ ...current, buyerId: event.target.value }))} placeholder="Select buyer">
              {buyers.map((buyer) => <option key={buyer.id} value={buyer.id}>{buyer.name}</option>)}
            </Select>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Sale price (₹)" type="number" required value={saleDraft.salePrice} onChange={(event) => setSaleDraft((current) => ({ ...current, salePrice: event.target.value }))} />
            <Input label="Booking/advance (₹)" type="number" value={saleDraft.advanceAmount} onChange={(event) => setSaleDraft((current) => ({ ...current, advanceAmount: event.target.value }))} />
            <Input label="Remaining balance (₹)" type="number" value={saleDraft.remainingBalance} onChange={(event) => setSaleDraft((current) => ({ ...current, remainingBalance: event.target.value }))} />
          </div>
          <Textarea label="Payment schedule and due dates" required rows={3} value={saleDraft.paymentSchedule} onChange={(event) => setSaleDraft((current) => ({ ...current, paymentSchedule: event.target.value }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Expected completion date" type="date" required value={saleDraft.expectedCompletionDate} onChange={(event) => setSaleDraft((current) => ({ ...current, expectedCompletionDate: event.target.value }))} />
            <Textarea label="Possession/handover terms" required rows={3} value={saleDraft.possessionTerms} onChange={(event) => setSaleDraft((current) => ({ ...current, possessionTerms: event.target.value }))} />
          </div>
          <Textarea label="Cancellation and refund conditions" required rows={3} value={saleDraft.cancellationRefund} onChange={(event) => setSaleDraft((current) => ({ ...current, cancellationRefund: event.target.value }))} />
          <Textarea label="Dispute resolution" required rows={3} value={saleDraft.disputeResolution} onChange={(event) => setSaleDraft((current) => ({ ...current, disputeResolution: event.target.value }))} />
          <Textarea label="Additional agreed terms" rows={3} value={saleDraft.additionalTerms} onChange={(event) => setSaleDraft((current) => ({ ...current, additionalTerms: event.target.value }))} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSaleOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}><Send className="h-4 w-4" /> Create sale agreement</Button>
          </div>
        </form>
      </Modal>

      <SignaturePad
        open={Boolean(saleSigningId)}
        onClose={() => setSaleSigningId(null)}
        onSave={signSale}
        title="Seller signature"
        partyName={user.name}
      />

      <SignaturePad
        open={signOpen}
        onClose={() => setSignOpen(false)}
        onSave={signAsOwner}
        title="Owner signature"
        partyName={selected?.owner?.name || user.name}
      />
    </div>
  )
}
