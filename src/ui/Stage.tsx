import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Board, Icon } from '../board/Board'
import type { ArrowSpec } from '../board/scene'
import { act, advance, currentStage, finishKeep, finishTest, focusGame, FOCI, isFading, nextBlock, pathOf, pick, prog, stageById, STAGES, stepAt, stepLabel, stepsOf, type FocusId, type PathStep, type Stage as StageT } from '../core/path'
import { botById } from '../core/bots'
import { UNLOCKS, unlockName } from '../core/rewards'
import { KEY, loadPuzzles, type Puzzle } from '../core/puzzles'
import { dueCards, getState, useStore, type Card } from '../core/store'
import { ENDGAMES, MIDDLEGAME, type Step } from '../data/lessons'
import { sfx } from '../core/sound'
import { Btn, Dots, Frame, Panel, Table, go } from './bits'
import { openStage, onward, playFocus, playStage, settle, stepRoute } from './flow'
import { StepView } from './Lessons'
import { Face } from './Play'
import { gradeCard, record, Solve } from './Puzzles'
import { Stars } from './Star'

const home = () => go('home')
const lessonStep = (id: string, i: number) => [...MIDDLEGAME, ...ENDGAMES].find((l) => l.id === id)!.steps[i] as Step
type Scene = { fen: string; arrows: ArrowSpec[]; marks: string[] }
function sceneOf(x: StageT): Scene {
  const l = x.show.lesson ? (lessonStep(x.show.lesson, x.show.step ?? 0) as { fen: string; arrows?: [string, string][]; marks?: string[] }) : null
  return { fen: x.show.fen ?? l!.fen, arrows: (x.show.arrows ?? l?.arrows ?? []).map(([from, to]) => ({ from, to, tone: 'info' })), marks: x.show.marks ?? l?.marks ?? [] }
}
const Show = ({ x, plain }: { x: StageT; plain?: boolean }) => { const s = sceneOf(x); return <Board fen={s.fen} side={s.fen.split(' ')[1] as 'w' | 'b'} arrows={plain ? [] : s.arrows} marks={plain ? [] : s.marks.map((square) => ({ square, tone: 'info' }))} /> }
const usePuzzles = () => { const [l, set] = useState<Puzzle[] | null>(null); useEffect(() => { loadPuzzles().then(set, () => set([])) }, []); return l }
const Wait = ({ title, none }: { title: string; none?: boolean }) => <Frame title={title} back={home}><Table board={null}><p class="notice">{none ? 'The puzzles did not load. Check your connection and reload.' : 'Loading puzzles'}</p></Table></Frame>

export function Stage({ sub }: { sub?: string }) {
  const s = useStore()
  useEffect(settle, [])
  if (sub === 'warm') return <Warm />
  if (sub === 'focus') return <FocusCard />
  if (sub === 'today') return <Today />
  const x = stageById(sub), at = currentStage(s)
  if (!x || !s.checked) return <Away />
  if (pathOf(s).result?.stage === x.id) return <Result x={x} />
  if (prog(s, x.id).stars) return <Again key={x.id} x={x} />
  if (x !== at && !prog(s, x.id).later && !s.settings.openAll) return <Away />
  return <Learn key={x.id} x={x} />
}
function Away() { useEffect(home, []); return null }

function Teach({ x, done, last = 'Got it' }: { x: StageT; done: () => void; last?: string }) {
  const [i, setI] = useState(0), end = i >= x.teach.length
  return <Frame title={x.title} back={home} dots={<Dots n={x.teach.length + 1} got={'x'.repeat(i)} at={i} />}><Table board={<Show x={x} />}><Panel>
    {end ? <><p>From now on, ask yourself:</p><p class="say">{x.say}</p></> : <p class="lead">{x.teach[i]}</p>}
    <div class="row"><Btn kind="primary" onClick={() => (end ? done() : setI(i + 1))}>{end ? last : 'Next'}</Btn>{i > 0 && <Btn onClick={() => setI(i - 1)}>Back</Btn>}</div></Panel></Table></Frame>
}

function Learn({ x }: { x: StageT }) {
  const s = useStore(), p = prog(s, x.id), step = stepAt(s, x), [note, setNote] = useState<{ big: string; small: string } | null>(null)
  if (note) return <Frame title={x.title} back={home}><Table board={<Show x={x} plain />}><Panel tone="good"><h2>{note.big}</h2><p>{note.small}</p><div class="row"><Btn kind="primary" onClick={() => { setNote(null); onward() }}>Continue</Btn></div></Panel></Table></Frame>
  if (step.kind === 'teach') return <Teach x={x} done={() => {
    // Someone already past this band goes straight to the test. A miss there costs nothing.
    if (x.test.kind === 'puzzles' && s.puzzle >= x.test.max! && x.practice.length) act((q) => { let r = advance(q, x); while ((r.stages[x.id].step ?? 0) < stepsOf(x).length - 1) r = { ...r, stages: { ...r.stages, [x.id]: { ...r.stages[x.id], step: r.stages[x.id].step + 1 } } }; return { ...r, run: { stage: x.id, got: '', used: [], early: true } } })
    else act((q) => advance(q, x))
    if (nextBlock(getState()) !== 'learn' || stepRoute(x, stepAt(getState(), x)) !== 'stage/' + x.id) onward()
  }} />
  if (step.kind === 'puzzles') return <Set key={p.step + '-' + p.fails} x={x} step={step} say={(big, small) => setNote({ big, small })} />
  if (step.kind === 'playout') return <Frame title={x.title} back={home}><StepView step={lessonStep(step.lesson!, step.step!)} at="The test. Play it out" noSkip done={() => act((q) => finishTest(q, x, true, 1, 1))} /></Frame>
  if (step.kind === 'game') return <Job x={x} step={step} />
  return <Frame title={x.title} back={home}><Table board={<Show x={x} plain />}><Panel><h2>Up next: {stepLabel(step)}</h2><p>{x.idea}</p><div class="row"><Btn kind="primary" onClick={() => openStage(x)}>Start</Btn></div></Panel></Table></Frame>
}

const ones = (g: string) => [...g].filter((c) => c === '1').length
/** A set of puzzles: worked examples first, then on your own. The test at the end has no help. */
function Set({ x, step, say }: { x: StageT; step: PathStep; say: (big: string, small: string) => void }) {
  const s = useStore(), list = usePuzzles(), run = pathOf(s).run?.stage === x.id ? pathOf(s).run! : { stage: x.id, got: '', used: [] as string[] }
  const extra = !!run.extra, test = !!step.test && !extra, again = !!run.again
  const total = extra || again ? 6 : test ? step.count! : pathOf(s).quick ? Math.max(5, Math.ceil(step.count! / 2)) : step.count!
  const guided = test ? 0 : extra ? 1 : Math.min(step.guided ?? 0, total - 3)
  const choose = (l: Puzzle[]) => {
    const st = getState(), r = pathOf(st).run?.stage === x.id ? pathOf(st).run! : run, i = r.got.length, scored = r.got.replaceAll('x', '')
    const help = !test && (i < guided || (/00$/.test(scored) && !r.got.endsWith('x'))), mixed = !test && !help && i >= 3 && i % 3 === 0 && x.mix.length
    const from = mixed ? stageById(x.mix[Math.floor(Math.random() * x.mix.length)])?.keep : null
    const ease = again ? 200 : /000/.test(scored) ? 150 : 0
    const p = (from?.themes && pick(l, st, from, r.used)) || pick(l, st, step, r.used, ease) || pick(l, st, step, [])
    return p && { p, i, help: help ? (i === 0 && guided ? 2 : 1) : 0, mixed: !!from }
  }
  const [cur, setCur] = useState<ReturnType<typeof choose>>(undefined), [rest, setRest] = useState(false)
  useEffect(() => { if (list?.length) setCur(run.got.length < total ? choose(list) : undefined) }, [list])
  // A refresh on the last answer lands here with a full set, so close it properly.
  useEffect(() => { if (list?.length && run.got.length >= total) finish() }, [list])
  const save = (c: string, p: Puzzle) => act((q) => { const r = q.run?.stage === x.id ? q.run : run; return { ...q, run: { ...r, got: r.got + c, used: [...r.used, KEY(p)] } } })
  const finish = () => {
    const r = pathOf(getState()).run!, scored = r.got.replaceAll('x', ''), right = ones(r.got)
    const tired = scored.length >= 8 && right / scored.length < 0.5
    if (tired) act((q) => (q.day ? { ...q, day: { ...q.day, tired: true } } : q))
    if (test) { act((q) => finishTest(q, x, right >= step.pass!, right, total)); if (r.early && right < step.pass!) say('Good first look', 'We will build this one up step by step.'); return }
    if (extra) { act((q) => ({ ...q, run: undefined })); say('Ready for another go', 'The test again, with new positions.'); return }
    if (step.need && right < step.need && !again) { act((q) => ({ ...q, run: { stage: x.id, got: '', used: r.used, again: true } })); say('A little more of this', 'Six easier ones, then on to the next step.'); return }
    act((q) => advance(q, x))
    say(`${right} of ${scored.length} right`, tired ? 'That is enough new material for today. It will feel easier after a night of sleep.' : right === scored.length ? 'All of them. You are ready for the next step.' : 'Every miss is saved and will come back for another try.')
  }
  const next = () => {
    const got = pathOf(getState()).run?.got ?? '', scored = got.replaceAll('x', '')
    if (got.length >= total || (!test && !extra && /^1{6}$/.test(scored))) { setCur(undefined); return finish() }
    if (!test && scored.endsWith('000')) setRest(true)
    setCur(choose(list!))
  }
  if (!list || !list.length || !cur) return <Wait title={x.title} none={!!list && !list.length} />
  const { p, i, help, mixed } = cur, dots = <Dots n={total} got={run.got} at={i} />
  if (rest) return <Frame title={x.title} back={home} dots={dots}><Table board={<Show x={x} />}><Panel><h2>Take a breath</h2><p>{x.idea}</p><p class="say">{x.say}</p><div class="row"><Btn kind="primary" onClick={() => setRest(false)}>Keep going</Btn></div></Panel></Table></Frame>
  const label = help === 2 ? 'Watch how it works, then play it.' : help ? 'The piece to move is marked.' : test ? `Test ${i + 1} of ${total}. No hints. ${step.pass} to pass.` : mixed ? 'A mix from before. Find the best move.' : x.say
  return <Frame title={x.title} back={home} dots={dots}><Solve key={KEY(p) + i} fen={p.fen} last={p.last} line={p.line} idea={p.theme} label={label} hint0={help as 0 | 1 | 2} test={test} onDone={(ok) => { if (help) save('x', p); else { record(p, ok); save(ok ? '1' : '0', p) } }} next={next} /></Frame>
}

/** One rival, one habit. Shown before every game on the path. */
function Card({ title, bot, focus, test, win, fen, side, play }: { title: string; bot: string; focus: FocusId; test?: boolean; win?: boolean; fen?: string; side?: 'w' | 'b'; play: () => void }) {
  const s = useStore(), b = botById(bot, s.rating)
  return <Frame title={title} back={home}><Table board={<Board fen={fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'} side={side ?? 'w'} />}><Panel>
    <div class="versus"><Face bot={b} /><span><b>{b.name}</b><small>{test ? 'The test. No hints or takebacks.' : b.blurb}</small></span></div>
    <p>{win ? 'You are ahead. Win it, and keep one habit:' : 'Your one job this game:'} <b>{FOCI[focus].name.toLowerCase()}</b></p><p class="say">{FOCI[focus].say}</p>
   <div class="row"><Btn kind="primary" onClick={play}>Play</Btn></div></Panel></Table></Frame>
}
const Job = ({ x, step }: { x: StageT; step: PathStep }) => <Card title={x.title} bot={step.bot!} focus={step.focus!} test={step.test} win={step.win} fen={step.fen} side={step.side} play={() => playStage(x, step)} />
function FocusCard() { const g = useMemo(() => focusGame(getState()), []); return <Card title="Today's game" bot={g.bot} focus={g.focus} side={g.side} play={playFocus} /> }

function Result({ x }: { x: StageT }) {
  const s = useStore(), r = pathOf(s).result!, p = prog(s, x.id), next = currentStage(s), test = x.test, c = x.chapter
  const opens = [x.unlock, r.pass && c.stages.every((y) => prog(s, y.id).stars) ? c.unlock : undefined].filter(Boolean).map((u) => UNLOCKS.find((y) => y.id === u)!)
  useEffect(() => { if (r.pass) sfx('win') }, [])
  const on = () => { act((q) => ({ ...q, result: undefined })); onward() }
  return <Frame title={x.title} back={() => { act((q) => ({ ...q, result: undefined })); home() }}><Table board={<Show x={x} plain />}>{r.pass
    ? <Panel tone="good"><div class="won"><Stars n={p.stars} size={34} /><h2>Learned: {x.title}</h2></div>{r.of > 1 && <p>{r.got} of {r.of} on the test.</p>}<p class="say">{x.say}</p>
      {opens.map((u) => <p key={u.id}><b>Unlocked:</b> {unlockName(u)}</p>)}{next ? <p class="quiet">Next: {next.title}</p> : <p><b>King earned. The whole path is yours.</b></p>}<div class="row"><Btn kind="primary" onClick={on}>Continue</Btn></div></Panel>
    : <Panel><h2>{r.of > 1 ? `Close: ${r.got} of ${r.of}` : r.of ? 'Not this time' : 'Too short to judge'}</h2>
      <p>{p.later ? 'We will come back to this one. The path moves on, and a fresh look later often does it.' : r.of > 1 ? `${test.pass} needed. Six more for practice, then another go.` : r.of ? (test.win ? 'This one needs a win without help. Another go when you are ready.' : 'The habit slipped, or help was used. Nothing is lost, and the moments that hurt are saved for practice.') : 'Play a longer game and the habit has time to show.'}</p>
      <div class="row"><Btn kind="primary" onClick={on}>Continue</Btn></div></Panel>}</Table></Frame>
}

/** A stage already learned: read it again, or practice more of it. */
function Again({ x }: { x: StageT }) {
  const s = useStore(), list = usePuzzles(), [read, setRead] = useState(false), [p, setP] = useState<Puzzle | undefined>(), spec = x.keep.themes ? x.keep : null
  const next = () => setP(pick(list!, getState(), spec!, p ? [KEY(p)] : []))
  if (read) return <Teach x={x} done={() => setRead(false)} last="Done" />
  if (p) return <Frame title={x.title} back={() => setP(undefined)}><Solve key={KEY(p)} fen={p.fen} last={p.last} line={p.line} idea={p.theme} label={x.say} onDone={(ok) => record(p, ok)} next={next} /></Frame>
  const g = prog(s, x.id), how = [...x.practice, x.test].find((t) => t.kind === 'lesson' || t.kind === 'line')
  return <Frame title={x.title} back={home}><Table board={<Show x={x} />}><Panel><div class="won"><Stars n={g.stars} size={30} fade={isFading(s, x.id)} /><p>{g.placed ? 'Already yours.' : g.stars === 3 ? 'This one is yours for good.' : !g.used ? 'Use it in a game for the next star.' : 'It earns the last star if it still sticks after a break.'}</p></div><p class="say">{x.say}</p>
    <div class="row">{spec ? <Btn kind="primary" disabled={!list?.length} onClick={next}>Practice more</Btn> : how && <Btn kind="primary" onClick={() => { act((q) => ({ ...q, from: undefined })); go(stepRoute(x, how)) }}>Practice more</Btn>}<Btn onClick={() => setRead(true)}>Read it again</Btn></div></Panel></Table></Frame>
}

/** A few positions from before: one stage check, then your own mistakes. */
function Warm() {
  const s = useStore(), list = usePuzzles(), d = pathOf(s).day, check = stageById(d?.check), line = check?.keep.line
  type Item = { p?: Puzzle; c?: Card; test?: boolean; i: number }
  const choose = (): Item | undefined => {
    const st = getState(), day = pathOf(st).day!, i = day.warmDone, k = stageById(day.check)
    if (k?.keep.themes) return { p: pick(list!, st, k.keep, day.used), test: true, i }
    const c = dueCards(st)[0]
    if (c) return { c, i }
    const known = STAGES.filter((x) => prog(st, x.id).stars && x.keep.themes), x = known[Math.floor(Math.random() * known.length)]
    return { p: x && pick(list!, st, x.keep, day.used, 100), i }
  }
  const [cur, setCur] = useState<Item | undefined>(), ran = useRef(false)
  useEffect(() => { if (list?.length && d && !line && d.warmDone < d.warm) setCur(choose()) }, [list, !!line])
  useEffect(() => { if (!ran.current && (!d || d.warmDone >= d.warm)) { ran.current = true; onward() } }, [])
  if (line) return <Frame title="Warm up" back={home}><Table board={<Show x={check!} plain />}><Panel><h2>Still in there?</h2><p>Play {check!.title.toLowerCase()} from memory.</p><div class="row"><Btn kind="primary" onClick={() => { act((q) => ({ ...q, from: 'warm' })); go(`openings/${line}/drill`) }}>Start</Btn></div></Panel></Table></Frame>
  if (!list || !list.length || !d || !cur || (!cur.p && !cur.c)) return <Wait title="Warm up" none={!!list && !list.length} />
  const done = (ok: boolean) => {
    if (cur.c) gradeCard(cur.c.id, ok); else record(cur.p!, ok)
    act((q) => {
      let r = { ...q, day: { ...q.day!, warmDone: q.day!.warmDone + 1, got: q.day!.got + (ok ? '1' : '0'), used: [...q.day!.used, cur.p ? KEY(cur.p) : ''] } }
      const k = stageById(r.day.check)
      if (cur.test && k && r.day.warmDone >= 3) { r = finishKeep(r, k, ones(r.day.got.slice(0, 3)) >= 2) as typeof r; r.day = { ...r.day, check: undefined } }
      return r
    })
  }
  const next = () => { const t = pathOf(getState()).day!; if (t.warmDone >= t.warm) onward(); else setCur(choose()) }
  const { p, c } = cur
  return <Frame title="Warm up" back={home} dots={<Dots n={d.warm} got={d.got} at={cur.i} />}><Solve key={cur.i} fen={(p ?? c)!.fen} last={p?.last} line={p?.line ?? c!.line ?? [c!.answer]} label={c ? `${c.from}. Get it right this time.` : 'You have seen this idea before. Find the best move.'} note={c?.note} idea={p?.theme} test={cur.test} onDone={done} next={next} /></Frame>
}

export const Steps = ({ on }: { on: number }) => <ol class="steps">{['Warm up', 'Learn', 'Play', 'Done'].map((l, i) => <li key={l} class={i < on ? 'past' : i === on ? 'now' : ''}>{l}</li>)}</ol>
function Today() {
  const s = useStore(), d = pathOf(s).day, x = currentStage(s), moved = [...(d?.moved ?? [])].sort((a, b) => Number(b.startsWith('Learned')) - Number(a.startsWith('Learned'))).slice(0, 4)
  const step = x && stepAt(s, x)
  return <Frame title="Today" back={home}><Table board={null}><div class="today"><Icon type={(x ?? STAGES.at(-1)!).chapter.piece} color="w" size={96} /><h2>That's today done.</h2><Steps on={4} />
    <Panel tone="good"><h3>What moved</h3>{moved.length ? <ul class="plan">{moved.map((m) => <li key={m}>{m}</li>)}</ul> : <p>You showed up and did the work. That is what makes tomorrow easier.</p>}</Panel>
    {x && <Panel><h3>Tomorrow</h3><p><b>{x.title}</b>: {stepLabel(step!)}.</p></Panel>}<Btn kind="primary" onClick={home}>Done</Btn></div></Table></Frame>
}
