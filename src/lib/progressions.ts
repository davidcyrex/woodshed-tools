/**
 * Common chord progressions, written as scale degrees so they play in any key.
 *
 * Degrees are relative to the MAJOR scale of the tonic, also for minor
 * progressions: in C minor, iiø is degree 2 (D), the minor sixth is degree 6
 * flat (A♭). That way one spelling routine covers both modes.
 */

export type Quality = 'maj' | 'min' | 'maj7' | '6' | 'm7' | 'm6' | '7' | '7b9' | 'm7b5' | 'dim7'

/** Intervals above the root, in semitones. */
const QUALITY_INTERVALS: Record<Quality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  maj7: [0, 4, 7, 11],
  '6': [0, 4, 7, 9],
  m7: [0, 3, 7, 10],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  '7b9': [0, 4, 7, 10, 13],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
}

const QUALITY_SYMBOL: Record<Quality, string> = {
  maj: '',
  min: 'm',
  maj7: 'maj7',
  '6': '6',
  m7: 'm7',
  m6: 'm6',
  '7': '7',
  '7b9': '7♭9',
  m7b5: 'm7♭5',
  dim7: '°7',
}

export interface ProgChord {
  /** Scale degree 1-7 of the tonic's major scale. */
  deg: number
  /** -1 flat, 0 natural, +1 sharp, relative to that degree. */
  acc?: -1 | 0 | 1
  q: Quality
  /** Length in bars. Half bars (0.5) become 2 + 1 beats in 3/4. */
  bars: number
}

export type Mode = 'major' | 'minor'

export interface Progression {
  id: string
  name: string
  group: string
  mode: Mode
  chords: ProgChord[]
}

const c = (deg: number, q: Quality, bars = 1, acc: -1 | 0 | 1 = 0): ProgChord => ({
  deg,
  q,
  bars,
  acc,
})

/** All 12 roots by 4ths from the tonic: C F B♭ E♭ A♭ D♭ G♭ B E A D G in C. */
const CYCLE_OF_4THS: [number, -1 | 0 | 1][] = [
  [1, 0],
  [4, 0],
  [7, -1],
  [3, -1],
  [6, -1],
  [2, -1],
  [5, -1],
  [7, 0],
  [3, 0],
  [6, 0],
  [2, 0],
  [5, 0],
]

export const PROGRESSIONS: Progression[] = [
  // Jazz
  {
    id: 'ii-v-i',
    name: 'ii-V-I',
    group: 'Jazz',
    mode: 'major',
    chords: [c(2, 'm7'), c(5, '7'), c(1, 'maj7', 2)],
  },
  {
    id: 'minor-ii-v-i',
    name: 'Minor iiø-V-i',
    group: 'Jazz',
    mode: 'minor',
    chords: [c(2, 'm7b5'), c(5, '7b9'), c(1, 'm6', 2)],
  },
  {
    id: 'i-vi-ii-v',
    name: 'I-vi-ii-V',
    group: 'Jazz',
    mode: 'major',
    chords: [c(1, 'maj7'), c(6, 'm7'), c(2, 'm7'), c(5, '7')],
  },
  {
    id: 'i-VI7-ii-v',
    name: 'I-VI7-ii-V',
    group: 'Jazz',
    mode: 'major',
    chords: [c(1, 'maj7'), c(6, '7'), c(2, 'm7'), c(5, '7')],
  },
  {
    id: 'iii-vi-ii-v',
    name: 'iii-vi-ii-V-I',
    group: 'Jazz',
    mode: 'major',
    chords: [c(3, 'm7'), c(6, 'm7'), c(2, 'm7'), c(5, '7'), c(1, 'maj7', 2)],
  },
  {
    id: 'tritone',
    name: 'ii-♭II7-I (tritone sub)',
    group: 'Jazz',
    mode: 'major',
    chords: [c(2, 'm7'), c(2, '7', 1, -1), c(1, 'maj7', 2)],
  },
  {
    id: 'backdoor',
    name: 'iv-♭VII7-I (backdoor)',
    group: 'Jazz',
    mode: 'major',
    chords: [c(4, 'm7'), c(7, '7', 1, -1), c(1, 'maj7', 2)],
  },
  {
    id: 'diatonic-cycle',
    name: 'Diatonic cycle of 4ths',
    group: 'Jazz',
    mode: 'major',
    chords: [
      c(2, 'm7'),
      c(5, '7'),
      c(1, 'maj7'),
      c(4, 'maj7'),
      c(7, 'm7b5'),
      c(3, '7'),
      c(6, 'm7', 2),
    ],
  },
  {
    id: 'rhythm-a',
    name: 'Rhythm changes (A)',
    group: 'Jazz',
    mode: 'major',
    chords: [
      c(1, 'maj7', 0.5),
      c(6, '7', 0.5),
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
      c(1, 'maj7', 0.5),
      c(6, '7', 0.5),
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
      c(1, 'maj7', 0.5),
      c(1, '7', 0.5),
      c(4, 'maj7', 0.5),
      c(4, 'dim7', 0.5, 1),
      c(1, 'maj7', 0.5),
      c(6, '7', 0.5),
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
    ],
  },
  {
    id: 'coltrane',
    name: 'Coltrane changes',
    group: 'Jazz',
    mode: 'major',
    chords: [
      c(1, 'maj7', 0.5),
      c(3, '7', 0.5, -1),
      c(6, 'maj7', 0.5, -1),
      c(7, '7', 0.5),
      c(3, 'maj7', 0.5),
      c(5, '7', 0.5),
      c(1, 'maj7'),
    ],
  },
  {
    id: 'dorian-vamp',
    name: 'Dorian vamp (i-IV7)',
    group: 'Jazz',
    mode: 'minor',
    chords: [c(1, 'm7'), c(4, '7')],
  },

  // Blues
  {
    id: 'blues',
    name: '12-bar blues',
    group: 'Blues',
    mode: 'major',
    chords: [c(1, '7', 4), c(4, '7', 2), c(1, '7', 2), c(5, '7'), c(4, '7'), c(1, '7'), c(5, '7')],
  },
  {
    id: 'quick-change-blues',
    name: '12-bar blues (quick IV)',
    group: 'Blues',
    mode: 'major',
    chords: [
      c(1, '7'),
      c(4, '7'),
      c(1, '7', 2),
      c(4, '7', 2),
      c(1, '7', 2),
      c(5, '7'),
      c(4, '7'),
      c(1, '7'),
      c(5, '7'),
    ],
  },
  {
    id: 'jazz-blues',
    name: 'Jazz blues',
    group: 'Blues',
    mode: 'major',
    chords: [
      c(1, '7'),
      c(4, '7'),
      c(1, '7'),
      c(5, 'm7', 0.5),
      c(1, '7', 0.5),
      c(4, '7'),
      c(4, 'dim7', 1, 1),
      c(1, '7'),
      c(6, '7'),
      c(2, 'm7'),
      c(5, '7'),
      c(1, '7', 0.5),
      c(6, '7', 0.5),
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
    ],
  },
  {
    id: 'minor-blues',
    name: 'Minor blues',
    group: 'Blues',
    mode: 'minor',
    chords: [
      c(1, 'm7', 4),
      c(4, 'm7', 2),
      c(1, 'm7', 2),
      c(6, '7', 1, -1),
      c(5, '7b9'),
      c(1, 'm7'),
      c(5, '7b9'),
    ],
  },

  // Pop / rock
  {
    id: 'pop-axis',
    name: 'I-V-vi-IV',
    group: 'Pop / Rock',
    mode: 'major',
    chords: [c(1, 'maj'), c(5, 'maj'), c(6, 'min'), c(4, 'maj')],
  },
  {
    id: 'vi-iv-i-v',
    name: 'vi-IV-I-V',
    group: 'Pop / Rock',
    mode: 'major',
    chords: [c(6, 'min'), c(4, 'maj'), c(1, 'maj'), c(5, 'maj')],
  },
  {
    id: 'fifties',
    name: 'I-vi-IV-V (50s)',
    group: 'Pop / Rock',
    mode: 'major',
    chords: [c(1, 'maj'), c(6, 'min'), c(4, 'maj'), c(5, 'maj')],
  },
  {
    id: 'i-iv-v',
    name: 'I-IV-V-IV',
    group: 'Pop / Rock',
    mode: 'major',
    chords: [c(1, 'maj'), c(4, 'maj'), c(5, 'maj'), c(4, 'maj')],
  },
  {
    id: 'i-iv',
    name: 'I-IV',
    group: 'Pop / Rock',
    mode: 'major',
    chords: [c(1, 'maj'), c(4, 'maj')],
  },
  {
    id: 'andalusian',
    name: 'Andalusian (i-♭VII-♭VI-V)',
    group: 'Pop / Rock',
    mode: 'minor',
    chords: [c(1, 'min'), c(7, 'maj', 1, -1), c(6, 'maj', 1, -1), c(5, 'maj')],
  },
  {
    id: 'minor-i-vi-iii-vii',
    name: 'i-♭VI-♭III-♭VII',
    group: 'Pop / Rock',
    mode: 'minor',
    chords: [c(1, 'min'), c(6, 'maj', 1, -1), c(3, 'maj', 1, -1), c(7, 'maj', 1, -1)],
  },

  // Practice drills: not from songs, built to run a chord type or a cadence
  // through many keys in one pass.
  {
    id: 'diatonic-7ths',
    name: 'Diatonic 7ths up the scale',
    group: 'Practice',
    mode: 'major',
    chords: [
      c(1, 'maj7'),
      c(2, 'm7'),
      c(3, 'm7'),
      c(4, 'maj7'),
      c(5, '7'),
      c(6, 'm7'),
      c(7, 'm7b5'),
      c(1, 'maj7'),
    ],
  },
  {
    id: 'ii-v-whole-steps',
    name: 'ii-V chain down in whole steps',
    group: 'Practice',
    mode: 'major',
    // ii-V into C, B♭, A♭, G♭, E, D: half the keys; cycle the key by ½ for the rest.
    chords: [
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
      c(1, 'm7', 0.5),
      c(4, '7', 0.5),
      c(7, 'm7', 0.5, -1),
      c(3, '7', 0.5, -1),
      c(6, 'm7', 0.5, -1),
      c(2, '7', 0.5, -1),
      c(4, 'm7', 0.5, 1),
      c(7, '7', 0.5),
      c(3, 'm7', 0.5),
      c(6, '7', 0.5),
    ],
  },
  {
    id: 'ii-v-chromatic',
    name: 'ii-V chain down in half steps',
    group: 'Practice',
    mode: 'major',
    chords: [
      c(2, 'm7', 0.5),
      c(5, '7', 0.5),
      c(2, 'm7', 0.5, -1),
      c(5, '7', 0.5, -1),
      c(1, 'm7', 0.5),
      c(4, '7', 0.5),
      c(7, 'm7', 0.5),
      c(3, '7', 0.5),
    ],
  },
  {
    id: 'dom7-cycle',
    name: 'Dominant 7ths round the cycle',
    group: 'Practice',
    mode: 'major',
    chords: CYCLE_OF_4THS.map(([deg, acc]) => c(deg, '7', 1, acc)),
  },
  {
    id: 'maj7-cycle',
    name: 'Major 7ths round the cycle',
    group: 'Practice',
    mode: 'major',
    chords: CYCLE_OF_4THS.map(([deg, acc]) => c(deg, 'maj7', 1, acc)),
  },
  {
    id: 'major-minor',
    name: 'Major to minor (Imaj7, im7)',
    group: 'Practice',
    mode: 'major',
    chords: [c(1, 'maj7', 2), c(1, 'm7', 2)],
  },
]

export function findProgression(id: string | null): Progression | null {
  return PROGRESSIONS.find((p) => p.id === id) ?? null
}

export const PROGRESSION_GROUPS: string[] = [...new Set(PROGRESSIONS.map((p) => p.group))]

// ---------------------------------------------------------------------------
// Spelling

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11]
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11]

/** Tonic names offered per mode, indexed by pitch class. */
const MAJOR_KEY_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']
const MINOR_KEY_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B']
const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']

export function keyName(pc: number, mode: Mode): string {
  const names = mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES
  return names[mod12(pc)]!
}

export function keyNames(mode: Mode): string[] {
  return mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES
}

function mod12(n: number): number {
  return ((n % 12) + 12) % 12
}

function accidental(n: number): string {
  return n === 1 ? '♯' : n === -1 ? '♭' : ''
}

/** Pitch class of a chord's root in the given key. */
export function chordRootPc(chord: ProgChord, keyPc: number): number {
  return mod12(keyPc + MAJOR_STEPS[chord.deg - 1]! + (chord.acc ?? 0))
}

/**
 * Root name spelled by letter (degree 3 of E♭ is G, not F𝄪). Falls back to
 * the plain flat name when that would need a double accidental or an odd
 * spelling like C♭ or E♯, which are harder to read at a glance.
 */
function rootName(chord: ProgChord, keyPc: number, mode: Mode): string {
  const tonic = keyName(keyPc, mode)
  const tonicLetter = LETTERS.indexOf(tonic[0]!)
  const letterIdx = (tonicLetter + chord.deg - 1) % 7
  const pc = chordRootPc(chord, keyPc)
  let acc = pc - LETTER_PC[letterIdx]!
  if (acc > 6) acc -= 12
  if (acc < -6) acc += 12
  const name = LETTERS[letterIdx]! + accidental(acc)
  if (Math.abs(acc) > 1 || ['C♭', 'F♭', 'E♯', 'B♯'].includes(name)) return FLAT_NAMES[pc]!
  return name
}

export function chordSymbol(chord: ProgChord, keyPc: number, mode: Mode): string {
  return rootName(chord, keyPc, mode) + QUALITY_SYMBOL[chord.q]
}

/**
 * MIDI notes for a chord: the root in the bass, the other tones in a close
 * voicing around middle C. Seventh chords drop the root from the upper part,
 * and the 7♭9 also drops its fifth, so the voicing stays four notes or less.
 */
export function chordVoicing(chord: ProgChord, keyPc: number): number[] {
  const root = chordRootPc(chord, keyPc)
  let intervals = QUALITY_INTERVALS[chord.q]
  if (intervals.length >= 4) intervals = intervals.filter((i) => i !== 0)
  if (intervals.length >= 4) intervals = intervals.filter((i) => i !== 7)
  const bass = 38 + mod12(root - 2) // D2 .. C♯3
  const upper = intervals.map((i) => 54 + mod12(root + i - 54)) // F♯3 .. F4
  return [bass, ...upper.sort((a, b) => a - b)]
}

/**
 * Beat offsets of each chord within one pass of the progression. Bar lengths
 * are converted with rounding, so two half-bar chords in 3/4 get 2 + 1 beats
 * and the progression stays aligned to the bar.
 */
export function chordStarts(
  prog: Progression,
  beatsPerBar: number,
): { starts: number[]; total: number } {
  const starts: number[] = []
  let bars = 0
  for (const ch of prog.chords) {
    starts.push(Math.round(bars * beatsPerBar))
    bars += ch.bars
  }
  return { starts, total: Math.round(bars * beatsPerBar) }
}
