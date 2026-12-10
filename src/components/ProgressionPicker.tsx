import { useEffect, useRef } from 'react'
import {
  PROGRESSION_GROUPS,
  PROGRESSIONS,
  chordSymbol,
  keyNames,
  type Mode,
  type Progression,
} from '../lib/progressions'
import { display, mono } from './styles'

/**
 * Full-screen sheet for picking a progression and its key. Every row
 * previews its chords in the chosen key, so the player sees what they are
 * picking. Choosing a row closes the sheet; changing the key does not.
 */
export function ProgressionPicker({
  progId,
  keyPc,
  onPick,
  onKey,
  onClose,
}: {
  progId: string | null
  keyPc: number
  onPick: (id: string | null) => void
  onKey: (pc: number) => void
  onClose: () => void
}) {
  const current = PROGRESSIONS.find((p) => p.id === progId) ?? null
  const mode: Mode = current?.mode ?? 'major'

  const listRef = useRef<HTMLDivElement | null>(null)
  // Open on the current choice, not at the top of the list.
  useEffect(() => {
    const sel = listRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    sel?.scrollIntoView({ block: 'center' })
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose a progression"
      className="bg-bg/70 fixed inset-0 z-50 flex flex-col justify-end backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sheet-up border-border bg-surface mx-auto flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-3xl border border-b-0 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <span className="text-text-muted text-[11px] tracking-[0.3em]" style={mono}>
            PROGRESSION
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-accent rounded-lg px-2 py-1 text-[12px] tracking-[0.2em]"
            style={mono}
          >
            DONE
          </button>
        </div>

        {/* Key */}
        <div className="px-5 pb-4">
          <span className="text-text-muted mb-2 block text-[10px] tracking-[0.3em]" style={mono}>
            KEY
          </span>
          <div className="grid grid-cols-6 gap-1.5">
            {keyNames(mode).map((n, pc) => (
              <button
                key={pc}
                type="button"
                onClick={() => onKey(pc)}
                aria-pressed={pc === keyPc}
                className={`rounded-lg border py-2 text-[15px] transition-colors ${
                  pc === keyPc
                    ? 'bg-accent border-accent text-black'
                    : 'border-border text-text active:border-accent'
                }`}
                style={{ ...display, fontVariationSettings: '"opsz" 48, "wght" 500' }}
              >
                {n}
                {mode === 'minor' ? 'm' : ''}
              </button>
            ))}
          </div>
        </div>

        <div
          ref={listRef}
          className="border-border min-h-0 flex-1 overflow-y-auto overscroll-contain border-t px-3 pt-2 pb-4"
        >
          <Row
            selected={progId === null}
            title="Click only"
            subtitle="No chords"
            onClick={() => onPick(null)}
          />
          {PROGRESSION_GROUPS.map((g) => (
            <div key={g}>
              <div
                className="text-text-muted px-2 pt-4 pb-1.5 text-[10px] tracking-[0.3em]"
                style={mono}
              >
                {g.toUpperCase()}
              </div>
              {PROGRESSIONS.filter((p) => p.group === g).map((p) => (
                <Row
                  key={p.id}
                  selected={p.id === progId}
                  title={p.name}
                  subtitle={preview(p, keyPc)}
                  meta={`${p.chords.reduce((n, c) => n + c.bars, 0)} BARS`}
                  onClick={() => onPick(p.id)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function preview(p: Progression, keyPc: number): string {
  const symbols = p.chords.map((c) => chordSymbol(c, keyPc, p.mode))
  // Collapse repeats (I7 for four bars) so long forms still read at a glance.
  return symbols.filter((s, i) => s !== symbols[i - 1]).join('\u2003')
}

function Row({
  selected,
  title,
  subtitle,
  meta,
  onClick,
}: {
  selected: boolean
  title: string
  subtitle: string
  meta?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
        selected ? 'bg-accent/15 border-accent' : 'active:bg-bg/60 border-transparent'
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px] text-white">{title}</span>
        <span
          className="text-text-muted truncate text-[13px] whitespace-pre"
          style={{ ...display, fontVariationSettings: '"opsz" 24, "wght" 400' }}
        >
          {subtitle}
        </span>
      </span>
      {meta && (
        <span className="text-text-muted/70 shrink-0 text-[10px] tracking-[0.2em]" style={mono}>
          {meta}
        </span>
      )}
    </button>
  )
}
