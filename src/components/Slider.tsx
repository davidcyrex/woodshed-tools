import { useRef } from 'react'
import { mono } from './styles'

export interface Landmark {
  value: number
  label: string
  /** Print the number under the tick. Off for minor ticks between them. */
  numbered?: boolean
}

/**
 * Touch slider drawn by hand, so the track, thumb and landmark ticks line up
 * exactly (a native range input puts its thumb wherever the browser likes).
 *
 * While dragging, the value sticks to a landmark once the finger is within
 * `snapPx` pixels of it. The zone shrinks where landmarks crowd together, so
 * values between two close ticks stay reachable. Tapping a number jumps
 * straight to it. Arrow keys still step by 1.
 *
 * `scale` maps a value to 0..1 along the track; it must be increasing.
 * Linear when left out.
 */
export function Slider({
  value,
  min,
  max,
  onChange,
  label,
  landmarks = [],
  snapPx = 0,
  scale,
}: {
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  label: string
  landmarks?: Landmark[]
  snapPx?: number
  scale?: (v: number) => number
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const toRatio = (v: number) => {
    const c = Math.min(max, Math.max(min, v))
    return scale ? scale(c) : (c - min) / (max - min)
  }
  // Inverse of toRatio by bisection, so any increasing scale works.
  const fromRatio = (r: number) => {
    let lo = min
    let hi = max
    for (let i = 0; i < 30; i++) {
      const m = (lo + hi) / 2
      if (toRatio(m) < r) lo = m
      else hi = m
    }
    return (lo + hi) / 2
  }
  const pct = (v: number) => toRatio(v) * 100

  function valueAt(clientX: number): number {
    const rect = trackRef.current!.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    // The ends of a curved scale pack several values per pixel; a finger
    // near either end means the end itself.
    const EDGE_PX = 4
    if (ratio * rect.width <= EDGE_PX) return min
    if ((1 - ratio) * rect.width <= EDGE_PX) return max
    const raw = Math.round(fromRatio(ratio))
    const px = (v: number) => toRatio(v) * rect.width
    let best: number | null = null
    let bestDist = Infinity
    landmarks.forEach((l, i) => {
      const gaps = [landmarks[i - 1], landmarks[i + 1]]
        .filter((n): n is Landmark => !!n)
        .map((n) => Math.abs(px(n.value) - px(l.value)))
      const zone = Math.min(snapPx, 0.4 * Math.min(...gaps, Infinity))
      const dist = Math.abs(px(l.value) - ratio * rect.width)
      if (dist <= zone && dist < bestDist) {
        best = l.value
        bestDist = dist
      }
    })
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
          {landmarks
            .filter((l) => l.numbered !== false)
            .map((l) => (
              <button
                key={l.value}
                type="button"
                onClick={() => onChange(l.value)}
                aria-label={l.label}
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
