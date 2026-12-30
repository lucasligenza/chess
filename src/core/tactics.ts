import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
export const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')
export const fromUci = (u: string) => ({ from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: u[4] })

export function tryMove(fen: string, uci: string): { move: Move; after: Chess } | null {
  try { const c = new Chess(fen); const move = c.move(fromUci(uci)); return { move, after: c } } catch { return null }
}

const captureValue = (m: Move) => (m.captured ? VAL[m.captured] : 0) + (m.promotion ? VAL[m.promotion] - 1 : 0)

/** Net material the mover wins by starting this capture, assuming both sides trade sensibly on that square. */
export function exchange(c: Chess, m: Move): number {
  const gain = captureValue(m)
  c.move(m)
  let reply = 0
  // Only the cheapest legal recapture matters, so look at attackers directly instead of generating every move.
  const by = c.attackers(m.to, c.turn()).sort((a, b) => VAL[c.get(a)!.type] - VAL[c.get(b)!.type])
  for (const from of by) {
    const re = c.moves({ square: from, verbose: true }).find((x) => x.to === m.to)
    if (re) { reply = Math.max(0, exchange(c, re)); break }
  }
  c.undo()
  return gain - reply
}

export type Outlook = 'safe' | 'risk' | 'win'
/** For each square a piece can go to: does it survive there, and does it win something? */
export function outlook(fen: string, from: string): Map<Square, Outlook> {
  const c = new Chess(fen), out = new Map<Square, Outlook>()
  for (const m of c.moves({ square: from as Square, verbose: true })) {
    if (m.promotion && m.promotion !== 'q') continue
    const net = exchange(c, m)
    out.set(m.to, m.san.endsWith('#') || net > 0 ? 'win' : net < 0 ? 'risk' : 'safe')
  }
  return out
}

/** The same position with the other side to move, or null when that would be illegal. */
export function flipTurn(fen: string): string | null {
  const c = new Chess(fen)
  if (c.inCheck()) return null
  const p = fen.split(' ')
  p[1] = p[1] === 'w' ? 'b' : 'w'
  p[3] = '-'
  const f = p.join(' ')
  // The side that just "passed" must not have been giving check.
  return new Chess(f).isGameOver() ? null : f
}

export interface Hang { square: Square; piece: PieceSymbol; gain: number; by: Square; free: boolean }

/** Pieces of `color` the opponent could win material from if it were the opponent's move. */
export function hanging(fen: string, color: Color): Hang[] {
  let f: string | null = fen
  if (new Chess(fen).turn() === color) f = flipTurn(fen)
  if (!f) return []
  const c = new Chess(f)
  const best = new Map<Square, Hang>()
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || m.isEnPassant()) continue
    const gain = exchange(c, m)
    if (gain <= 0) continue
    const old = best.get(m.to)
    if (!old || gain > old.gain || (gain === old.gain && VAL[m.piece] < VAL[c.get(old.by)!.type])) {
      best.set(m.to, { square: m.to, piece: m.captured, gain, by: m.from, free: c.attackers(m.to, color).length === 0 })
    }
  }
  return [...best.values()].sort((a, b) => b.gain - a.gain)
}

const DIRS: Record<'b' | 'r' | 'q', number[][]> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
}
const xy = (s: Square) => [s.charCodeAt(0) - 97, Number(s[1]) - 1]
const sq = (x: number, y: number) => (x < 0 || y < 0 || x > 7 || y > 7 ? null : (String.fromCharCode(97 + x) + (y + 1)) as Square)

/** First two pieces met along each line a slider looks down. */
function rays(c: Chess, from: Square) {
  const p = c.get(from)
  if (!p || !(p.type in DIRS)) return []
  const out: { a: Square; b?: Square }[] = []
  const [x0, y0] = xy(from)
  for (const [dx, dy] of DIRS[p.type as 'b' | 'r' | 'q']) {
    const hit: Square[] = []
    for (let x = x0 + dx, y = y0 + dy, s; (s = sq(x, y)) && hit.length < 2; x += dx, y += dy) if (c.get(s)) hit.push(s)
    if (hit[0]) out.push({ a: hit[0], b: hit[1] })
  }
  return out
}

export type Motif =
  | { kind: 'mate'; backRank: boolean }
  | { kind: 'fork'; piece: PieceSymbol; targets: { square: Square; piece: PieceSymbol }[] }
  | { kind: 'pin' | 'skewer'; piece: PieceSymbol; front: Square; frontPiece: PieceSymbol; back: Square; backPiece: PieceSymbol }
  | { kind: 'discovered'; slider: Square; sliderPiece: PieceSymbol; target: Square; targetPiece: PieceSymbol }
  | { kind: 'free'; piece: PieceSymbol; square: Square }
  | { kind: 'winning-capture'; piece: PieceSymbol; square: Square; gain: number }
  | { kind: 'trade'; piece: PieceSymbol; square: Square }
  | { kind: 'promotion' }
  | { kind: 'double-check' }
  | { kind: 'check' }
  | { kind: 'defends'; square: Square; piece: PieceSymbol }
  | { kind: 'escapes'; piece: PieceSymbol }
  | { kind: 'castle' }
  | { kind: 'develops'; piece: PieceSymbol }
  | { kind: 'center' }
  | { kind: 'open-file'; file: string }
  | { kind: 'passed-pawn' }
  | { kind: 'king-activity' }
  | { kind: 'luft' }

export const phaseOf = (fen: string): 'opening' | 'middlegame' | 'endgame' => {
  const [b, , , , , n] = fen.split(' ')
  const heavy = [...b].reduce((t, ch) => t + ('nbrq'.includes(ch.toLowerCase()) ? VAL[ch.toLowerCase() as PieceSymbol] : 0), 0)
  if (heavy <= 26) return 'endgame'
  return Number(n) <= 10 ? 'opening' : 'middlegame'
}

/** What a move does, strongest idea first. Purely geometric: whether it is GOOD is the engine's call. */
export function motifs(fen: string, uci: string): Motif[] {
  const r = tryMove(fen, uci)
  if (!r) return []
  const { move: m, after } = r
  const before = new Chess(fen)
  const me = m.color, them = other(me)
  const out: Motif[] = []
  const kingAt = after.findPiece({ type: 'k', color: them })[0]
  if (after.isCheckmate()) {
    const home = them === 'w' ? '1' : '8'
    out.push({ kind: 'mate', backRank: kingAt[1] === home && m.to[1] === home && 'rq'.includes(m.promotion ?? m.piece) })
    return out
  }
  if (m.promotion) out.push({ kind: 'promotion' })
  const moved = m.promotion ?? m.piece
  const lossHere = after.moves({ verbose: true }).filter((x) => x.to === m.to && x.captured).some((x) => exchange(after, x) > 0)

  if (m.captured) {
    const gain = exchange(before, m)
    const defended = before.attackers(m.to, them).length > 0
    if (gain > 0 && !defended && !m.isEnPassant()) out.push({ kind: 'free', piece: m.captured, square: m.to })
    else if (gain > 0) out.push({ kind: 'winning-capture', piece: m.captured, square: m.to, gain })
    else if (gain === 0) out.push({ kind: 'trade', piece: m.captured, square: m.to })
  }

  // Targets this piece now attacks that are worth attacking.
  const targets: { square: Square; piece: PieceSymbol }[] = []
  for (const row of after.board()) for (const p of row) {
    if (!p || p.color !== them) continue
    if (!after.attackers(p.square, me).includes(m.to)) continue
    const undefended = after.attackers(p.square, them).length === 0
    if (p.type === 'k' || VAL[p.type] > VAL[moved] || (undefended && p.type !== 'p')) targets.push({ square: p.square, piece: p.type })
  }
  if (targets.length >= 2 && !lossHere) {
    targets.sort((a, b) => VAL[b.piece] - VAL[a.piece])
    out.push({ kind: 'fork', piece: moved, targets })
  }

  if (!lossHere) for (const ray of rays(after, m.to)) {
    if (!ray.b) continue
    const a = after.get(ray.a)!, b = after.get(ray.b)!
    if (a.color !== them || b.color !== them) continue
    const info = { piece: moved, front: ray.a, frontPiece: a.type, back: ray.b, backPiece: b.type }
    if (a.type !== 'p' && VAL[b.type] > VAL[a.type] && VAL[b.type] > VAL[moved]) out.push({ kind: 'pin', ...info })
    else if (VAL[a.type] > VAL[b.type] && VAL[a.type] > VAL[moved] && b.type !== 'p') out.push({ kind: 'skewer', ...info })
  }

  // Lines opened by stepping away.
  for (const row of after.board()) for (const p of row) {
    if (!p || p.color !== me || p.square === m.to || !(p.type in DIRS)) continue
    for (const ray of rays(after, p.square)) {
      const t = after.get(ray.a)!
      if (t.color !== them || before.attackers(ray.a, me).includes(p.square)) continue
      const undefended = after.attackers(ray.a, them).length === 0
      if (t.type === 'k' || VAL[t.type] > VAL[p.type] || (undefended && t.type !== 'p'))
        out.push({ kind: 'discovered', slider: p.square, sliderPiece: p.type, target: ray.a, targetPiece: t.type })
    }
  }

  if (after.inCheck()) out.push(after.attackers(kingAt, me).length > 1 ? { kind: 'double-check' } : { kind: 'check' })

  const hungBefore = hanging(fen, me)
  const hungAfter = new Set(hanging(after.fen(), me).map((h) => h.square))
  for (const h of hungBefore) {
    if (h.square === m.from) { if (!out.some((o) => o.kind === 'free' || o.kind === 'winning-capture') && !hungAfter.has(m.to)) out.push({ kind: 'escapes', piece: h.piece }) }
    else if (!hungAfter.has(h.square) && after.get(h.square)?.color === me) out.push({ kind: 'defends', square: h.square, piece: h.piece })
  }

  const phase = phaseOf(fen)
  if (m.isKingsideCastle() || m.isQueensideCastle()) out.push({ kind: 'castle' })
  const home = me === 'w' ? '1' : '8'
  if ('nb'.includes(m.piece) && m.from[1] === home && phase !== 'endgame') out.push({ kind: 'develops', piece: m.piece })
  if (m.piece === 'p' && 'de'.includes(m.to[0]) && '45'.includes(m.to[1]) && phase === 'opening') out.push({ kind: 'center' })
  if (m.piece === 'p' && isPassed(after, m.to, me)) out.push({ kind: 'passed-pawn' })
  if (m.piece === 'r') {
    const pawns = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => { const p = after.get((m.to[0] + n) as Square); return p?.type === 'p' && p.color === me })
    if (!pawns.length && m.from[0] !== m.to[0]) out.push({ kind: 'open-file', file: m.to[0] })
  }
  if (m.piece === 'k' && phase === 'endgame') {
    const d = (s: Square) => { const [x, y] = xy(s); return Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5)) }
    if (d(m.to) < d(m.from)) out.push({ kind: 'king-activity' })
  }
  if (m.piece === 'p' && phase !== 'endgame') {
    const k = after.findPiece({ type: 'k', color: me })[0]
    if (k[1] === home && Math.abs(k.charCodeAt(0) - m.to.charCodeAt(0)) <= 1 && 'gh'.includes(m.to[0]) && 'gh'.includes(k[0])) out.push({ kind: 'luft' })
  }
  return out
}

export function isPassed(c: Chess, s: Square, color: Color) {
  const [x, y] = xy(s)
  const up = color === 'w' ? 1 : -1
  for (let yy = y + up; yy >= 0 && yy < 8; yy += up) for (const dx of [-1, 0, 1]) {
    const q = sq(x + dx, yy)
    const p = q && c.get(q)
    if (p && p.type === 'p' && p.color !== color) return false
  }
  return true
}

export function material(fen: string, color: Color) {
  let t = 0
  for (const ch of fen.split(' ')[0]) {
    const k = ch.toLowerCase() as PieceSymbol
    if (k in VAL && k !== 'k') t += (ch === k ? 'b' : 'w') === color ? VAL[k] : -VAL[k]
  }
  return t
}

export function lineToSan(fen: string, pv: string[], max = 6): string[] {
  const c = new Chess(fen)
  const out: string[] = []
  for (const u of pv.slice(0, max)) { try { out.push(c.move(fromUci(u)).san) } catch { break } }
  return out
}
