/**
 * Tempo slider scale shaped like a bell curve: the common tempos in the
 * middle get the most room, the very slow and very fast ends are squeezed.
 *
 * Each half is the normal CDF (centered on MID, spread SIGMA) rescaled to its
 * own half of the track, so MID always sits exactly in the middle even though
 * the range is lopsided (110 bpm below, 160 above).
 */
export const TEMPO_MIN = 10
export const TEMPO_MAX = 280
const MID = 120
const SIGMA = 80

// Abramowitz & Stegun 7.1.26, plenty precise for placing a thumb.
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x))
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x)
  return x >= 0 ? y : -y
}

const phi = (v: number) => 0.5 * (1 + erf((v - MID) / (SIGMA * Math.SQRT2)))

/** BPM to position on the track, 0..1. */
export function tempoToRatio(bpm: number): number {
  const v = Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, bpm))
  const [lo, hi, offset] = v <= MID ? [TEMPO_MIN, MID, 0] : [MID, TEMPO_MAX, 0.5]
  return offset + (0.5 * (phi(v) - phi(lo))) / (phi(hi) - phi(lo))
}
