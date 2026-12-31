import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess, type Square } from 'chess.js'
import { Board } from '../board/Board'
import type { Mark } from '../board/scene'
import { hanging, NAME } from '../core/tactics'
import { loadPuzzles, type Puzzle } from '../core/puzzles'
import { log, update, useStore } from '../core/store'
import { ofVision } from '../core/mastery'
import { sfx } from '../core/sound'
import { Btn, Frame, Panel, Pips, Table, go } from './bits'
import { pathOf, report } from '../core/path'
import { onPath, onward, sender } from './flow'

const TABS = [['loose', 'Loose pieces'], ['squares', 'Name the square'], ['knight', 'Knight routes']] as const
export function Vision({ sub }: { sub?: string }) {
  const s = useStore()
  const tab = TABS.some(([t]) => t === sub) ? sub! : 'loose'
  const free = sub === 'loose1'
  return <Frame title={free ? 'Loose piece drill' : TABS.find(([t]) => t === tab)![1]} back={() => go(onPath() ? 'home' : 'practice')} dots={!free && <Pips level={ofVision(s, tab)} label={false} />}>
    {tab === 'loose' ? <Loose key={sub} free={free} /> : tab === 'squares' ? <Squares /> : <Knight />}
  </Frame>
}
const best = (k: string, v: number) => update((s) => ({ vision: { best: { ...s.vision.best, [k]: Math.max(v, s.vision.best[k] ?? 0) } } }))

/** The free version only asks about pieces with no defender at all, which is where the path starts. */
function Loose({ free }: { free: boolean }) {
  const path = useRef(free && sender()?.test.kind === 'vision'), st = useStore(), done = path.current && pathOf(st).result?.pass
  const [list, setList] = useState<Puzzle[]>([]), [n, setN] = useState(0), [run, setRun] = useState(0)
  useEffect(() => { loadPuzzles().then(setList) }, [])
  const pos = useMemo(() => {
    for (let i = 0; i < 200 && list.length; i++) {
      const p = list[Math.floor(Math.random() * list.length)], c = new Chess(p.fen)
      if (c.inCheck()) continue
      const me = c.turn(), color = Math.random() < 0.5 ? me : me === 'w' ? 'b' : 'w'
      const h = hanging(p.fen, color)
      if (h.length >= 1 && h.length <= 3 && (!free || h.every((x) => x.free))) return { fen: p.fen, side: me, color, answer: h }
    }
    return null
  }, [list, n])
  const [pick, setPick] = useState<Square[]>([]), [shown, setShown] = useState(false)
  if (!pos) return <p>Loading positions</p>
  const want = new Set(pos.answer.map((h) => h.square)), yours = pos.color === pos.side
  const check = () => {
    const ok = pick.length === want.size && pick.every((q) => want.has(q))
    sfx(ok ? 'good' : 'bad'); setShown(true); log('vision'); const r = ok ? run + 1 : 0; setRun(r); best(free ? 'loose1' : 'loose', r); if (path.current && ok) report('vision', 'loose1', true, r)
  }
  const marks: Mark[] = shown ? [...pos.answer.map((h) => ({ square: h.square, tone: 'good' as const })), ...pick.filter((q) => !want.has(q)).map((q) => ({ square: q, tone: 'bad' as const }))] : pick.map((q) => ({ square: q, tone: 'info' as const }))
  return <Table board={<Board fen={pos.fen} side={pos.side} marks={marks} onSquare={shown ? () => {} : (q) => setPick((p) => (p.includes(q) ? p.filter((x) => x !== q) : [...p, q]))} />}>
    <Panel><h2>Tap every {pos.color === 'w' ? 'white' : 'black'} piece that could be won right now</h2><p>{yours ? 'These are yours. What would you lose if it were their turn?' : 'These are theirs. What can you win?'} {free ? 'Look for pieces nothing protects.' : 'It counts if taking it gains material after the trades.'}</p>
      <p><b>{path.current ? `${Math.min(run, 5)} of 5 in a row` : `${run} in a row, best ${st.vision.best[free ? 'loose1' : 'loose'] ?? 0}`}</b></p>
      {!shown ? <Btn kind="primary" onClick={check} disabled={!pick.length}>Check</Btn> : <>
        {pos.answer.map((h) => <p key={h.square}>The {NAME[h.piece]} on {h.square} {h.free ? 'has no defender' : `is defended, but still loses about ${h.gain}`}. The piece on {h.by} can take it.</p>)}
        {done ? <Btn kind="primary" onClick={onward}>Continue your path</Btn> : <Btn kind="primary" onClick={() => { setPick([]); setShown(false); setN(n + 1) }}>Next</Btn>}</>}
    </Panel></Table>
}

const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'
const rnd = () => ('abcdefgh'[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8))) as Square
function Squares() {
  const s = useStore()
  const [side, setSide] = useState<'w' | 'b'>('w'), [q, setQ] = useState<Square>(rnd), [left, setLeft] = useState(0), [score, setScore] = useState(0), [flash, setFlash] = useState<Mark[]>([])
  const on = left > 0
  useEffect(() => { if (!on) return; const t = setTimeout(() => { if (left === 1) { best('squares', score); log('vision') } setLeft(left - 1) }, 1000); return () => clearTimeout(t) }, [left])
  const tap = (x: Square) => { if (!on) return; const ok = x === q; sfx(ok ? 'good' : 'bad'); setFlash([{ square: x, tone: ok ? 'good' : 'bad' }]); if (ok) { setScore(score + 1); let n = rnd(); while (n === q) n = rnd(); setQ(n) } }
  return <Table board={<Board fen={EMPTY} side={side} onSquare={tap} marks={flash} />}>
    <Panel><h2>{on ? `Tap ${q}` : score ? `${score} in 30 seconds` : 'How many in 30 seconds?'}</h2><p>{on ? `${left} seconds left. ${score} so far.` : `Knowing the squares by name makes lessons and notes much easier to follow. Best ${s.vision.best.squares ?? 0}.`}</p>
      {!on && <div class="row"><Btn kind="primary" onClick={() => { setScore(0); setFlash([]); setQ(rnd()); setLeft(30) }}>Start</Btn><Btn onClick={() => setSide(side === 'w' ? 'b' : 'w')}>Play as {side === 'w' ? 'Black' : 'White'}</Btn></div>}</Panel></Table>
}

const hops = (s: string) => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([x, y]) => [s.charCodeAt(0) - 97 + x, Number(s[1]) + y]).filter(([x, y]) => x >= 0 && x < 8 && y > 0 && y < 9).map(([x, y]) => ('abcdefgh'[x] + y) as Square)
export function knightDistance(a: string, b: string) { const d = new Map([[a, 0]]), q = [a]; for (const x of q) { if (x === b) return d.get(x)!; for (const y of hops(x)) if (!d.has(y)) { d.set(y, d.get(x)! + 1); q.push(y) } } return 0 }
function Knight() {
  const s = useStore()
  const make = () => { for (;;) { const a = rnd(), b = rnd(), n = knightDistance(a, b); if (n >= 2 && n <= 4) return { a, b, n } } }
  const [g, setG] = useState(make), [path, setPath] = useState<Square[]>([]), [run, setRun] = useState(0)
  const at = path.at(-1) ?? g.a, there = at === g.b
  const fen = useMemo(() => { const c = new Chess(EMPTY, { skipValidation: true }); c.put({ type: 'n', color: 'w' }, at); return c.fen() }, [at])
  const tap = (x: Square) => {
    if (there || !hops(at).includes(x)) return
    const p = [...path, x]; setPath(p)
    if (x === g.b) { const ok = p.length === g.n; sfx(ok ? 'good' : 'move'); log('vision'); const r = ok ? run + 1 : 0; setRun(r); best('knight', r) }
  }
  return <Table board={<Board fen={fen} side="w" last={path.length ? { from: path.at(-2) ?? g.a, to: at } : null} onSquare={tap} marks={[{ square: g.b, tone: there ? 'good' : 'info' }]} />}>
    <Panel><h2>{there ? (path.length === g.n ? 'Shortest route' : `There in ${path.length}. It can be done in ${g.n}`) : `Bring the knight to ${g.b}`}</h2><p>Tap each stop. Fewest hops possible: {g.n}. Streak {run}, best {s.vision.best.knight ?? 0}.</p>
      <div class="row">{there && <Btn kind="primary" onClick={() => { setG(make()); setPath([]) }}>Next</Btn>}{path.length > 0 && <Btn onClick={() => setPath([])}>Start over</Btn>}</div></Panel></Table>
}
