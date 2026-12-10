import * as Tone from 'tone'
import { chordStarts, chordVoicing, type Progression } from '../lib/progressions'

export interface ChordPosition {
  /** Index of the sounding chord in the progression. */
  index: number
  /** Pass number, 0 for the first time through. */
  loop: number
  /** Tonic of the current pass, after key rotation. */
  keyPc: number
}

/**
 * Plays a chord progression on top of the metronome. It does not keep its own
 * clock: the Metronome calls `onBeat` from its Transport loop for every beat,
 * so chords stay locked to the click, swing and tempo changes included.
 *
 * A new progression, key or meter waits for the next downbeat before starting
 * from the top, so a change mid-bar never lands on a weak beat.
 */
export class ProgressionPlayer {
  private synth: Tone.PolySynth
  private prog: Progression | null = null
  private keyPc = 0
  private rotateStep = 0
  private beatsPerBar = 4
  private origin: number | null = null
  private lastLoop = -1
  private onPosition: ((pos: ChordPosition) => void) | null = null
  private onLoop: ((loop: number) => void) | null = null

  constructor() {
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.01, decay: 0.4, sustain: 0.35, release: 0.5 },
    }).toDestination()
    this.synth.volume.value = -14
  }

  setProgression(prog: Progression | null): void {
    this.prog = prog
    this.restart()
  }

  setKey(pc: number): void {
    this.keyPc = pc
    this.restart()
  }

  setBeatsPerBar(beats: number): void {
    this.beatsPerBar = beats
    this.restart()
  }

  /** Semitones to move the key up after each pass. 0 keeps the key. */
  setRotation(step: number): void {
    this.rotateStep = step
  }

  setPositionListener(fn: ((pos: ChordPosition) => void) | null): void {
    this.onPosition = fn
  }

  /** Fires (on the UI clock) on the first beat of every pass after the first. */
  setLoopListener(fn: ((loop: number) => void) | null): void {
    this.onLoop = fn
  }

  /** Start over from the top at the next downbeat. */
  restart(): void {
    this.origin = null
    this.lastLoop = -1
    this.synth.releaseAll()
  }

  onBeat(absBeat: number, beatNumber: number, time: number): void {
    const prog = this.prog
    if (!prog) return
    if (this.origin === null) {
      if (beatNumber !== 1) return
      this.origin = absBeat
    }
    const bpb = this.beatsPerBar
    const { starts, total } = chordStarts(prog, bpb)
    const rel = absBeat - this.origin
    const loop = Math.floor(rel / total)
    const pos = rel % total
    let index = starts.length - 1
    while (index > 0 && starts[index]! > pos) index--
    const start = starts[index]!
    const end = starts[index + 1] ?? total
    const keyPc = (((this.keyPc + loop * this.rotateStep) % 12) + 12) % 12

    // Strike on the chord change and again on each downbeat of a long chord,
    // so the harmony stays audible across a 4-bar I7.
    if (pos === start || pos % bpb === 0) {
      const beats = Math.min(end - pos, bpb)
      const dur = Tone.Time('4n').toSeconds() * beats * 0.92
      const notes = chordVoicing(prog.chords[index]!, keyPc).map((m) =>
        Tone.Frequency(m, 'midi').toFrequency(),
      )
      this.synth.triggerAttackRelease(notes, dur, time, 0.7)
    }

    const newLoop = loop !== this.lastLoop
    this.lastLoop = loop
    Tone.getDraw().schedule(() => {
      this.onPosition?.({ index, loop, keyPc })
      if (newLoop && loop > 0) this.onLoop?.(loop)
    }, time)
  }

  dispose(): void {
    this.synth.dispose()
  }
}
