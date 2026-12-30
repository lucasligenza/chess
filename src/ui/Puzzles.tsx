import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess } from 'chess.js'
import { Board } from '../board/Board'
import type { ArrowSpec } from '../board/scene'
import { expected } from '../core/bots'
import { judge } from '../core/coach'
import { describe, type Explanation } from '../core/explain'
import { fromUci, motifs, tryMove } from '../core/tactics'
import { IDEA, KEY, loadPuzzles, nextPuzzle, swing, themeOf, THEMES, type Puzzle } from '../core/puzzles'
import { dueCards, getState, log, srsNext, update, useStore, type Card } from '../core/store'
import { ofSrs, ofTheme, when } from '../core/mastery'
import { sfx } from '../core/sound'
import type { Skill } from '../core/explain'
import { addCard, Btn, Gain, Panel, Pips, Screen, Table, go } from './bits'
import { arrowOf } from './Play'

export function Puzzles({ sub }: { sub?: string }) {
  const s = useStore(), due = dueCards(s).length
  const [list, setList] = useState<Puzzle[] | null>(null), [fail, setFail] = useState(false)
  useEffect(() => { loadPuzzles().then(setList, () => setFail(true)) }, [])
  const theme = sub && THEMES.some((t) => t.id === sub) ? sub : null
  return <Screen title={sub === 'mine' ? 'Your own mistakes' : theme ? THEMES.find((t) => t.id === theme)!.label : 'Tactics'} sub={sub === 'mine' ? 'Misses from your games and puzzles. Each one comes back just before you would forget it.' : `Puzzle level ${s.puzzle}. Picked so you should solve about ${{ [-1]: 'nine in ten', 0: 'four in five', 1: 'two in three' }[s.settings.stretch]}.`} wide>
    <div class="chips" ref={(el) => { el?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }}><button aria-pressed={!sub} onClick={() => go('puzzles')}>Mixed</button><button aria-pressed={sub === 'mine'} onClick={() => go('puzzles/mine')}>My mistakes{due ? ` (${due})` : ''}</button>{THEMES.map((t) => <button key={t.id} aria-pressed={theme === t.id} onClick={() => go('puzzles/' + t.id)}>{t.label} <Pips level={ofTheme(s.themes[t.id])} label={false} /></button>)}</div>
    {sub !== 'mine' && <Combo form={s.form} />}
    {fail ? <p class="notice">The puzzles did not load. Check your connection and reload.</p> : sub === 'mine' ? <Mine key="mine" /> : list ? <Drill key={theme ?? 'mix'} list={list} theme={theme} /> : <p>Loading puzzles</p>}
  </Screen>
}

const SKILL: Record<string, Skill> = { free: 'free', fork: 'forks', pin: 'pins', discovered: 'pins', trapped: 'calculation', mate: 'mates', promotion: 'endgame', defend: 'hanging' }
function Drill({ list, theme }: { list: Puzzle[]; theme: string | null }) {
  const [p, setP] = useState(() => nextPuzzle(list, getState(), theme))
  const s = useStore(), was = useRef(s.themes)
  if (!p) return <p>No puzzles for this theme yet.</p>
  const done = (ok: boolean) => {
    const t = themeOf(p).id
    update((s) => {
      const tries = Object.values(s.themes).reduce((n, x) => n + x.seen, 0)
      const e = expected(s.puzzle, p.rating), r = Math.max(100, Math.round(s.puzzle + swing(tries) * ((ok ? 1 : 0) - e)))
      const h = s.themes[t] ?? { seen: 0, right: 0 }
      return { puzzle: r, form: (s.form + (ok ? '1' : '0')).slice(-10), themes: { ...s.themes, [t]: { seen: h.seen + 1, right: h.right + (ok ? 1 : 0), recent: ((h.recent ?? '') + (ok ? '1' : '0')).slice(-10) } }, seen: [KEY(p), ...s.seen].slice(0, 500), history: [...s.history, { at: Date.now(), r: s.rating, p: r }].slice(-300) }
    })
    if (!ok) addCard({ fen: p.fen, answer: p.line[0], line: p.line, note: '', skill: SKILL[t], from: 'A puzzle you missed' })
    log('tactics')
  }
  return <Solve key={p.fen} fen={p.fen} last={p.last} line={p.line} idea={p.theme} label={theme ? themeOf(p).label : 'Find the best move'} onDone={done} next={() => { was.current = getState().themes; setP(nextPuzzle(list, getState(), theme)) }}
    gain={<Gain what={themeOf(p).label} from={ofTheme(was.current[themeOf(p).id])} to={ofTheme(s.themes[themeOf(p).id])} note={`${[...(s.themes[themeOf(p).id]?.recent ?? '')].filter((x) => x === '1').length} right out of the last ${s.themes[themeOf(p).id]?.recent?.length ?? 0}`} />} />
}

/** Your current run, and what the trainer is doing about it. */
function Combo({ form }: { form: string }) {
  const up = /1*$/.exec(form)![0].length, down = /0*$/.exec(form)![0].length
  if (up < 2 && down < 2) return null
  return <p key={form} class={'combo ' + (up >= 2 ? 'up' : '')}>{up >= 2 ? <><b>{up === 10 ? '10+' : up} in a row</b> {up >= 3 ? 'Stepping it up a little.' : ''}</> : <><b>Taking it down a notch</b> Slow is fine. Check every capture first.</>}</p>
}

function Mine() {
  const s = useStore()
  const [c, setC] = useState<Card | undefined>(() => dueCards(s)[0])
  if (!c) return <Panel><h2>{s.cards.length ? 'All caught up' : 'Nothing here yet'}</h2><p>{s.cards.length ? `${s.cards.length} saved ${s.cards.length === 1 ? 'position' : 'positions'}. The next one comes back ${new Date(Math.min(...s.cards.map((x) => x.due))).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}.` : 'Whenever you miss something in a game or a puzzle, the position lands here.'}</p><Btn kind="primary" onClick={() => go('play')}>Play a game</Btn></Panel>
  const done = (ok: boolean) => { update((st) => ({ cards: st.cards.map((x) => { if (x.id !== c.id) return x; const srs = srsNext(x.srs, ok); return { ...x, srs, due: srs.due } }) })); log('review') }
  return <Solve key={c.id} fen={c.fen} line={c.line ?? [c.answer]} label={c.from} note={c.note} onDone={done} next={() => setC(dueCards(getState()).find((x) => x.id !== c.id) ?? undefined)}
    gain={<Gain what="This position" from={ofSrs(c.srs)} to={ofSrs(s.cards.find((x) => x.id === c.id)?.srs)} note={`Back ${when(s.cards.find((x) => x.id === c.id)?.due ?? 0)}`} />}
    extra={<Btn onClick={() => { update((st) => ({ cards: st.cards.filter((x) => x.id !== c.id), gone: [c.id, ...(st.gone ?? [])].slice(0, 300) })); setC(dueCards(getState())[0]) }}>Remove this one</Btn>} />
}

interface SolveProps { fen: string; last?: string; line: string[]; label: string; idea?: string; note?: string; onDone: (ok: boolean) => void; next: () => void; gain?: preact.ComponentChildren; extra?: preact.ComponentChildren }
/** Plays through a forced line. The first wrong try counts, then you can keep looking. */
export function Solve({ fen, last, line, label, idea: theme, note, onDone, next, gain, extra }: SolveProps) {
  const side = fen.split(' ')[1] as 'w' | 'b'
  const [at, setAt] = useState(0)
  const [wrong, setWrong] = useState<{ san: string; uci: string; ex?: Explanation } | null>(null)
  const [state, setState] = useState<'try' | 'solved' | 'shown'>('try')
  const [hint, setHint] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  const asks = useMemo(() => { if (!theme || theme === 'defend' || !IDEA[theme] || !getState().settings.why) return []; const wrong = [...new Set(Object.values(IDEA))].filter((x) => x !== IDEA[theme] && !(theme === 'skewer' && x === IDEA.pin) && !(theme === 'pin' && x === IDEA.skewer)).sort(() => Math.random() - 0.5).slice(0, 2); return [IDEA[theme], ...wrong].sort(() => Math.random() - 0.5) }, [fen])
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
  return <Table board={<Board fen={wrongFen ?? fens[at]} side={side} last={lastU ? arrowOf(lastU) : null} mover={state === 'try' && turn && !wrong ? side : null} onMove={move} blast={state === 'solved' && !note && /111$/.test(getState().form) ? line.at(-1)!.slice(2, 4) : null}
    marks={hint > 0 && state === 'try' && turn && !wrong ? [{ square: line[at].slice(0, 2), tone: 'info' }] : []} arrows={hint > 1 && state === 'try' && turn && !wrong ? [{ ...arrowOf(line[at]), tone: 'good' }] : arrows} />}>
    {state === 'try' && !wrong && <Panel><h2>{side === 'w' ? 'White' : 'Black'} to move{at > 0 ? '. Keep going' : ''}</h2><p>{label}</p><div class="row"><Btn onClick={() => setHint(Math.min(2, hint + 1))}>{hint ? 'Show the move' : 'Hint'}</Btn><Btn onClick={show}>Solution</Btn></div></Panel>}
    {wrong && <Panel tone="warn"><h2>{wrong.san} is not it</h2>{wrong.ex ? <>{(wrong.ex.why.length ? wrong.ex.why : ['It misses something stronger.']).filter((w) => !w.startsWith('It keeps')).map((w) => <p key={w}>{w}</p>)}{wrong.ex.punish && <p>They would answer {wrong.ex.punish.san[0]}.</p>}{!wrong.ex.punish && <p>It is playable, but there is something much stronger.</p>}</> : <p>Checking why</p>}<Btn kind="primary" onClick={() => setWrong(null)}>Try again</Btn></Panel>}
    {state !== 'try' && <Panel tone={state === 'solved' ? 'good' : ''}><h2>{state === 'solved' ? 'Solved' : `The move was ${first.san}`}</h2>{asks.length > 0 && <div class="why"><p><b>{said ? (said === IDEA[theme!] ? 'Yes, that is the idea' : `The idea: ${IDEA[theme!].toLowerCase()}`) : 'Why did it work?'}</b></p>{!said && <div class="chips">{asks.map((a) => <button key={a} onClick={() => { sfx(a === IDEA[theme!] ? 'good' : 'tap'); setSaid(a) }}>{a}</button>)}</div>}</div>}
      {(!asks.length || said) && (note ? <p>{note}</p> : (idea.length ? idea : theme && IDEA[theme] ? [IDEA[theme] + '.'] : []).map((i) => <p key={i}>{i}</p>))}{gain}<div class="row"><Btn kind="primary" onClick={next}>Next</Btn>{extra}</div></Panel>}
  </Table>
}
