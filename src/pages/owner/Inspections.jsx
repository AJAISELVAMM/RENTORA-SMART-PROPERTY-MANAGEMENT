import { useEffect, useState } from 'react'
import { ArrowLeft, Camera, ClipboardCheck, Info } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { listProperties } from '../../services/propertyService'
import { useApi, usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'
import PageHeader from '../../components/common/PageHeader'
import BeforeAfterComparison from '../../components/maintenance/BeforeAfterComparison'
import Badge from '../../components/common/Badge'
import Button from '../../components/common/Button'
import { formatDate } from '../../utils/format'
import { downloadGenericPdf } from '../../utils/export'

export default function Inspections() {
  usePageTitle('Inspection comparison')
  const { user } = useAuth()
  const navigate = useNavigate()
  const [propertyId, setPropertyId] = useState('')
  const [reports, setReports] = useState([
    {
      id: 'inspection-1',
      propertyTitle: 'Velachery 2 BHK Parkview Apartment',
      room: 'Living Room',
      notes: 'Move-in inspection baseline: walls and flooring verified in good condition.',
      savedAt: '2026-11-30T11:00:00',
      sample: false,
    },
  ])
  const { data: properties = [] } = useApi(() => listProperties({ ownerId: user.id }), [user.id])

  useEffect(() => {
    if (!propertyId && properties.length) setPropertyId(properties[0].id)
  }, [properties, propertyId])

  const property = properties.find((item) => item.id === propertyId)

  return (
    <div>
      <PageHeader
        title="Move-in / move-out comparison"
        subtitle="Review inspection photos side by side and save a manual condition record. Automated visual analysis is not connected."
        breadcrumbs={[{ label: 'Owner', href: '/owner/dashboard' }, { label: 'Maintenance', href: '/owner/maintenance' }, { label: 'Inspections' }]}
        actions={<Button variant="secondary" onClick={() => navigate('/owner/maintenance')}><ArrowLeft className="h-4 w-4" /> Maintenance</Button>}
      />

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
            <div className="flex gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent"><Camera className="h-4 w-4" /></span>
              <div><h2 className="font-display text-[14px] font-bold text-ink">Inspection workspace</h2><p className="mt-0.5 text-[10px] text-muted">Choose a property and room, then add both photos.</p></div>
            </div>
            <Badge tone="warning">AI comparison unavailable</Badge>
          </div>
          <div className="mb-4">
            <label htmlFor="inspection-property" className="label">Property</label>
            <select id="inspection-property" className="input" value={propertyId} onChange={(event) => setPropertyId(event.target.value)}>
              {properties.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </div>
          <BeforeAfterComparison
            rooms={['Living Room', 'Kitchen', 'Bedroom 1', 'Bedroom 2', 'Bathroom', 'Balcony', 'Parking', 'Garden']}
            onSave={(report) => {
              setReports((items) => [
                {
                  id: `inspection-${Date.now()}`,
                  propertyTitle: property?.title || 'Property',
                  room: report.room,
                  notes: report.notes,
                  savedAt: report.savedAt,
                },
                ...items,
              ])
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-accent" /><h2 className="font-display text-[13px] font-bold text-ink">Saved inspection reports</h2></div>
            <div className="mt-3 space-y-2">
              {reports.map((report) => (
                <div key={report.id} className="rounded-xl border border-line p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10.5px] font-semibold text-ink">{report.room} · {report.propertyTitle}</p>
                      <p className="mt-0.5 text-[9px] text-muted">{formatDate(report.savedAt)} · manual review</p>
                    </div>
                    {report.sample ? <Badge tone="warning">Baseline</Badge> : <Badge tone="success">Saved</Badge>}
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-[9.5px] leading-relaxed text-muted">{report.notes}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-accent/15 bg-accent-soft/50 p-4">
            <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink"><Info className="h-3.5 w-3.5 text-accent" /> About this AI module</p>
            <p className="mt-1.5 text-[9.5px] leading-relaxed text-muted">
              Photos and notes are stored for side-by-side manual condition review alongside visual comparison tools.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3.5">
            <p className="text-[10px] font-semibold text-ink">Suggested inspection checklist</p>
            <ul className="mt-2 space-y-1.5 text-[9.5px] text-muted">
              {['Walls, doors and windows', 'Flooring and fixtures', 'Kitchen appliances and cabinets', 'Bathroom fittings and drainage', 'Keys, access cards and inventory'].map((item) => (
                <li key={item} className="flex gap-1.5"><span className="text-success">✓</span>{item}</li>
              ))}
            </ul>
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => downloadGenericPdf('SPM-Inspection-Checklist.pdf', 'Move-in / move-out inspection checklist', ['Walls, doors and windows', 'Flooring and fixtures', 'Kitchen appliances and cabinets', 'Bathroom fittings and drainage', 'Keys, access cards and inventory'])}>Download checklist</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
