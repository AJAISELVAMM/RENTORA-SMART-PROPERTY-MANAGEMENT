import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eraser, PenLine, RotateCcw } from 'lucide-react'
import Button from '../common/Button'

export default function SignaturePad({ open, onClose, onSave, title = 'Sign agreement', partyName }) {
  const canvasRef = useRef(null)
  const drawingRef = useRef(false)
  const strokesRef = useRef([])
  const [hasInk, setHasInk] = useState(false)

  const setupCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const ratio = Math.max(1, window.devicePixelRatio || 1)
    canvas.width = Math.round(rect.width * ratio)
    canvas.height = Math.round(rect.height * ratio)
    const context = canvas.getContext('2d')
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    context.lineWidth = 2.2
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = '#0f172a'
  }

  useEffect(() => {
    if (open) {
      strokesRef.current = []
      setHasInk(false)
      requestAnimationFrame(setupCanvas)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const redraw = () => setupCanvas()
    window.addEventListener('resize', redraw)
    return () => window.removeEventListener('resize', redraw)
  }, [open])

  const pointFor = (event) => {
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const source = event.touches?.[0] || event
    return { x: source.clientX - rect.left, y: source.clientY - rect.top }
  }

  const begin = (event) => {
    event.preventPrevent?.()
    event.preventDefault()
    drawingRef.current = true
    const context = canvasRef.current.getContext('2d')
    const point = pointFor(event)
    context.beginPath()
    context.moveTo(point.x, point.y)
    strokesRef.current.push([point])
  }

  const draw = (event) => {
    if (!drawingRef.current) return
    event.preventDefault()
    const point = pointFor(event)
    const context = canvasRef.current.getContext('2d')
    context.lineTo(point.x, point.y)
    context.stroke()
    strokesRef.current.at(-1)?.push(point)
    setHasInk(true)
  }

  const end = (event) => {
    if (!drawingRef.current) return
    event?.preventDefault()
    drawingRef.current = false
  }

  const clear = () => {
    strokesRef.current = []
    setHasInk(false)
    setupCanvas()
  }

  const undo = () => {
    strokesRef.current.pop()
    setupCanvas()
    const context = canvasRef.current.getContext('2d')
    strokesRef.current.forEach((stroke) => {
      if (!stroke.length) return
      context.beginPath()
      context.moveTo(stroke[0].x, stroke[0].y)
      stroke.slice(1).forEach((point) => context.lineTo(point.x, point.y))
      context.stroke()
    })
    setHasInk(strokesRef.current.length > 0)
  }

  const save = () => {
    if (!hasInk) return
    const canvas = canvasRef.current
    onSave?.({
      dataUrl: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    })
  }

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[1px]" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg rounded-2xl border border-line bg-surface p-4 shadow-2xl sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">Electronic signature image</p>
            <h2 className="mt-1 font-display text-base font-bold text-ink">{title}</h2>
            {partyName ? <p className="mt-0.5 text-[10.5px] text-muted">{partyName}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="btn-icon h-8 w-8" aria-label="Close signature pad">×</button>
        </div>
        <canvas
          ref={canvasRef}
          className="mt-4 h-48 w-full touch-none rounded-xl border border-line bg-white"
          onMouseDown={begin}
          onMouseMove={draw}
          onMouseUp={end}
          onMouseLeave={end}
          onTouchStart={begin}
          onTouchMove={draw}
          onTouchEnd={end}
          aria-label="Draw your signature"
        />
        <p className="mt-2 text-[9.5px] leading-relaxed text-muted">
          Draw with a mouse, stylus or finger. This saves a signature image, not a certified digital or Aadhaar e-signature.
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={undo} disabled={!strokesRef.current.length}><RotateCcw className="h-3.5 w-3.5" /> Undo</Button>
            <Button type="button" variant="secondary" size="sm" onClick={clear} disabled={!hasInk}><Eraser className="h-3.5 w-3.5" /> Clear</Button>
          </div>
          <Button type="button" size="sm" onClick={save} disabled={!hasInk}><PenLine className="h-3.5 w-3.5" /> Save signature</Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
