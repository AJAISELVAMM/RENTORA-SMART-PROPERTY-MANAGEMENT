import { useState } from 'react'
import { ArrowRight, Camera, Info, Save } from 'lucide-react'
import ImageUploader from '../common/ImageUploader'
import Button from '../common/Button'
import Textarea from '../common/Textarea'
import { notify } from '../common/Toast'

export default function BeforeAfterComparison({ rooms = ['Living Room', 'Kitchen', 'Bedroom 1', 'Bathroom', 'Balcony'], onSave }) {
  const [room, setRoom] = useState(rooms[0])
  const [before, setBefore] = useState(null)
  const [after, setAfter] = useState(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const save = () => {
    if (!before || !after) {
      notify.error('Both photos are required', 'Add a move-in photo and a move-out photo before saving.')
      return
    }
    if (!notes.trim()) {
      notify.error('Add inspection notes', 'Describe any visible differences for the manual record.')
      return
    }
    setSaving(true)
    setTimeout(() => {
      onSave?.({ room, before, after, notes, savedAt: new Date().toISOString() })
      setSaving(false)
      notify.success('Inspection saved', 'Comparison photos and inspection notes were saved.')
    }, 350)
  }

  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <ImageUploader label="Move-in / before photo" value={before} onChange={setBefore} />
        <div className="hidden items-center justify-center pb-10 text-muted sm:flex">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface2">
            <ArrowRight className="h-4 w-4" />
          </span>
        </div>
        <ImageUploader label="Move-out / after photo" value={after} onChange={setAfter} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="inspection-room" className="label">Room</label>
          <select id="inspection-room" className="input" value={room} onChange={(event) => setRoom(event.target.value)}>
            {rooms.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>
        <div>
          <p className="label">Comparison status</p>
          <div className="flex h-[42px] items-center gap-2 rounded-xl border border-line bg-surface2 px-3 text-[11px] text-muted">
            <Info className="h-3.5 w-3.5" /> Manual review only — no automated analysis
          </div>
        </div>
      </div>
      <Textarea
        label="Inspection notes"
        className="mt-3"
        rows={3}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Note any visible damage, missing items, wear, or cleaning issues to discuss with the tenant."
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/15 bg-accent-soft/50 p-3">
        <p className="max-w-xl text-[10px] leading-relaxed text-muted">
          <span className="font-semibold text-ink">Not an AI result.</span> Photo comparison requires a future OpenCV or
          computer-vision service. This screen supports side-by-side manual review and saves your notes only.
        </p>
        <Button size="sm" onClick={save} loading={saving}><Save className="h-3.5 w-3.5" /> Save inspection</Button>
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted"><Camera className="h-3 w-3" /> Images are validated and compressed before upload.</p>
    </div>
  )
}
