import type { Move } from 'chess.js'
import { analyse } from './engine'
import { describeThreat, explainMove, type Explanation } from './explain'
import { flipTurn, tryMove } from './tactics'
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
export async function threat(fen: string) {
  const f = flipTurn(fen)
  return f ? describeThreat(fen, await analyse(f, { depth: 9 })) : null
}
export const accuracy = (losses: number[]) => losses.length ? Math.round(losses.reduce((t, l) => t + accuracyOf(l), 0) / losses.length) : 0
