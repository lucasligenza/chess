import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess } from 'chess.js'
import { Board } from '../board/Board'
import type { ArrowSpec } from '../board/scene'
import { expected } from '../core/bots'
import { judge } from '../core/coach'
import { describe, type Explanation } from '../core/explain'
import { fromUci, motifs, tryMove } from '../core/tactics'
import { KEY, loadPuzzles, nextPuzzle, themeOf, THEMES, type Puzzle } from '../core/puzzles'
import { dueCards, getState, log, srsNext, update, useStore, type Card } from '../core/store'
import { sfx } from '../core/sound'
import { Btn, Panel, Screen, Table, go } from './bits'
import { arrowOf } from './Play'

export function Puzzles({ sub }: { sub?: string }) {
  const s = useStore(), due = dueCards(s).length
  const [list, setList] = useState<Puzzle[] | null>(null), [fail, setFail] = useState(false)
  useEffect(() => { loadPuzzles().then(setList, () => setFail(true)) }, [])
  const theme = sub && THEMES.some((t) => t.id === sub) ? sub : null
  return <Screen title={sub === 'mine' ? 'Your own mistakes' : theme ? THEMES.find((t) => t.id === theme)!.label : 'Tactics'} sub={sub === 'mine' ? 'Positions from your games where a better move was there. Each comes back until it sticks.' : `Puzzle level ${s.puzzle}. It follows you up and down.`} wide>
    <div class="chips"><button aria-pressed={!sub} onClick={() => go('puzzles')}>Mixed</button><button aria-pressed={sub === 'mine'} onClick={() => go('puzzles/mine')}>My mistakes{due ? ` (${due})` : ''}</button>{THEMES.map((t) => <button key={t.id} aria-pressed={theme === t.id} onClick={() => go('puzzles/' + t.id)}>{t.label}</button>)}</div>
    {fail ? <p class="notice">The puzzles did not load. Check your connection and reload.</p> : sub === 'mine' ? <Mine key="mine" /> : list ? <Drill key={theme ?? 'mix'} list={list} theme={theme} /> : <p>Loading puzzles</p>}
  </Screen>
}

function Drill({ list, theme }: { list: Puzzle[]; theme: string | null }) {
  const [p, setP] = useState(() => nextPuzzle(list, getState(), theme))
  if (!p) return <p>No puzzles for this theme yet.</p>
  const done = (ok: boolean) => {
    const t = themeOf(p).id
    update((s) => {
      const e = expected(s.puzzle, p.rating), r = Math.max(100, Math.round(s.puzzle + 24 * ((ok ? 1 : 0) - e)))
      const h = s.themes[t] ?? { seen: 0, right: 0 }
      return { puzzle: r, themes: { ...s.themes, [t]: { seen: h.seen + 1, right: h.right + (ok ? 1 : 0) } }, seen: [KEY(p), ...s.seen].slice(0, 500), history: [...s.history, { at: Date.now(), r: s.rating, p: r }].slice(-300) }
    })
    log('tactics')
  }
  return <Solve key={p.fen} fen={p.fen} last={p.last} line={p.line} label={theme ? themeOf(p).label : 'Find the best move'} onDone={done} next={() => setP(nextPuzzle(list, getState(), theme))} />
}

function Mine() {
  const s = useStore()
  const [c, setC] = useState<Card | undefined>(() => dueCards(s)[0])
  if (!c) return <Panel><h2>{s.cards.length ? 'All caught up' : 'Nothing here yet'}</h2><p>{s.cards.length ? `${s.cards.length} saved ${s.cards.length === 1 ? 'position' : 'positions'}. The next one comes back ${new Date(Math.min(...s.cards.map((x) => x.due))).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}.` : 'Play a coached game. Whenever you miss something big, the position lands here.'}</p><Btn kind="primary" onClick={() => go('play')}>Play a game</Btn></Panel>
  const done = (ok: boolean) => { update((st) => ({ cards: st.cards.map((x) => (x.id === c.id ? { ...x, ...srsNext(x, ok) } : x)) })); log('review') }
  return <Solve key={c.id} fen={c.fen} line={[c.answer]} label={c.from} note={c.note} onDone={done} next={() => setC(dueCards(getState()).find((x) => x.id !== c.id) ?? undefined)}
    extra={<Btn onClick={() => { update((st) => ({ cards: st.cards.filter((x) => x.id !== c.id) })); setC(dueCards(getState())[0]) }}>Remove this one</Btn>} />
}

interface SolveProps { fen: string; last?: string; line: string[]; label: string; note?: string; onDone: (ok: boolean) => void; next: () => void; extra?: preact.ComponentChildren }
/** Plays through a forced line. The first wrong try counts, then you can keep looking. */
export function Solve({ fen, last, line, label, note, onDone, next, extra }: SolveProps) {
  const side = fen.split(' ')[1] as 'w' | 'b'
  const [at, setAt] = useState(0)
  const [wrong, setWrong] = useState<{ san: string; uci: string; ex?: Explanation } | null>(null)
  const [state, setState] = useState<'try' | 'solved' | 'shown'>('try')
  const [hint, setHint] = useState(0)
  const counted = useRef(false), alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const fens = useMemo(() => { const c = new Chess(fen), out = [fen]; for (const u of line) { c.move(fromUci(u)); out.push(c.fen()) } return out }, [fen])
  const count = (ok: boolean) => { if (!counted.current) { counted.current = true; onDone(ok) } }

  const wrongFen = wrong ? tryMove(fens[at], wrong.uci)!.after.fen() : null
  const move = (u: string) => {
    if (wrong) setWrong(null)
    const r = tryMove(fens[at], u)!
    if (u === line[at] || r.after.isCheckmate()) {
      sfx('good')
      if (u !== line[at] || at + 1 >= line.length) { count(hint < 2); setAt(line.length > at + 1 || u !== line[at] ? at + (u === line[at] ? 1 : 0) : at + 1); setState('solved'); return }
      setAt(at + 1); setHint(0)
      setTimeout(() => alive.current && setAt((n) => n + 1), 650)
      return
    }
    sfx('bad'); count(false); setWrong({ san: r.move.san, uci: u })
    judge(fens[at], u).then(({ ex }) => { if (alive.current) setWrong((w) => (w?.uci === u ? { ...w, ex } : w)) }).catch(() => {})
  }
  const show = () => {
    count(false); setWrong(null); setState('shown')
    const step = (i: number) => { if (!alive.current || i > line.length) return; setAt(i); setTimeout(() => step(i + 1), 850) }
    step(at + 1)
  }
  const idea = motifs(fen, line[0]).filter((m) => m.kind !== 'check' || line.length === 1).slice(0, 2).map((m) => describe(m))
  const first = tryMove(fen, line[0])!.move
  const lastU = wrong ? wrong.uci : at ? line[at - 1] : last
  const arrows: ArrowSpec[] = wrong?.ex?.punish?.pv[0] ? [{ ...arrowOf(wrong.ex.punish.pv[0]), tone: 'bad' }] : []
  const turn = at % 2 === 0
  return <Table board={<Board fen={wrongFen ?? fens[at]} side={side} last={lastU ? arrowOf(lastU) : null} mover={state === 'try' && turn && !wrong ? side : null} onMove={move}
    marks={hint > 0 && state === 'try' && turn && !wrong ? [{ square: line[at].slice(0, 2), tone: 'info' }] : []} arrows={hint > 1 && state === 'try' && turn && !wrong ? [{ ...arrowOf(line[at]), tone: 'good' }] : arrows} />}>
    {state === 'try' && !wrong && <Panel><h2>{side === 'w' ? 'White' : 'Black'} to move{at > 0 ? '. Keep going' : ''}</h2><p>{label}</p><div class="row"><Btn onClick={() => setHint(Math.min(2, hint + 1))}>{hint ? 'Show the move' : 'Hint'}</Btn><Btn onClick={show}>Solution</Btn></div></Panel>}
    {wrong && <Panel tone="warn"><h2>{wrong.san} is not it</h2>{wrong.ex ? <>{(wrong.ex.why.length ? wrong.ex.why : ['It misses something stronger.']).filter((w) => !w.startsWith('It keeps')).map((w) => <p key={w}>{w}</p>)}{wrong.ex.punish && <p>They would answer {wrong.ex.punish.san[0]}.</p>}{!wrong.ex.punish && <p>It is playable, but there is something much stronger.</p>}</> : <p>Checking why</p>}<Btn kind="primary" onClick={() => setWrong(null)}>Try again</Btn></Panel>}
    {state !== 'try' && <Panel tone={state === 'solved' ? 'good' : ''}><h2>{state === 'solved' ? 'Solved' : `The move was ${first.san}`}</h2>{note ? <p>{note}</p> : idea.map((i) => <p key={i}>{i}</p>)}<div class="row"><Btn kind="primary" onClick={next}>Next</Btn>{extra}</div></Panel>}
  </Table>
}
