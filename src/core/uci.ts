export interface Line { depth: number; cp: number; mate: number | null; pv: string[] }

export const MATE = 10000

/** Parses a UCI "info" line. Score is from the side to move; mates become +-(10000 - n). */
export function parseInfo(s: string): (Line & { multipv: number; bound: boolean }) | null {
  if (!s.startsWith('info ') || !s.includes(' pv ')) return null
  const t = s.split(' ')
  const at = (k: string) => { const i = t.indexOf(k); return i < 0 ? undefined : t[i + 1] }
  const i = t.indexOf('score')
  if (i < 0) return null
  const n = Number(t[i + 2])
  const mate = t[i + 1] === 'mate' ? n : null
  return {
    depth: Number(at('depth') ?? 0),
    multipv: Number(at('multipv') ?? 1),
    mate,
    cp: mate === null ? n : mate > 0 ? MATE - mate : -MATE - mate,
    pv: t.slice(t.indexOf('pv') + 1),
    bound: t.includes('lowerbound') || t.includes('upperbound'),
  }
}

export interface SearchOpts { depth?: number; movetime?: number; multipv?: number; elo?: number; searchmoves?: string[] }

/** Transport-agnostic UCI client. Searches are queued so callers never overlap. */
export class Uci {
  private lines: Line[] = []
  private done: ((l: Line[]) => void) | null = null
  private wait: { token: string; ok: () => void } | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private multipv = 1
  private elo = 0
  readonly ready: Promise<void>

  constructor(private send: (s: string) => void) {
    this.ready = this.expect('uciok', 'uci')
    this.chain = this.ready
  }

  private expect(token: string, cmd: string) {
    return new Promise<void>((ok) => { this.wait = { token, ok }; this.send(cmd) })
  }

  receive(s: string) {
    if (this.wait && s.startsWith(this.wait.token)) { const w = this.wait; this.wait = null; w.ok(); return }
    const info = parseInfo(s)
    if (info && !info.bound) { this.lines[info.multipv - 1] = info; return }
    if (s.startsWith('bestmove') && this.done) {
      const d = this.done; this.done = null
      const best = s.split(' ')[1]
      const out = this.lines.filter(Boolean)
      // With a strength limit the engine deliberately picks a move other than line one.
      if (this.elo && best && out[0]?.pv[0] !== best) out.unshift({ depth: 0, cp: out[0]?.cp ?? 0, mate: null, pv: [best] })
      d(out)
    }
  }

  search(fen: string, o: SearchOpts = {}, signal?: AbortSignal): Promise<Line[]> {
    const run = async () => {
      if (signal?.aborted) return []
      const mpv = o.multipv ?? 1
      if (mpv !== this.multipv) { this.multipv = mpv; this.send(`setoption name MultiPV value ${mpv}`) }
      if ((o.elo ?? 0) !== this.elo) {
        this.elo = o.elo ?? 0
        this.send(`setoption name UCI_LimitStrength value ${this.elo > 0}`)
        if (this.elo) this.send(`setoption name UCI_Elo value ${this.elo}`)
      }
      this.lines = []
      const p = new Promise<Line[]>((ok) => { this.done = ok })
      const stop = () => this.send('stop')
      signal?.addEventListener('abort', stop, { once: true })
      this.send(`position fen ${fen}`)
      this.send('go' + (o.depth ? ` depth ${o.depth}` : '') + (o.movetime ? ` movetime ${o.movetime}` : '') +
        (o.searchmoves ? ` searchmoves ${o.searchmoves.join(' ')}` : ''))
      const r = await p
      signal?.removeEventListener('abort', stop)
      return r
    }
    const r = this.chain.then(run, run)
    this.chain = r
    return r
  }

  newGame() { this.chain = this.chain.then(() => { this.send('ucinewgame'); return this.expect('readyok', 'isready') }) }
}
