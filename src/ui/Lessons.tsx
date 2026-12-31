import { useEffect, useRef, useState } from 'preact/hooks'
import { Chess } from 'chess.js'
import { Board } from '../board/Board'
import type { ArrowSpec } from '../board/scene'
import { ENDGAMES, MIDDLEGAME, type Lesson, type Step } from '../data/lessons'
import { analyse, rivalSearch } from '../core/engine'
import { before, judge } from '../core/coach'
import { hints } from '../core/explain'
import { lineToSan, tryMove } from '../core/tactics'
import { ofSrs, practiced, when } from '../core/mastery'
import { log, update, useStore } from '../core/store'
import { sfx } from '../core/sound'
import { Btn, EngineNote, Frame, Gain, Panel, Pips, Screen, Table, go } from './bits'
import { report, stepAt } from '../core/path'
import { onPath, onward, sender } from './flow'
import { arrowOf } from './Play'

export function Lessons({ kind, sub }: { kind: 'middlegame' | 'endgames'; sub?: string }) {
  const list = kind === 'middlegame' ? MIDDLEGAME : ENDGAMES, l = list.find((x) => x.id === sub), s = useStore()
  if (l) return <Player key={l.id} l={l} kind={kind} next={list[list.indexOf(l) + 1]} />
  const groups = [...new Set(list.map((x) => x.group))]
  return <Screen title={kind === 'middlegame' ? 'Middlegame' : 'Endgame'} sub={kind === 'middlegame' ? 'How to think each move, the tactics that win games, and what to do when nothing is happening.' : 'Learn the idea, then prove it against the engine.'}>
    {groups.map((g) => <section key={g} class="panel"><h2>{g}</h2><div class="lines">{list.filter((x) => x.group === g).map((x) => <div key={x.id}><span><b>{x.name}</b><small>{x.blurb}</small><Pips level={ofSrs(s.lessons[x.id])} /></span><Btn kind={s.lessons[x.id] ? '' : 'primary'} onClick={() => go(`${kind}/${x.id}`)}>{s.lessons[x.id] ? 'Again' : 'Start'}</Btn></div>)}</div></section>)}
  </Screen>
}

function Player({ l, kind, next }: { l: Lesson; kind: 'middlegame' | 'endgames'; next?: Lesson }) {
  const [i, setI] = useState(0), end = i >= l.steps.length, s = useStore(), was = useRef(s.lessons[l.id]), skipped = useRef(false), path = useRef(sender() && stepAt(s, sender()!).id === l.id)
  // A skipped play-out does not count as knowing the lesson, but it never blocks the way either.
  const done = (skip?: boolean) => { if (skip) skipped.current = true; if (i + 1 >= l.steps.length) { if (!skipped.current) update((s) => ({ lessons: { ...s.lessons, [l.id]: practiced(s.lessons[l.id], true) } })); if (path.current) report('lesson', l.id, true); log(kind === 'middlegame' ? 'middlegame' : 'endgame'); sfx('win') } setI(i + 1) }
  return <Frame title={l.name} back={() => go(onPath() ? 'home' : kind)} dots={<div class="bar"><i style={{ width: (100 * i) / l.steps.length + '%' }} /></div>}>
    {end ? <Table board={<Board fen={l.steps.at(-1)!.fen} side={l.steps.at(-1)!.fen.split(' ')[1] as 'w' | 'b'} />}><Panel tone="good"><h2>Lesson complete</h2>{!skipped.current && s.lessons[l.id] && <Gain what={l.name} from={ofSrs(was.current)} to={ofSrs(s.lessons[l.id])} note={`Repeat it ${when(s.lessons[l.id].due)} and it will stick.`} />}{path.current ? <div class="row"><Btn kind="primary" onClick={onward}>Continue your path</Btn></div> : <div class="row">{l.theme && <Btn kind="primary" onClick={() => go('puzzles/' + l.theme)}>Practice with puzzles</Btn>}{next && <Btn kind={l.theme ? '' : 'primary'} onClick={() => go(`${kind}/${next.id}`)}>Next: {next.name}</Btn>}<Btn onClick={() => go(kind)}>All lessons</Btn></div>}</Panel></Table>
      : <StepView key={i} step={l.steps[i]} done={done} at={`Step ${i + 1} of ${l.steps.length}`} />}
  </Frame>
}

export function StepView({ step, done, at, noSkip }: { step: Step; done: (skip?: boolean) => void; at: string; noSkip?: boolean }) {
  if (step.kind === 'show') return <Table board={<Board fen={step.fen} side={step.fen.split(' ')[1] as 'w' | 'b'} arrows={(step.arrows ?? []).map(([from, to]) => ({ from, to, tone: 'info' }))} marks={(step.marks ?? []).map((square) => ({ square, tone: 'info' }))} />}><Panel><p class="tag">{at}</p><p class="lead">{step.text}</p><Btn kind="primary" onClick={() => done()}>Got it</Btn></Panel></Table>
  return step.kind === 'solve' ? <Find step={step} done={done} at={at} /> : <PlayOut step={step} done={done} at={at} noSkip={noSkip} />
}

function Find({ step, done, at }: { step: Extract<Step, { kind: 'solve' }>; done: (skip?: boolean) => void; at: string }) {
  const [u, setU] = useState<string | null>(null), [bad, setBad] = useState<{ san: string; why?: string } | null>(null), [help, setHelp] = useState(0)
  const side = step.fen.split(' ')[1] as 'w' | 'b', fen = u ? tryMove(step.fen, u)!.after.fen() : step.fen
  const move = (m: string) => {
    if (step.answer.includes(m)) { sfx('good'); setBad(null); setU(m); return }
    sfx('bad'); const san = tryMove(step.fen, m)!.move.san; setBad({ san })
    judge(step.fen, m).then(({ ex }) => setBad((b) => (b?.san === san ? { san, why: ex.punish ? `${ex.why[0] ?? ''} They would answer ${ex.punish.san[0]}.` : 'Playable, but it misses the point of this position.' } : b))).catch(() => {})
  }
  const arrows: ArrowSpec[] = help > 1 && !u ? [{ ...arrowOf(step.answer[0]), tone: 'good' }] : []
  return <Table board={<Board fen={fen} side={side} last={u ? arrowOf(u) : null} mover={u ? null : side} onMove={move} arrows={arrows} />}>
    {u ? <Panel tone="good"><h2>Yes, {tryMove(step.fen, u)!.move.san}</h2><p>{step.done}</p><Btn kind="primary" onClick={() => done()}>Continue</Btn></Panel>
      : <Panel><p class="tag">{at}</p><h2>{step.ask}</h2>{help > 0 && <p>{step.hint}</p>}{bad && <p class="err">{bad.san}: {bad.why ?? 'not quite.'}</p>}<Btn onClick={() => setHelp(help + 1)} disabled={help > 1}>{help ? 'Show the move' : 'Hint'}</Btn></Panel>}
  </Table>
}

/** Play a position out against a strong engine, with an honest check that you are still on track. */
function PlayOut({ step, done, at, noSkip }: { step: Extract<Step, { kind: 'play' }>; done: (skip?: boolean) => void; at: string; noSkip?: boolean }) {
  const side = step.fen.split(' ')[1] as 'w' | 'b'
  const [hist, setHist] = useState<{ fen: string; uci?: string }[]>([{ fen: step.fen }])
  const [msg, setMsg] = useState<{ tone: string; title: string; text: string } | null>(null), [busy, setBusy] = useState(false), [arrow, setArrow] = useState<ArrowSpec[]>([]), [tip, setTip] = useState('')
  const run = useRef(0), base = useRef<number | null>(null)
  useEffect(() => () => { run.current++ }, [])
  const cur = hist.at(-1)!, moves = Math.floor((hist.length - 1) / 2)
  const won = (text: string) => { sfx('win'); setMsg({ tone: 'good', title: 'Done!', text }) }
  const lost = (text: string) => { sfx('bad'); setMsg({ tone: 'warn', title: 'It slipped', text }) }
  const reps = (list: typeof hist) => { const k = list.at(-1)!.fen.split(' ').slice(0, 4).join(' '); return list.filter((h) => h.fen.split(' ').slice(0, 4).join(' ') === k).length >= 3 }
  function over(list: typeof hist, mine: boolean): boolean {
    const c = new Chess(list.at(-1)!.fen)
    if (c.isCheckmate()) { mine ? won('Checkmate.') : lost('That was checkmate against you.'); return true }
    if (c.isDraw() || c.isStalemate() || reps(list)) { step.goal === 'draw' ? won('A draw, exactly what you needed.') : lost(c.isStalemate() ? 'Stalemate. The king had no legal move but was not in check, so it counts as a draw.' : 'That is a draw, and this position was winning.'); return true }
    return false
  }
  const move = async (u: string) => {
    if (busy || msg) return
    setArrow([]); setTip('')
    const id = ++run.current, r = tryMove(cur.fen, u)!, list = [...hist, { fen: r.after.fen(), uci: u }]
    setHist(list); if (over(list, true)) return
    setBusy(true)
    try {
      const [a] = await analyse(list.at(-1)!.fen)
      if (id !== run.current) return
      const cp = -a.cp
      if (step.goal !== 'draw' && r.move.promotion && cp > 250) { won('Promoted, and nothing can stop you now.'); setBusy(false); return }
      if (step.goal === 'win' && cp > 1100) { won('Completely winning. The rest is technique you already have.'); setBusy(false); return }
      if (base.current === null) { const [f] = await before(step.fen); base.current = f.cp; if (id !== run.current) return }
      // Judged against where you started: a level position only has to stay healthy.
      const level = base.current < 300, slip = step.goal === 'draw' ? cp < -250 : level ? cp < base.current - 150 : cp < 120
      if (!slip && step.goal === 'win' && level && (list.length - 1) / 2 >= 7.5) { won('Eight useful moves in a row. That is how a plan is built.'); setBusy(false); return }
      if (slip) { const [b] = await before(cur.fen); if (id !== run.current) return; lost(`${r.move.san} gave it away. ${lineToSan(cur.fen, b.pv, 1)[0]} kept it.`); setBusy(false); return }
      const [reply] = await rivalSearch(list.at(-1)!.fen, { depth: 12 })
      if (id !== run.current) return
      const n = [...list, { fen: tryMove(list.at(-1)!.fen, reply.pv[0])!.after.fen(), uci: reply.pv[0] }]
      setHist(n); setBusy(false)
      if (!over(n, false) && step.goal === 'draw' && (n.length - 1) / 2 >= 20) won('Twenty moves without a crack. That is a draw.')
    } catch { if (id === run.current) { setBusy(false); setTip('The engine is not available, so this one cannot be played out right now.') } }
  }
  const back = () => { run.current++; setBusy(false); setMsg(null); setArrow([]); let n = hist.length - 1; while (n > 0 && new Chess(hist[n - 1].fen).turn() !== side) n--; setHist(hist.slice(0, Math.max(1, n))) }
  const help = async () => { try { const [b] = await before(cur.fen); setTip(hints(cur.fen, b)[2]); setArrow([{ ...arrowOf(b.pv[0]), tone: 'good' }]) } catch { setTip('No help while the engine is offline.') } }
  return <Table board={<Board fen={cur.fen} side={side} last={cur.uci ? arrowOf(cur.uci) : null} mover={busy || msg ? null : side} onMove={move} arrows={arrow} />}>
    <EngineNote />
    {msg ? <Panel tone={msg.tone}><h2>{msg.title}</h2><p>{msg.text}</p><div class="row">{msg.tone === 'good' ? <Btn kind="primary" onClick={() => done()}>Continue</Btn> : <Btn kind="primary" onClick={back}>Take that back</Btn>}<Btn onClick={() => { run.current++; setMsg(null); setHist([{ fen: step.fen }]) }}>Start over</Btn></div></Panel>
      : <Panel><p class="tag">{at}. {busy ? 'Thinking' : `Move ${moves + 1}`}</p><p><b>{step.ask}</b></p><p>{tip || step.tip}</p><div class="row"><Btn onClick={help} disabled={busy}>Help</Btn><Btn onClick={back} disabled={hist.length < 2}>Take back</Btn>{!noSkip && <Btn onClick={() => done(true)}>Skip</Btn>}</div></Panel>}
  </Table>
}
