import { useEffect, useRef, useState } from 'react'
import { Metronome } from '../audio/metronome'
import { ProgressionPlayer, type ChordPosition } from '../audio/progressionPlayer'
import { ensureAudioStarted } from '../audio/context'
import { getGlobalBpm, useGlobalTempo } from '../lib/globalTempo'
import {
  PROGRESSION_GROUPS,
  PROGRESSIONS,
  chordSymbol,
  findProgression,
  keyName,
  keyNames,
} from '../lib/progressions'
import { acquireWakeLock, releaseWakeLock } from '../lib/wakelock'
import { PlayIcon, StopIcon } from './icons'
import { display, mono } from './styles'

type Meter = 'binary' | 'ternary'

const METERS: { id: Meter; label: string; beats: number }[] = [
  { id: 'binary', label: '4/4', beats: 4 },
  { id: 'ternary', label: '3/4', beats: 3 },
]

// Accent patterns offered for each meter.
const ACCENTS: Record<Meter, { id: string; label: string; beats: number[] }[]> = {
  binary: [
    { id: '1', label: '1', beats: [1] },
    { id: '13', label: '1 & 3', beats: [1, 3] },
    { id: '24', label: '2 & 4', beats: [2, 4] },
  ],
  ternary: [
    { id: '1', label: '1', beats: [1] },
    { id: '23', label: '2 & 3', beats: [2, 3] },
  ],
}

// Tap tempo: taps further apart than this start a new count, and only the
// most recent taps are averaged so the tempo follows the player.
const TAP_RESET_MS = 2000
const TAP_WINDOW = 6

const ROTATIONS: { id: string; label: string; step: number }[] = [
  { id: 'off', label: 'OFF', step: 0 },
  { id: '4ths', label: '4THS', step: 5 },
  { id: '5ths', label: '5THS', step: 7 },
  { id: 'half', label: '½', step: 1 },
]

const TEMPO_STEPS: { id: string; label: string; step: number }[] = [
  { id: '0', label: 'OFF', step: 0 },
  { id: '2', label: '+2', step: 2 },
  { id: '5', label: '+5', step: 5 },
  { id: '10', label: '+10', step: 10 },
]

const MAX_BPM = 280

interface ProgressionSettings {
  progId: string | null
  keyPc: number
  rotation: string
  tempoStep: string
}

const PROG_STORAGE_KEY = 'woodshed_tools_progression_v1'
const PROG_DEFAULTS: ProgressionSettings = {
  progId: null,
  keyPc: 0,
  rotation: 'off',
  tempoStep: '0',
}

function readProgSettings(): ProgressionSettings {
  try {
    const raw = localStorage.getItem(PROG_STORAGE_KEY)
    if (!raw) return { ...PROG_DEFAULTS }
    const p = JSON.parse(raw) as Partial<ProgressionSettings>
    return {
      progId: findProgression(p.progId ?? null)?.id ?? null,
      keyPc: typeof p.keyPc === 'number' ? ((p.keyPc % 12) + 12) % 12 : 0,
      rotation: ROTATIONS.some((r) => r.id === p.rotation) ? p.rotation! : 'off',
      tempoStep: TEMPO_STEPS.some((t) => t.id === p.tempoStep) ? p.tempoStep! : '0',
    }
  } catch {
    return { ...PROG_DEFAULTS }
  }
}

function tempoLabel(bpm: number): string {
  if (bpm < 60) return 'Larghissimo'
  if (bpm < 76) return 'Largo'
  if (bpm < 100) return 'Adagio'
  if (bpm < 120) return 'Andante'
  if (bpm < 144) return 'Moderato'
  if (bpm < 180) return 'Allegro'
  if (bpm < 220) return 'Presto'
  return 'Prestissimo'
}

export function MetronomeView() {
  const { bpm, swing, setBpm, setSwing } = useGlobalTempo()
  const [clicking, setClicking] = useState(false)
  const [meter, setMeter] = useState<Meter>('binary')
  // Each meter remembers its own accent choice, so switching back and forth
  // restores what the player had picked.
  const [accentByMeter, setAccentByMeter] = useState<Record<Meter, string>>({
    binary: '24',
    ternary: '1',
  })
  const beatsPerBar = METERS.find((m) => m.id === meter)!.beats
  const accentOptions = ACCENTS[meter]
  const accent = accentOptions.find((a) => a.id === accentByMeter[meter])!
  const [currentBeat, setCurrentBeat] = useState(0)
  const [beatTick, setBeatTick] = useState(0)
  const metronomeRef = useRef<Metronome | null>(null)
  const playerRef = useRef<ProgressionPlayer | null>(null)
  const tapTimesRef = useRef<number[]>([])
  const tapResetRef = useRef<number | undefined>(undefined)
  const [tapCount, setTapCount] = useState(0)

  const [progSettings, setProgSettings] = useState<ProgressionSettings>(readProgSettings)
  const prog = findProgression(progSettings.progId)
  const rotationStep = ROTATIONS.find((r) => r.id === progSettings.rotation)!.step
  const tempoStep = TEMPO_STEPS.find((t) => t.id === progSettings.tempoStep)!.step
  const [chordPos, setChordPos] = useState<ChordPosition | null>(null)
  // Tempo at Start, restored on Stop when the tempo climbs each pass, so the
  // next run begins where the player set it.
  const startBpmRef = useRef<number | null>(null)
  const tempoStepRef = useRef(tempoStep)
  const chordStripRef = useRef<HTMLDivElement | null>(null)

  function updateProg(patch: Partial<ProgressionSettings>) {
    // A new progression or key restarts at the next downbeat; clear the
    // highlight until then.
    if ('progId' in patch || 'keyPc' in patch) setChordPos(null)
    setProgSettings((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(PROG_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore quota
      }
      return next
    })
  }

  // Metronome + chord player lifecycle. Disposing on unmount also stops the
  // click when the user switches to the tuner.
  useEffect(() => {
    const m = new Metronome({ bpm, swing })
    const p = new ProgressionPlayer()
    m.setBeatListener((beat) => {
      setCurrentBeat(beat)
      setBeatTick((n) => n + 1)
    })
    m.setBeatHook((abs, beat, time) => p.onBeat(abs, beat, time))
    p.setPositionListener(setChordPos)
    p.setLoopListener(() => {
      const step = tempoStepRef.current
      if (step > 0) setBpm(Math.min(MAX_BPM, getGlobalBpm() + step))
    })
    metronomeRef.current = m
    playerRef.current = p
    return () => {
      m.dispose()
      p.dispose()
      metronomeRef.current = null
      playerRef.current = null
      void releaseWakeLock()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    metronomeRef.current?.setBpm(bpm)
  }, [bpm])
  useEffect(() => {
    metronomeRef.current?.setSwing(swing)
  }, [swing])
  useEffect(() => {
    metronomeRef.current?.setBeatsPerBar(beatsPerBar)
    metronomeRef.current?.setAccentBeats(accent.beats)
  }, [beatsPerBar, accent])
  useEffect(() => {
    playerRef.current?.setBeatsPerBar(beatsPerBar)
  }, [beatsPerBar])
  useEffect(() => {
    playerRef.current?.setProgression(prog)
  }, [prog])
  useEffect(() => {
    playerRef.current?.setKey(progSettings.keyPc)
  }, [progSettings.keyPc])
  useEffect(() => {
    playerRef.current?.setRotation(rotationStep)
  }, [rotationStep])
  useEffect(() => {
    tempoStepRef.current = tempoStep
  }, [tempoStep])

  // Keep the sounding chord in view in the strip.
  useEffect(() => {
    const strip = chordStripRef.current
    if (!strip || !chordPos) return
    const chip = strip.children[chordPos.index] as HTMLElement | undefined
    if (!chip) return
    const left = chip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2
    strip.scrollTo({ left, behavior: 'smooth' })
  }, [chordPos])

  async function toggleClick() {
    const m = metronomeRef.current
    if (!m) return
    if (clicking) {
      m.stop()
      playerRef.current?.restart()
      setClicking(false)
      setCurrentBeat(0)
      setChordPos(null)
      if (startBpmRef.current !== null && tempoStep > 0) setBpm(startBpmRef.current)
      startBpmRef.current = null
      void releaseWakeLock()
    } else {
      await ensureAudioStarted()
      startBpmRef.current = bpm
      playerRef.current?.restart()
      m.start()
      setClicking(true)
      void acquireWakeLock()
    }
  }

  function tap() {
    const now = performance.now()
    const prev = tapTimesRef.current
    const times = prev.length && now - prev[prev.length - 1]! > TAP_RESET_MS ? [] : prev
    times.push(now)
    if (times.length > TAP_WINDOW) times.shift()
    tapTimesRef.current = times
    setTapCount(times.length)
    if (times.length >= 2) {
      const avgMs = (times[times.length - 1]! - times[0]!) / (times.length - 1)
      setBpm(Math.max(40, Math.min(MAX_BPM, 60000 / avgMs)))
    }
    window.clearTimeout(tapResetRef.current)
    tapResetRef.current = window.setTimeout(() => {
      tapTimesRef.current = []
      setTapCount(0)
    }, TAP_RESET_MS)
  }

  useEffect(() => () => window.clearTimeout(tapResetRef.current), [])

  const stepBtn =
    'border-border text-text-muted active:border-accent active:text-white inline-flex size-[clamp(2.25rem,6cqh,2.75rem)] shrink-0 items-center justify-center rounded-xl border text-lg transition-colors'
  const label = 'text-text-muted text-[11px] tracking-[0.3em]'
  const select =
    'border-border bg-surface/40 min-w-0 appearance-none rounded-lg border px-3 py-[clamp(0.375rem,1.2cqh,0.5rem)] text-[13px] text-white'

  const shownKey = chordPos?.keyPc ?? progSettings.keyPc

  return (
    <div className="flex flex-1 flex-col gap-[clamp(0.5rem,2cqh,1.25rem)]">
      {/* Tempo readout */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(0.125rem,0.8cqh,0.375rem)]">
        <span className={label} style={mono}>
          {tapCount === 1 ? 'KEEP TAPPING' : tempoLabel(bpm).toUpperCase()}
        </span>
        {/* Tap the number in time to set the tempo. pointerdown, not click,
            so the tap registers on touch, not on release. */}
        <button
          type="button"
          onPointerDown={tap}
          aria-label={`Tempo ${bpm} BPM. Tap repeatedly to set the tempo.`}
          className="touch-manipulation rounded-2xl px-4"
        >
          <span
            key={clicking ? beatTick : `tap-${tapCount}`}
            className={`block tabular-nums leading-none text-white ${
              clicking || tapCount > 0 ? 'beat-pop' : ''
            }`}
            style={{
              ...display,
              fontVariationSettings: '"opsz" 144, "wght" 600, "SOFT" 30',
              fontSize: 'clamp(2.75rem, 10cqh, 6rem)',
              letterSpacing: '-0.03em',
            }}
          >
            {bpm}
          </span>
        </button>
        {/* Beat dots */}
        <div className="mt-[clamp(0.25rem,1.2cqh,0.75rem)] flex justify-center gap-3">
          {Array.from({ length: beatsPerBar }, (_, i) => i + 1).map((b) => {
            const isCurrent = clicking && currentBeat === b
            const isAccent = accent.beats.includes(b)
            return (
              <div
                key={b}
                className={`size-3 rounded-full transition-colors ${
                  isCurrent
                    ? 'bg-accent'
                    : isAccent
                      ? 'border-accent bg-bg border'
                      : 'bg-bg border-border border'
                }`}
              />
            )
          })}
        </div>
      </div>

      {/* Tempo controls */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setBpm(bpm - 1)}
          aria-label="Decrease tempo by 1"
          className={stepBtn}
          style={mono}
        >
          −
        </button>
        <input
          type="range"
          min={40}
          max={MAX_BPM}
          value={bpm}
          onChange={(e) => setBpm(Number(e.target.value))}
          className="min-w-0 flex-1 accent-[var(--color-accent)]"
          aria-label="Tempo"
        />
        <button
          type="button"
          onClick={() => setBpm(bpm + 1)}
          aria-label="Increase tempo by 1"
          className={stepBtn}
          style={mono}
        >
          +
        </button>
      </div>

      {/* Swing, meter, accent */}
      <div className="flex flex-col gap-[clamp(0.5rem,1.6cqh,0.875rem)]">
        <div className="flex items-center gap-3">
          <span className={`${label} w-14 shrink-0`} style={mono}>
            SWING
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(swing * 100)}
            onChange={(e) => setSwing(Number(e.target.value) / 100)}
            className="min-w-0 flex-1 accent-[var(--color-accent)]"
            aria-label="Swing"
          />
          <span
            className="w-10 shrink-0 text-right text-[13px] tabular-nums text-white"
            style={mono}
          >
            {Math.round(swing * 100)}%
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <Segmented
            label="Meter"
            options={METERS}
            value={meter}
            onChange={(id) => {
              setMeter(id as Meter)
              setChordPos(null)
            }}
          />
          <div className="flex items-center gap-2">
            <span className={label} style={mono}>
              ACCENT
            </span>
            <Segmented
              label="Accented beats"
              options={accentOptions}
              value={accent.id}
              onChange={(id) => setAccentByMeter((prev) => ({ ...prev, [meter]: id }))}
            />
          </div>
        </div>
      </div>

      {/* Progression */}
      <div className="border-border flex flex-col gap-[clamp(0.5rem,1.6cqh,0.875rem)] border-t pt-[clamp(0.625rem,2cqh,1rem)]">
        <div className="flex items-center gap-2">
          <select
            value={progSettings.progId ?? ''}
            onChange={(e) => updateProg({ progId: e.target.value || null })}
            aria-label="Chord progression"
            className={`${select} flex-1`}
            style={mono}
          >
            <option value="">Click only, no chords</option>
            {PROGRESSION_GROUPS.map((g) => (
              <optgroup key={g} label={g}>
                {PROGRESSIONS.filter((p) => p.group === g).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {prog && (
            <select
              value={progSettings.keyPc}
              onChange={(e) => updateProg({ keyPc: Number(e.target.value) })}
              aria-label="Key"
              className={`${select} w-[5.5rem] shrink-0`}
              style={mono}
            >
              {keyNames(prog.mode).map((n, pc) => (
                <option key={pc} value={pc}>
                  {n}
                  {prog.mode === 'minor' ? 'm' : ''}
                </option>
              ))}
            </select>
          )}
        </div>

        {prog && (
          <>
            <div className="flex items-center gap-3">
              <span
                className="text-text-muted border-border min-w-9 shrink-0 border-r pr-3 text-[11px] tracking-[0.1em]"
                style={mono}
              >
                {keyName(shownKey, prog.mode)}
                {prog.mode === 'minor' ? 'm' : ''}
                {chordPos && chordPos.loop > 0 ? ` · ×${chordPos.loop + 1}` : ''}
              </span>
              <div
                ref={chordStripRef}
                className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]"
              >
                {prog.chords.map((ch, i) => {
                  const active = clicking && chordPos?.index === i
                  return (
                    <span
                      key={i}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[15px] whitespace-nowrap transition-colors ${
                        active ? 'bg-accent border-accent text-black' : 'border-border text-text'
                      }`}
                      style={{ ...display, fontVariationSettings: '"opsz" 48, "wght" 500' }}
                    >
                      {chordSymbol(ch, shownKey, prog.mode)}
                    </span>
                  )
                })}
              </div>
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <span className={label} style={mono}>
                  KEY CYCLE
                </span>
                <Segmented
                  label="Rotate key each pass"
                  options={ROTATIONS}
                  value={progSettings.rotation}
                  onChange={(id) => updateProg({ rotation: id })}
                />
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className={label} style={mono}>
                  BPM EACH PASS
                </span>
                <Segmented
                  label="Raise tempo each pass"
                  options={TEMPO_STEPS}
                  value={progSettings.tempoStep}
                  onChange={(id) => updateProg({ tempoStep: id })}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Start / stop */}
      <button
        type="button"
        onClick={() => void toggleClick()}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl py-[clamp(0.875rem,2.6cqh,1.25rem)] text-sm tracking-[0.3em] transition-colors ${
          clicking
            ? 'bg-red-500/80 text-white active:bg-red-500'
            : 'bg-accent active:bg-accent-hover text-black'
        }`}
        style={mono}
      >
        {clicking ? (
          <>
            <StopIcon className="size-4" /> STOP
          </>
        ) : (
          <>
            <PlayIcon className="size-4" /> START
          </>
        )}
      </button>
    </div>
  )
}

function Segmented({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { id: string; label: string }[]
  value: string
  onChange: (id: string) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="border-border flex rounded-lg border p-0.5 text-[11px] tracking-[0.1em]"
      style={mono}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`whitespace-nowrap rounded-md px-2 py-1.5 transition-colors ${
            value === o.id ? 'bg-accent/15 text-white' : 'text-text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
