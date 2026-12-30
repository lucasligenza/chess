import { Chess, type Color, type Square } from 'chess.js'
import type { Line } from './uci'
import { classify, isError, winPct, type Verdict } from './evalmath'
import { exchange, flipTurn, hanging, lineToSan, material, motifs, NAME, other, phaseOf, tryMove, VAL, type Motif } from './tactics'

/** Habits the trainer tracks. Each maps to a drill, see SKILL_INFO. */
export type Skill = 'hanging' | 'free' | 'forks' | 'pins' | 'mates' | 'opening' | 'endgame' | 'trades' | 'calculation'
export const SKILL_INFO: Record<Skill, { label: string; advice: string; route: string }> = {
  hanging: { label: 'Leaving pieces loose', advice: 'Before every move, ask what your opponent could capture afterwards.', route: 'vision' },
  free: { label: 'Missing free pieces', advice: 'Scan every enemy piece each turn and ask if anything defends it.', route: 'vision' },
  forks: { label: 'Forks and double attacks', advice: 'Look for one move that hits two things at once.', route: 'puzzles' },
  pins: { label: 'Pins, skewers and discoveries', advice: 'Trace every bishop, rook and queen line through the first piece to the second.', route: 'puzzles' },
  mates: { label: 'Checkmates', advice: 'Look at every check first. It might be mate.', route: 'puzzles' },
  opening: { label: 'Opening habits', advice: 'Develop, take the center, castle. One move per piece.', route: 'openings' },
  endgame: { label: 'Endgame technique', advice: 'Bring the king out and push passed pawns.', route: 'endgames' },
  trades: { label: 'Trades', advice: 'Count attackers and defenders before you start capturing.', route: 'middlegame' },
  calculation: { label: 'Looking one move further', advice: 'After choosing a move, picture the strongest reply before you play it.', route: 'puzzles' },
}

export interface Arrow { from: string; to: string; tone: 'good' | 'bad' | 'info' }
export interface Explanation {
  /** How players near your level handle this position. */
  peers?: string
  verdict: Verdict
  /** Win-chance points given away, 0 to 100. */
  loss: number
  headline: string
  why: string[]
  better?: { uci: string; san: string; why: string[]; line: string[]; pv: string[] }
  punish?: { san: string[]; pv: string[] }
  threat?: string
  skill?: Skill
  arrows: Arrow[]
}

const a = (s: string) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1))

/** One plain sentence per idea. `who` is "You"/"It" style subject handling: 'you' or 'they'. */
export function describe(m: Motif, who: 'you' | 'they' = 'you'): string {
  const your = who === 'you' ? 'your' : 'their', their = who === 'you' ? 'their' : 'your'
  switch (m.kind) {
    case 'mate': return m.backRank ? 'It is checkmate on the back rank: the king is walled in by its own pawns.' : 'It is checkmate. The king is attacked and has nowhere safe to go.'
    case 'fork': return `It forks ${list(m.targets.slice(0, 3).map((t) => `the ${NAME[t.piece]} on ${t.square}`))}. Only one can be saved.`
    case 'pin': return m.backPiece === 'k'
      ? `It pins the ${NAME[m.frontPiece]} on ${m.front} to the king, so that ${NAME[m.frontPiece]} is stuck.`
      : `It pins the ${NAME[m.frontPiece]} on ${m.front}: if it moves, the ${NAME[m.backPiece]} on ${m.back} falls.`
    case 'skewer': return `It skewers the ${NAME[m.frontPiece]} on ${m.front}. When it steps aside, the ${NAME[m.backPiece]} behind it on ${m.back} is exposed.`
    case 'discovered': return `Moving away opens a line for the ${NAME[m.sliderPiece]} on ${m.slider}, which now hits the ${NAME[m.targetPiece]} on ${m.target}.`
    case 'free': return `The ${NAME[m.piece]} on ${m.square} had no defender, so it is simply free.`
    case 'winning-capture': return `It wins material on ${m.square}: after all the captures there, ${who === 'you' ? 'you come' : 'they come'} out about ${m.gain} ${m.gain === 1 ? 'point' : 'points'} ahead.`
    case 'trade': return `It trades evenly for the ${NAME[m.piece]} on ${m.square}.`
    case 'promotion': return 'The pawn becomes a new piece, which usually decides the game.'
    case 'double-check': return 'It is double check: two pieces attack the king at once, so the king has to move.'
    case 'check': return 'It gives check, so the reply is forced.'
    case 'defends': return `It protects ${your} ${NAME[m.piece]} on ${m.square}, which was in danger.`
    case 'escapes': return `It moves ${your} ${NAME[m.piece]} out of danger.`
    case 'castle': return `It tucks ${your} king away and brings a rook toward the center.`
    case 'develops': return `It brings ${a(NAME[m.piece])} off the back rank and into the game.`
    case 'center': return 'It claims space in the center and opens lines for the bishops and queen.'
    case 'open-file': return `It puts the rook on the ${m.file}-file, where no pawn of ${your} own blocks it.`
    case 'passed-pawn': return `It pushes a passed pawn. No enemy pawn can stop it, so ${their} pieces have to.`
    case 'king-activity': return 'It walks the king toward the center. In endgames the king is a fighting piece.'
    case 'luft': return 'It gives the king an escape square, which prevents back-rank mates.'
  }
}

const skillOf = (ms: Motif[]): Skill | undefined => {
  for (const m of ms) {
    if (m.kind === 'mate') return 'mates'
    if (m.kind === 'free' || m.kind === 'winning-capture') return 'free'
    if (m.kind === 'fork') return 'forks'
    if (m.kind === 'pin' || m.kind === 'skewer' || m.kind === 'discovered') return 'pins'
  }
}

const meaningful = (ms: Motif[], n: number, who: 'you' | 'they' = 'you') => {
  const noCheck = ms.length > 1 ? ms.filter((m) => m.kind !== 'check') : ms
  return noCheck.slice(0, n).map((m) => describe(m, who))
}

/** Bad-habit checks for the first ten moves. */
export function openingHabits(history: { from: string; to: string; piece: string; color: Color; captured?: string; san: string }[], fen: string): string[] {
  const m = history.at(-1)
  if (!m || phaseOf(fen) !== 'opening' || m.captured || m.san.includes('+')) return []
  const mine = history.filter((x) => x.color === m.color)
  const out: string[] = []
  const c = new Chess(fen)
  const home = m.color === 'w' ? '1' : '8'
  const undeveloped = (['b', 'c', 'f', 'g'] as const).filter((f) => { const p = c.get((f + home) as Square); return p?.color === m.color && 'nb'.includes(p.type) }).length
  if (m.piece === 'q' && mine.length <= 6 && undeveloped >= 3) out.push('The queen is out early. Smaller pieces can chase it, and each chase gives them a free developing move.')
  if ('nb'.includes(m.piece) && mine.length > 1 && mine.slice(0, -1).some((x) => x.to === m.from) && undeveloped >= 2) out.push(`That ${NAME[m.piece as 'n']} has moved before while ${undeveloped} other minor pieces are still at home.`)
  if (m.piece === 'k' && !m.san.startsWith('O')) out.push('Moving the king by hand gives up castling, so it may be stuck in the middle.')
  if (m.piece === 'p' && 'ah'.includes(m.to[0]) && mine.length <= 5) out.push('Edge pawn moves rarely help this early. A central pawn or a new piece does more.')
  if (m.piece === 'p' && m.from[0] === 'f' && mine.length <= 5) out.push('Moving the f-pawn early loosens the diagonal to your own king.')
  return out
}

export interface ExplainInput {
  fen: string
  uci: string
  /** Engine lines for `fen`, best first, from the mover's side. */
  before: Line[]
  /** Engine lines after the move, from the opponent's side. Empty if the game ended. */
  after: Line[]
  book?: boolean
  history?: Parameters<typeof openingHabits>[0]
}

export function explainMove({ fen, uci, before, after, book, history }: ExplainInput): Explanation {
  const r = tryMove(fen, uci)
  if (!r || !before[0]) return { verdict: 'good', loss: 0, headline: '', why: [], arrows: [] }
  const { move, after: pos } = r
  const me = move.color
  const best = before[0]
  const isBest = best.pv[0] === uci
  const bestCp = best.cp
  const nowCp = pos.isCheckmate() ? 10000 : pos.isGameOver() ? 0 : after[0] ? -after[0].cp : bestCp
  const loss = isBest ? 0 : Math.max(0, winPct(bestCp) - winPct(nowCp))
  let verdict = classify(loss, isBest)
  // A mate thrown away for a merely winning position barely moves the curve, but is worth teaching.
  const missedMate = best.mate !== null && best.mate > 0 && best.mate <= 3 && !(nowCp > 9000)
  if (missedMate && (verdict === 'best' || verdict === 'great' || verdict === 'good')) verdict = 'inaccuracy'
  if (book && !isError(verdict)) verdict = 'book'

  const mine = motifs(fen, uci)
  const bestMotifs = isBest ? mine : motifs(fen, best.pv[0])
  const why: string[] = []
  const arrows: Arrow[] = [{ from: move.from, to: move.to, tone: isError(verdict) ? 'bad' : 'good' }]
  let headline = '', skill: Skill | undefined
  let punish: Explanation['punish']
  const phase = phaseOf(fen)
  const habits = history ? openingHabits(history, pos.fen()) : []

  if (!isError(verdict)) {
    headline = pos.isCheckmate() ? 'Checkmate!' : verdict === 'book' ? 'A known opening move' : verdict === 'best' ? 'The best move' : verdict === 'great' ? 'Excellent, almost the top choice' : 'A good, solid move'
    why.push(...meaningful(mine, 2))
    if (!why.length) why.push('It keeps everything protected and gives nothing away.')
    if (verdict === 'good') why.push(...habits.slice(0, 1))
  } else {
    const reply = after[0]?.pv[0]
    const replyMotifs = reply ? motifs(pos.fen(), reply) : []
    const theirMate = after[0]?.mate !== undefined && after[0]?.mate !== null && after[0].mate > 0
    const top = replyMotifs[0]
    const hungNow = hanging(pos.fen(), me)
    const replyMove = reply ? tryMove(pos.fen(), reply)?.move : undefined
    const hung = hungNow.find((h) => h.square === replyMove?.to)

    if (theirMate) {
      headline = after[0].mate === 1 ? 'This allows checkmate next move' : `This allows a forced mate in ${after[0].mate}`
      skill = 'mates'
    } else if (missedMate) {
      headline = best.mate === 1 ? 'You had checkmate on the board' : `You had a forced mate in ${best.mate}`
      why.push('Your move is still fine, but looking at every check first would have ended the game sooner.')
      skill = 'mates'
    } else if (hung) {
      const movedIt = hung.square === move.to
      headline = `This leaves your ${NAME[hung.piece]} on ${hung.square} hanging`
      why.push(hung.free
        ? `Nothing defends it, and their ${NAME[replyMove!.piece]} on ${hung.by} can take it for free.`
        : `It is defended, but the exchange still loses about ${hung.gain} ${hung.gain === 1 ? 'point' : 'points'} because the pieces attacking it are worth less.`)
      if (movedIt) why.push(`You moved it onto a square they control. Check who attacks a square before you land on it.`)
      else if (hanging(fen, me).some((h) => h.square === hung.square)) why.push('It was already in danger before this move, so it needed your attention first.')
      else why.push(`The piece you moved was guarding it, or was blocking the line to it.`)
      skill = 'hanging'
    } else if (top && ['fork', 'pin', 'skewer', 'discovered'].includes(top.kind)) {
      headline = top.kind === 'fork' ? 'This walks into a fork' : `This allows ${a(top.kind === 'discovered' ? 'discovered attack' : top.kind)}`
      why.push(`After ${replyMove!.san}: ${describe(top, 'they')}`)
      skill = skillOf([top])
    } else if (skillOf(bestMotifs) === 'free') {
      const f = bestMotifs.find((m) => m.kind === 'free' || m.kind === 'winning-capture') as Extract<Motif, { square: Square }> & { piece: 'n' }
      headline = `You missed a ${NAME[f.piece]} you could win on ${f.square}`
      skill = 'free'
    } else if (skillOf(bestMotifs)) {
      const k = bestMotifs.find((m) => skillOf([m]))!.kind
      headline = `You missed ${k === 'fork' ? 'a fork' : k === 'discovered' ? 'a discovered attack' : a(k)}`
      skill = skillOf(bestMotifs)
    } else if (move.captured && exchange(new Chess(fen), move) < 0) {
      headline = 'This capture costs more than it wins'
      why.push(`You take ${a(NAME[move.captured])}, but the ${NAME[move.piece]} that took it is worth more and gets captured back.`)
      skill = 'trades'
    } else if (habits.length) {
      headline = verdict === 'inaccuracy' ? 'A slow opening move' : 'This falls behind in the opening'
      skill = 'opening'
    } else if (phase === 'endgame') {
      headline = verdict === 'blunder' ? 'This lets the endgame slip' : 'There was a more active endgame move'
      skill = 'endgame'
    } else {
      headline = verdict === 'blunder' ? 'This changes the result of the game' : verdict === 'mistake' ? 'This gives away a chunk of your position' : 'Playable, but there was something better'
      skill = 'calculation'
    }
    why.push(...habits.slice(0, 1))
    if (after[0]) {
      punish = { san: lineToSan(pos.fen(), after[0].pv, 4), pv: after[0].pv.slice(0, 4) }
      const lost = netAfter(pos.fen(), after[0].pv, me) - material(fen, me)
      if (!hung && !theirMate && lost <= -1) why.push(`Play it out with ${punish.san.slice(0, 3).join(' ')} and you end up about ${-lost} ${lost === -1 ? 'point' : 'points'} of material down.`)
      if (!why.length && replyMove) why.push(`Their strongest reply is ${replyMove.san}. ${meaningful(replyMotifs, 1, 'they')[0] ?? 'It improves their position and leaves you reacting.'}`)
      if (replyMove) arrows.push({ from: replyMove.from, to: replyMove.to, tone: 'info' })
    }
  }

  let better: Explanation['better']
  if (!isBest && verdict !== 'book') {
    const b = tryMove(fen, best.pv[0])
    if (b) {
      const bw = meaningful(bestMotifs, 2)
      const hungBefore = hanging(fen, me)
      if (!bw.length && !hungBefore.length) bw.push(phase === 'endgame' ? 'It keeps your king and pawns working together.' : 'It improves a piece while keeping everything protected.')
      better = { uci: best.pv[0], san: b.move.san, why: bw, line: lineToSan(fen, best.pv, 5), pv: best.pv.slice(0, 5) }
      if (isError(verdict)) arrows.push({ from: b.move.from, to: b.move.to, tone: 'good' })
    }
  }
  return { verdict, loss, headline, why: [...new Set(why)], better, punish, skill: isError(verdict) ? skill : undefined, arrows }
}

/** Material balance after a line, stopping at a quiet point so half-finished trades are not counted. */
function netAfter(fen: string, pv: string[], color: Color) {
  const c = new Chess(fen)
  let bal = material(fen, color)
  for (const u of pv.slice(0, 7)) {
    const r = tryMove(c.fen(), u)
    if (!r) break
    c.load(r.after.fen())
    if (!hanging(c.fen(), other(c.turn())).length) bal = material(c.fen(), color)
  }
  return bal
}

/** What the opponent is up to: compares the position with a free move for them. */
export function describeThreat(fen: string, passLines: Line[]): { text: string; arrow?: Arrow } | null {
  const f = flipTurn(fen)
  const u = passLines[0]?.pv[0]
  if (!f || !u) return null
  const ms = motifs(f, u).filter((m) => ['mate', 'fork', 'pin', 'skewer', 'discovered', 'free', 'winning-capture', 'promotion'].includes(m.kind))
  const r = tryMove(f, u)
  if (!r || !ms.length) return null
  return { text: `They would like to play ${r.move.san}. ${describe(ms[0], 'they')}`, arrow: { from: r.move.from, to: r.move.to, tone: 'bad' } }
}

/** Explains the opponent's last move in the same plain words. */
export function explainReply(fen: string, uci: string): string[] {
  const out = meaningful(motifs(fen, uci), 2, 'they')
  return out.length ? out : ['A quiet move. Check whether anything of yours just lost a defender.']
}

/** Three hints, each giving away a little more. */
export function hints(fen: string, best: Line): string[] {
  const r = tryMove(fen, best.pv[0])
  if (!r) return []
  const ms = motifs(fen, best.pv[0])
  const danger = hanging(fen, r.move.color)
  const m = ms[0]
  const nudge =
    !m ? 'Nothing is on fire. Which of your pieces is doing the least?'
    : m.kind === 'mate' ? 'Look at every check you have. One of them ends the game.'
    : m.kind === 'fork' ? `One of your moves attacks two things at once.`
    : m.kind === 'free' || m.kind === 'winning-capture' ? 'Something of theirs is not protected well enough.'
    : m.kind === 'pin' || m.kind === 'skewer' ? 'Two of their pieces are lined up.'
    : m.kind === 'discovered' ? 'One of your pieces is standing in the way of another.'
    : m.kind === 'escapes' || m.kind === 'defends' ? `Your ${NAME[danger[0]?.piece ?? 'n']} on ${danger[0]?.square} needs attention.`
    : m.kind === 'castle' ? 'Is your king safe yet?'
    : m.kind === 'develops' ? 'A piece on the back rank wants to join in.'
    : m.kind === 'center' ? 'Think about the middle of the board.'
    : m.kind === 'trade' ? 'There is a sensible trade available.'
    : 'Look for a move that improves your worst piece.'
  return [nudge, `Move the ${NAME[r.move.piece]} on ${r.move.from}.`, `Play ${r.move.san}. ${meaningful(ms, 1)[0] ?? ''}`.trim()]
}

/** Would this move lose real material or allow mate? Used by the "are you sure" guard, no engine needed. */
export function guardWarning(fen: string, uci: string): string | null {
  const r = tryMove(fen, uci)
  if (!r) return null
  const mate = r.after.moves({ verbose: true }).find((m) => m.san.endsWith('#'))
  if (mate) return `That allows ${mate.san}, which is checkmate.`
  const gained = r.move.captured ? VAL[r.move.captured] : 0
  const was = new Set(hanging(fen, r.move.color).map((h) => h.square))
  const h = hanging(r.after.fen(), r.move.color).find((x) => x.gain - gained >= 2 && !was.has(x.square))
  return h ? `Your ${NAME[h.piece]} on ${h.square} could be taken after that.` : null
}
