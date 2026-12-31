import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess } from 'chess.js'
import { Board } from '../board/Board'
import { botName } from '../core/bots'
import { accuracy, judge } from '../core/coach'
import { isError, winPct } from '../core/evalmath'
import { SKILL_INFO } from '../core/explain'
import { phaseOf, uciOf } from '../core/tactics'
import { loadBook, nameOf } from '../core/names'
import { update, useStore, type Game, type Ply } from '../core/store'
import { Btn, EngineNote, Explain, Panel, Screen, Table, addCard, go } from './bits'
import { arrowOf, Moves } from './Play'

export function Review({ sub }: { sub?: string }) {
  const s = useStore(), g = s.games.find((x) => x.id === sub)
  if (g) return <Detail key={g.id} g={g} />
  return <Screen title="Review" sub="Your last thirty games, plus any game you paste in.">
    <EngineNote /><Paste />
    <Games all />
  </Screen>
}

export function Games({ all }: { all?: boolean }) {
  const s = useStore()
  return <section class="panel"><h2>Your games</h2>{s.games.length ? <div class="lines">{s.games.slice(0, all ? 30 : 5).map((x) => <div key={x.id}><span><b>{x.result === 1 ? 'Won' : x.result === 0 ? 'Lost' : 'Drew'} against {botName(x.bot)}</b><small>{new Date(x.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. {x.opening || 'Unnamed opening'}. Accuracy {x.accuracy}%</small></span><Btn onClick={() => go('review/' + x.id)}>Open</Btn></div>)}</div> : <p>Nothing yet. Finish a game and it shows up here.</p>}{!all && <Btn kind="small" onClick={() => go('review')}>All games, or paste one in</Btn>}</section>
}

function Paste() {
  const [pgn, setPgn] = useState(''), [side, setSide] = useState<'w' | 'b'>('w'), [err, setErr] = useState(''), [at, setAt] = useState<number | null>(null)
  const stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])
  const run = async () => {
    const c = new Chess()
    try { c.loadPgn(pgn.trim()) } catch { setErr('That game could not be read. Copy the full PGN, moves included.'); return }
    const hist = c.history({ verbose: true })
    if (hist.length < 2) { setErr('That game has no moves in it.'); return }
    setErr(''); setAt(0); await loadBook()
    const plies: Ply[] = [], total = hist.length
    try {
      for (const [i, m] of hist.entries()) {
        if (stop.current) return
        const mine = m.color === side, uci = uciOf(m)
        const j = mine ? await judge(m.before, uci, hist.slice(0, i + 1)) : null
        plies.push({ fen: m.before, uci, san: m.san, mine, ex: j?.ex, cp: j?.cp }); setAt(Math.round((100 * (i + 1)) / total))
      }
    } catch { setErr('The engine stopped partway. Try again.'); setAt(null); return }
    const h = c.getHeaders(), them = (side === 'w' ? h.Black : h.White) || 'your opponent'
    const res = h.Result === '1-0' ? (side === 'w' ? 1 : 0) : h.Result === '0-1' ? (side === 'b' ? 1 : 0) : c.isCheckmate() ? (c.turn() === side ? 0 : 1) : 0.5
    const g: Game = { id: Date.now().toString(36), at: Date.now(), bot: them, side, result: res as Game['result'], rated: false, opening: nameOf(plies.map((p) => p.uci)), accuracy: accuracy(plies.filter((p) => p.ex).map((p) => p.ex!.loss)), plies }
    for (const p of plies) if (p.ex?.better && (p.ex.verdict === 'mistake' || p.ex.verdict === 'blunder')) addCard({ fen: p.fen, answer: p.ex.better.uci, note: `${p.ex.headline}. ${p.ex.better.san}: ${p.ex.better.why[0] ?? ''}`, skill: p.ex.skill ?? 'calculation', from: `Your game against ${them}` })
    update((s) => ({ games: [g, ...s.games].slice(0, 30), skills: [...s.skills, ...plies.flatMap((p) => (p.ex?.skill ? [{ at: Date.now(), skill: p.ex.skill }] : []))].slice(-150) }))
    go('review/' + g.id)
  }
  return <section class="panel"><h2>Bring in a game</h2><p>Played somewhere else? Paste the PGN and get the same coaching on it. Your mistakes join your practice deck.</p>
    <label for="pgn">PGN</label><textarea id="pgn" rows={3} value={pgn} onInput={(e) => setPgn(e.currentTarget.value)} />
    <div class="seg"><button aria-pressed={side === 'w'} onClick={() => setSide('w')}>I was White</button><button aria-pressed={side === 'b'} onClick={() => setSide('b')}>I was Black</button></div>
    {err && <p class="err" role="alert">{err}</p>}{at !== null ? <div class="bar"><i style={{ width: at + '%' }} /></div> : <Btn kind="primary" onClick={run} disabled={!pgn.trim()}>Explain this game</Btn>}</section>
}

function Detail({ g }: { g: Game }) {
  const mistakes = g.plies.map((p, i) => ({ p, i })).filter(({ p }) => p.ex && (p.ex.verdict === 'mistake' || p.ex.verdict === 'blunder'))
  const [view, setView] = useState(mistakes[0]?.i ?? 0)
  const p = g.plies[view], after = g.plies[view + 1]?.fen ?? (() => { const c = new Chess(p.fen); c.move(arrowOf(p.uci).to ? { ...arrowOf(p.uci), promotion: p.uci[4] } : p.uci); return c.fen() })()
  const byPhase = useMemo(() => (['opening', 'middlegame', 'endgame'] as const).map((f) => { const l = g.plies.filter((x) => x.ex && phaseOf(x.fen) === f).map((x) => x.ex!.loss); return { f, n: l.length, a: accuracy(l) } }).filter((x) => x.n), [g])
  const [peek, setPeek] = useState(false)
  useEffect(() => setPeek(false), [view])
  const top = Object.entries(g.plies.reduce<Record<string, number>>((m, x) => { if (x.ex?.skill) m[x.ex.skill] = (m[x.ex.skill] ?? 0) + 1; return m }, {})).sort((a, b) => b[1] - a[1])[0]
  return <Screen title={`${g.result === 1 ? 'Won' : g.result === 0 ? 'Lost' : 'Drew'} against ${botName(g.bot)}`} sub={g.opening} wide>
    <Table board={<><Board fen={peek ? p.fen : after} side={g.side} last={peek ? null : arrowOf(p.uci)} arrows={peek && p.ex?.better ? [{ ...arrowOf(p.ex.better.uci), tone: 'good' }, { ...arrowOf(p.uci), tone: 'bad' }] : []} />
      <Graph g={g} view={view} pick={setView} /><Moves plies={g.plies} view={view} pick={setView} first={g.plies[0].fen.split(' ')[1] as 'w' | 'b'} /></>}>
      <Panel><p class="big">{g.accuracy}% <small>accuracy</small></p>{byPhase.map((x) => <div key={x.f} class="meter"><span>{x.f[0].toUpperCase() + x.f.slice(1)}</span><div class="bar"><i style={{ width: x.a + '%' }} /></div><b>{x.a}%</b></div>)}
        {top && <p><b>Main lesson: {SKILL_INFO[top[0] as keyof typeof SKILL_INFO].label.toLowerCase()}.</b> {SKILL_INFO[top[0] as keyof typeof SKILL_INFO].advice}</p>}</Panel>
      {p.ex ? <Panel><Explain ex={p.ex} san={p.san} />{p.ex.better && <Btn onClick={() => setPeek(!peek)}>{peek ? 'Back to the move played' : 'See both on the board'}</Btn>}</Panel> : <Panel><h2>{p.san}</h2><p>{p.mine ? 'This move was not analyzed.' : 'Their move.'}</p></Panel>}
      {mistakes.length > 0 && <Panel><h2>Turning points</h2><div class="chips">{mistakes.map(({ p: x, i }) => <button key={i} aria-pressed={i === view} onClick={() => setView(i)}>{Math.floor(i / 2) + 1}. {x.san}</button>)}</div><Btn kind="primary" onClick={() => go('puzzles/mine')}>Practice these</Btn></Panel>}
      <div class="row"><Btn kind="small" onClick={() => go('home')}>Back to your path</Btn><Btn kind="small" onClick={() => go('review')}>All games</Btn></div>
    </Table></Screen>
}

/** Win chance across the game, from your side. */
function Graph({ g, view, pick }: { g: Game; view: number; pick: (i: number) => void }) {
  const pts = g.plies.map((p, i) => ({ i, v: p.cp === undefined ? null : g.side === 'w' ? winPct(p.cp) : 100 - winPct(p.cp), bad: p.ex && isError(p.ex.verdict) })).filter((p) => p.v !== null) as { i: number; v: number; bad: boolean }[]
  if (pts.length < 3) return null
  const n = Math.max(1, g.plies.length - 1), X = (i: number) => (100 * i) / n, d = pts.map((p) => `${X(p.i)},${100 - p.v}`)
  return <figure class="graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Your winning chance through the game"
    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * n; pick(pts.reduce((a, b) => (Math.abs(b.i - x) < Math.abs(a.i - x) ? b : a)).i) }}>
    <polygon points={`${X(pts[0].i)},100 ${d.join(' ')} ${X(pts.at(-1)!.i)},100`} /><line x1="0" x2="100" y1="50" y2="50" /><polyline points={d.join(' ')} /><line class="now" x1={X(view)} x2={X(view)} y1="0" y2="100" /></svg>
    <figcaption>Your winning chance. Tap to jump to a move.</figcaption></figure>
}
