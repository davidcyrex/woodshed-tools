import { useRef } from 'react'
import { mono } from './styles'

export interface Landmark {
  value: number
  label: string
}

/**
 * Touch slider drawn by hand, so the track, thumb and landmark ticks line up
 * exactly (a native range input puts its thumb wherever the browser likes).
 *
 * While dragging, the value sticks to a landmark once the finger is within
 * `snap` units of it. Tapping a landmark label jumps straight to it. Arrow
 * keys still step by 1, so every value stays reachable.
 */
export function Slider({
  value,
  min,
  max,
  onChange,
  label,
  landmarks = [],
  snap = 0,
  log = false,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  label: string
  landmarks?: Landmark[]
  snap?: number
  /** Log scale: gives the slow and middle tempos more room than the fast end. */
  log?: boolean
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const toRatio = (v: number) => {
    const c = Math.min(max, Math.max(min, v))
    return log ? Math.log(c / min) / Math.log(max / min) : (c - min) / (max - min)
  }
  const fromRatio = (r: number) => (log ? min * Math.pow(max / min, r) : min + r * (max - min))
  const pct = (v: number) => toRatio(v) * 100

  function valueAt(clientX: number): number {
    const rect = trackRef.current!.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    const raw = Math.round(fromRatio(ratio))
    let best: number | null = null
    for (const l of landmarks) {
      if (
        Math.abs(l.value - raw) <= snap &&
        (best === null || Math.abs(l.value - raw) < Math.abs(best - raw))
      ) {
        best = l.value
      }
    }
    return best ?? raw
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    onChange(valueAt(e.clientX))
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const v = valueAt(e.clientX)
    if (v !== value) onChange(v)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? -1
          : 0
    if (!step) return
    e.preventDefault()
    onChange(Math.min(max, Math.max(min, value + step)))
  }

  const onLandmark = landmarks.find((l) => l.value === value)

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onKeyDown={onKeyDown}
        className="relative flex h-8 touch-none items-center outline-none"
      >
        <div ref={trackRef} className="bg-border relative h-1.5 w-full rounded-full">
          <div
            className="bg-accent absolute inset-y-0 left-0 rounded-full"
            style={{ width: `${pct(value)}%` }}
          />
          {landmarks.map((l) => (
            <span
              key={l.value}
              className={`absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                l.value <= value ? 'bg-bg/60' : 'bg-text-muted/50'
              }`}
              style={{ left: `${pct(l.value)}%` }}
            />
          ))}
          <span
            className={`bg-text absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_1px_6px_rgba(0,0,0,0.5)] transition-[box-shadow] ${
              onLandmark ? 'ring-accent ring-4' : 'ring-accent/40 ring-2'
            }`}
            style={{ left: `${pct(value)}%` }}
          />
        </div>
      </div>
      {landmarks.length > 0 && (
        <div className="relative h-4" style={mono}>
          {landmarks.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => onChange(l.value)}
              aria-label={`${l.label}, ${l.value}`}
              className={`absolute top-0 -translate-x-1/2 px-1 text-[10px] tabular-nums transition-colors ${
                l.value === value ? 'text-accent' : 'text-text-muted/70'
              }`}
              style={{ left: `${pct(l.value)}%` }}
            >
              {l.value}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
