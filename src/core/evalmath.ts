/** Win chance (0-100) for the side the score belongs to. Same curve Lichess publishes. */
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp)))) - 1)

export const accuracyOf = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))

export type Verdict = 'book' | 'best' | 'great' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export function classify(loss: number, isBest: boolean): Verdict {
  if (isBest || loss < 0.5) return 'best'
  if (loss < 2) return 'great'
  if (loss < 6) return 'good'
  if (loss < 11) return 'inaccuracy'
  if (loss < 22) return 'mistake'
  return 'blunder'
}

export const isError = (v: Verdict) => v === 'inaccuracy' || v === 'mistake' || v === 'blunder'

export function fmtEval(cp: number) {
  if (Math.abs(cp) > 9000) return `${cp < 0 ? '-' : ''}M${10000 - Math.abs(cp)}`
  const p = cp / 100
  return (p > 0 ? '+' : '') + p.toFixed(1)
}
