import { useEffect, useRef, useState } from 'react'
import { Metronome } from '../audio/metronome'
import { ProgressionPlayer, type ChordPosition } from '../audio/progressionPlayer'
import { ensureAudioStarted } from '../audio/context'
import { getGlobalBpm, useGlobalTempo } from '../lib/globalTempo'
import { chordSymbol, findProgression, keyName } from '../lib/progressions'
import { acquireWakeLock, releaseWakeLock } from '../lib/wakelock'
import { PlayIcon, StopIcon } from './icons'
import { ProgressionPicker } from './ProgressionPicker'
import { Slider, type Landmark } from './Slider'
import { display, mono } from './styles'

// The common tempos, marked on the slider. The thumb sticks to them when the
// finger comes within TEMPO_SNAP bpm.
const TEMPO_LANDMARKS: Landmark[] = [
  { value: 60, label: 'Largo' },
  { value: 76, label: 'Adagio' },
  { value: 100, label: 'Andante' },
  { value: 120, label: 'Moderato' },
  { value: 144, label: 'Allegro' },
  { value: 180, label: 'Presto' },
]
const TEMPO_SNAP = 6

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
  /** Last progression picked; kept while chords are off so On brings it back. */
  progId: string | null
  /** Chords on. Off is the plain click. */
  enabled: boolean
  keyPc: number
  rotation: string
  tempoStep: string
}

const PROG_STORAGE_KEY = 'woodshed_tools_progression_v1'
const PROG_DEFAULTS: ProgressionSettings = {
  progId: null,
  enabled: false,
  keyPc: 0,
  rotation: 'off',
  tempoStep: '0',
}

function readProgSettings(): ProgressionSettings {
  try {
    const raw = localStorage.getItem(PROG_STORAGE_KEY)
    if (!raw) return { ...PROG_DEFAULTS }
    const p = JSON.parse(raw) as Partial<ProgressionSettings>
    const progId = findProgression(p.progId ?? null)?.id ?? null
    return {
      progId,
      enabled: progId !== null && (typeof p.enabled === 'boolean' ? p.enabled : true),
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
  const picked = findProgression(progSettings.progId)
  const prog = progSettings.enabled ? picked : null
  const rotationStep = ROTATIONS.find((r) => r.id === progSettings.rotation)!.step
  const tempoStep = TEMPO_STEPS.find((t) => t.id === progSettings.tempoStep)!.step
  const [chordPos, setChordPos] = useState<ChordPosition | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  // Tempo at Start, restored on Stop when the tempo climbs each pass, so the
  // next run begins where the player set it.
  const startBpmRef = useRef<number | null>(null)
  const tempoStepRef = useRef(tempoStep)
  const chordStripRef = useRef<HTMLDivElement | null>(null)

  function updateProg(patch: Partial<ProgressionSettings>) {
    // A new progression or key restarts at the next downbeat; clear the
    // highlight until then.
    if ('progId' in patch || 'keyPc' in patch || 'enabled' in patch) setChordPos(null)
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
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => setBpm(bpm - 1)}
          aria-label="Decrease tempo by 1"
          className={stepBtn}
          style={mono}
        >
          −
        </button>
        <div className="flex min-w-0 flex-1 pt-1">
          <Slider
            label="Tempo"
            value={bpm}
            min={40}
            max={MAX_BPM}
            onChange={setBpm}
            landmarks={TEMPO_LANDMARKS}
            snap={TEMPO_SNAP}
            log
          />
        </div>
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
          <Slider
            label="Swing"
            value={Math.round(swing * 100)}
            min={0}
            max={100}
            onChange={(v) => setSwing(v / 100)}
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
        <div className="flex items-stretch gap-2">
          {/* Chords on / off. Off is the plain click; On brings back the last
              progression, or opens the picker if none was chosen yet. */}
          <button
            type="button"
            role="switch"
            aria-checked={progSettings.enabled}
            aria-label="Chords"
            onClick={() => {
              if (progSettings.enabled) updateProg({ enabled: false })
              else if (picked) updateProg({ enabled: true })
              else setPickerOpen(true)
            }}
            className={`flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border transition-colors ${
              progSettings.enabled ? 'bg-accent/15 border-accent' : 'border-border bg-surface/40'
            }`}
          >
            <span
              className={`relative h-5 w-9 rounded-full transition-colors ${
                progSettings.enabled ? 'bg-accent' : 'bg-border'
              }`}
            >
              <span
                className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${
                  progSettings.enabled ? 'left-[1.125rem]' : 'left-0.5'
                }`}
              />
            </span>
            <span
              className={`text-[10px] tracking-[0.2em] ${
                progSettings.enabled ? 'text-white' : 'text-text-muted'
              }`}
              style={mono}
            >
              {progSettings.enabled ? 'CHORDS' : 'CLICK'}
            </span>
          </button>

          {/* Only shown while chords are on. Hidden rather than removed, so
              the row keeps its height and the switch never moves. */}
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            aria-haspopup="dialog"
            aria-hidden={!prog}
            tabIndex={prog ? 0 : -1}
            className={`${prog ? '' : 'invisible'} border-border bg-surface/40 active:border-accent flex min-w-0 flex-1 items-center gap-3 rounded-xl border px-3.5 py-[clamp(0.5rem,1.4cqh,0.75rem)] text-left transition-colors`}
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-text-muted text-[10px] tracking-[0.3em]" style={mono}>
                PROGRESSION
              </span>
              <span className={`truncate text-[15px] ${prog ? 'text-white' : 'text-text-muted'}`}>
                {picked ? picked.name : 'Choose one'}
              </span>
            </span>
            {picked && (
              <span
                className={`shrink-0 rounded-lg px-2.5 py-1 text-[15px] ${
                  prog ? 'bg-accent/15 text-accent' : 'text-text-muted bg-border/40'
                }`}
                style={{ ...display, fontVariationSettings: '"opsz" 48, "wght" 500' }}
              >
                {keyName(progSettings.keyPc, picked.mode)}
                {picked.mode === 'minor' ? 'm' : ''}
              </span>
            )}
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="text-text-muted size-4 shrink-0"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        </div>

        {picked && (
          // Hidden, not removed, while chords are off, so the switch above
          // stays under the finger instead of jumping when the rows go.
          <div
            aria-hidden={!prog}
            className={`flex flex-col gap-[clamp(0.5rem,1.6cqh,0.875rem)] ${prog ? '' : 'invisible'}`}
          >
            <div className="flex items-center gap-3">
              <span
                className="text-text-muted border-border min-w-9 shrink-0 border-r pr-3 text-[11px] tracking-[0.1em]"
                style={mono}
              >
                {keyName(shownKey, picked.mode)}
                {picked.mode === 'minor' ? 'm' : ''}
                {chordPos && chordPos.loop > 0 ? ` · ×${chordPos.loop + 1}` : ''}
              </span>
              <div
                ref={chordStripRef}
                className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none]"
              >
                {picked.chords.map((ch, i) => {
                  const active = clicking && chordPos?.index === i
                  return (
                    <span
                      key={i}
                      className={`shrink-0 rounded-lg border px-2.5 py-1 text-[15px] whitespace-nowrap transition-colors ${
                        active ? 'bg-accent border-accent text-black' : 'border-border text-text'
                      }`}
                      style={{ ...display, fontVariationSettings: '"opsz" 48, "wght" 500' }}
                    >
                      {chordSymbol(ch, shownKey, picked.mode)}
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
          </div>
        )}
      </div>

      {pickerOpen && (
        <ProgressionPicker
          progId={progSettings.progId}
          keyPc={progSettings.keyPc}
          onPick={(id) => {
            updateProg({ progId: id, enabled: true })
            setPickerOpen(false)
          }}
          onKey={(pc) => updateProg({ keyPc: pc })}
          onClose={() => setPickerOpen(false)}
        />
      )}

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
