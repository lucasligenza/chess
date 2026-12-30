import type { Move } from 'chess.js'
import { analyse } from './engine'
import { describeThreat, explainMove, type Explanation } from './explain'
import { flipTurn, tryMove } from './tactics'
import { humanMoves, humanReady } from './human'
import { accuracyOf } from './evalmath'
import { openingName } from './names'

export const before = (fen: string) => analyse(fen, { multipv: 3 })
/** Full verdict on one move. `cp` is the resulting score from White's side. */
export async function judge(fen: string, uci: string, history?: Move[]): Promise<{ ex: Explanation; cp: number }> {
  const r = tryMove(fen, uci)!
  const over = r.after.isGameOver()
  const [b, a] = await Promise.all([before(fen), over ? Promise.resolve([]) : analyse(r.after.fen())])
  const ex = explainMove({ fen, uci, before: b, after: a, book: !!openingName(r.after.fen()), history })
  const mine = r.after.isCheckmate() ? 10000 : over ? 0 : -(a[0]?.cp ?? 0)
  return { ex, cp: r.move.color === 'w' ? mine : -mine }
}
/** How people around this rating handle the same position. Null until the human model has loaded, so it never holds the coach up. */
export async function peers(fen: string, played: string, best: string | undefined, rating: number): Promise<string | null> {
  if (!humanReady()) return null
  try {
    const [now, up] = await Promise.all([humanMoves(fen, rating), humanMoves(fen, rating + 400)])
    const pct = (n = 0) => Math.round(100 * n), mine = pct(now.get(played)), found = best ? pct(now.get(best)) : 0, later = best ? pct(up.get(best)) : 0
    if (!best || best === played) return mine >= 3 && mine < 35 ? `Nice find: about ${mine}% of players at your level play this.` : null
    if (mine >= 25) return `A very human move: about ${mine}% of players at your level play it.${later >= found + 8 ? ` Players 400 points up find the better one ${later}% of the time, against ${found}% at your level.` : ''}`
    if (found >= 25) return `Worth learning now: about ${found}% of players at your level find the better move.`
    if (later >= found + 8) return `Finding the better move is a next-level skill: ${found}% at your level, ${later}% of players 400 points up.`
    return null
  } catch { return null }
}
export async function threat(fen: string) {
  const f = flipTurn(fen)
  return f ? describeThreat(fen, await analyse(f, { depth: 9 })) : null
}
export const accuracy = (losses: number[]) => losses.length ? Math.round(losses.reduce((t, l) => t + accuracyOf(l), 0) / losses.length) : 0
