import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import { Pencil } from 'lucide-react'

type DrawingCanvasProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  onChange: () => void
  empty: boolean
}

const INK = '#0f172a'
const BRUSH = 14

export function DrawingCanvas({ canvasRef, onChange, empty }: DrawingCanvasProps) {
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }, [canvasRef])

  const pointOf = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const prepare = (ctx: CanvasRenderingContext2D) => {
    ctx.lineWidth = BRUSH
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = INK
    ctx.fillStyle = INK
  }

  const start = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.preventDefault()
    const canvas = event.currentTarget
    canvas.setPointerCapture(event.pointerId)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const point = pointOf(event)
    drawing.current = true
    last.current = point
    prepare(ctx)
    ctx.beginPath()
    ctx.arc(point.x, point.y, BRUSH / 2, 0, Math.PI * 2)
    ctx.fill()
    onChange()
  }

  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const previous = last.current
    if (!previous) return
    const ctx = event.currentTarget.getContext('2d')
    if (!ctx) return
    const point = pointOf(event)
    prepare(ctx)
    ctx.beginPath()
    ctx.moveTo(previous.x, previous.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()
    last.current = point
    onChange()
  }

  const end = () => {
    drawing.current = false
    last.current = null
  }

  return (
    <div className="relative mx-auto w-full max-w-[300px]">
      <canvas
        ref={canvasRef}
        width={256}
        height={256}
        role="img"
        aria-label="Área de desenho 256 por 256. Desenhe um círculo, quadrado ou triângulo com o mouse ou o dedo."
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onPointerLeave={end}
        className="aspect-square w-full touch-none rounded-2xl border-2 border-dashed border-slate-300 bg-white shadow-inner"
      />
      {empty ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
          <div className="flex flex-col items-center gap-1 rounded-xl bg-white/80 px-4 py-3 text-center backdrop-blur-sm">
            <Pencil size={22} className="text-slate-400" />
            <p className="text-xs font-bold text-slate-500">Desenhe aqui</p>
            <p className="text-[10px] font-semibold text-slate-400">um círculo, um quadrado ou um triângulo</p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
