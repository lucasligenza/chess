import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess } from 'chess.js'
import { Board } from '../board/Board'
import { OPENINGS, RULES, type Opening, type OpeningLine } from '../data/openings'
import { uciOf } from '../core/tactics'
import { met, ofSrs, practiced, when } from '../core/mastery'
import { log, update, useStore } from '../core/store'
import { sfx } from '../core/sound'
import { Btn, Frame, Gain, Panel, Pips, Screen, Table, go } from './bits'
import { pathOf, report, stageById, stepAt } from '../core/path'
import { onPath, onward, sender } from './flow'
import { arrowOf, playFrom } from './Play'

export function Openings({ sub }: { sub?: string }) {
  const [id, mode] = (sub ?? '').split('/')
  const o = OPENINGS.find((x) => x.lines.some((l) => l.id === id)), line = o?.lines.find((l) => l.id === id)
  return o && line ? <Trainer key={id + mode} o={o} line={line} drill={mode === 'drill'} /> : <List />
}

function List() {
  const s = useStore(), now = Date.now()
  const mine = OPENINGS.filter((o) => s.settings.repertoire.includes(o.id)), others = OPENINGS.filter((o) => !s.settings.repertoire.includes(o.id))
  const flip = (id: string) => update((st) => ({ settings: { ...st.settings, repertoire: st.settings.repertoire.includes(id) ? st.settings.repertoire.filter((x) => x !== id) : [...st.settings.repertoire, id] } }))
  const show = (o: Opening) => <section key={o.id} class="panel opening-card"><header><h2>{o.name}</h2><p>You are {o.side === 'w' ? 'White' : 'Black'}, {o.versus}. {o.blurb}</p></header>
    <ul class="plan">{o.plan.map((p) => <li key={p}>{p}</li>)}</ul>
    <div class="lines">{o.lines.map((l) => { const p = s.lines[l.id]; return <div key={l.id}><span><b>{l.name}</b><Pips level={ofSrs(p, now)} />{p && p.due > now && <small>Repeat {when(p.due, now)}</small>}</span><Btn kind={p ? '' : 'primary'} onClick={() => go('openings/' + l.id)}>Learn</Btn><Btn kind={p && p.due <= now ? 'primary' : ''} onClick={() => go(`openings/${l.id}/drill`)}>From memory</Btn></div> })}</div>
    <Btn kind="small" onClick={() => flip(o.id)}>{s.settings.repertoire.includes(o.id) ? 'Remove from my repertoire' : 'Add to my repertoire'}</Btn></section>
  return <Screen title="Openings" sub="Learn a line with the reasons, then play it from memory. Lines come back just before you would forget them.">
    <section class="panel rules"><h2>Five rules that beat memorizing</h2><dl>{RULES.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section>
    {mine.length > 0 && <h2 class="group">Your repertoire</h2>}{mine.map(show)}
    {others.length > 0 && <h2 class="group">More to explore</h2>}{others.map(show)}
  </Screen>
}

function Trainer({ o, line, drill }: { o: Opening; line: OpeningLine; drill: boolean }) {
  const steps = useMemo(() => { const c = new Chess(); return line.moves.map((e) => { const [san, why] = e.split('|'), fen = c.fen(), m = c.move(san); return { san: m.san, why, fen, uci: uciOf(m), mine: m.color === o.side, after: c.fen() } }) }, [])
  const s = useStore(), path = useRef((() => { const x = sender(), st = x && stepAt(s, x); return (st?.id === line.id && (drill || !st.test)) || (pathOf(s).from === 'warm' && stageById(pathOf(s).day?.check)?.keep.line === line.id) })())
  const [at, setAt] = useState(0), [miss, setMiss] = useState(0), [bad, setBad] = useState(''), [help, setHelp] = useState(false)
  const end = at >= steps.length, st = steps[at], fen = end ? steps.at(-1)!.after : st.fen, prev = steps[at - 1]
  useEffect(() => { if (st && !st.mine) { const t = setTimeout(() => setAt(at + 1), at === 0 ? 700 : drill ? 550 : 1300); return () => clearTimeout(t) } }, [at])
  useEffect(() => { if (end) { log('openings'); sfx('win'); update((s) => ({ lines: { ...s.lines, [line.id]: drill ? practiced(s.lines[line.id], miss === 0) : s.lines[line.id] ?? met() } })); if (path.current) report('line', line.id, miss === 0) } }, [end])
  const move = (u: string) => {
    if (u === st.uci) { setBad(''); setHelp(false); setAt(at + 1); return }
    sfx('bad'); setMiss(miss + 1); setBad(new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san)
  }
  const show = !drill || help
  const was = useRef(s.lines[line.id])
  const lastMine = [...steps.slice(0, at)].reverse().find((x) => x.mine)
  return <Frame title={drill ? line.name + ', from memory' : line.name} back={() => go(onPath() ? 'home' : 'openings')} dots={<div class="bar"><i style={{ width: `${(100 * at) / steps.length}%` }} /></div>}>
    <Table board={<Board fen={fen} side={o.side} last={prev ? arrowOf(prev.uci) : null} mover={!end && st.mine ? o.side : null} onMove={move} arrows={!end && st.mine && show ? [{ ...arrowOf(st.uci), tone: 'good' }] : []} />}>
      {end ? <Panel tone="good"><h2>{drill ? (miss ? `Done, with ${miss} ${miss === 1 ? 'slip' : 'slips'}` : 'Perfect from memory') : 'That is the line'}</h2><p>{line.after}</p>{s.lines[line.id] && <Gain what={line.name} from={ofSrs(was.current)} to={ofSrs(s.lines[line.id])} note={!drill ? 'Play it from memory to move it up.' : miss ? 'Play it once more without a slip.' : `Repeat it ${when(s.lines[line.id].due)} to go higher.`} />}
        {path.current ? <div class="row"><Btn kind="primary" onClick={onward}>Continue your path</Btn></div> : <div class="row">{!drill || miss ? <Btn kind="primary" onClick={() => { go(`openings/${line.id}/drill`); if (drill) { was.current = s.lines[line.id]; setAt(0); setMiss(0) } }}>{drill ? 'Again' : 'Now from memory'}</Btn> : <Btn kind="primary" onClick={() => go('openings')}>More lines</Btn>}
          <Btn onClick={() => { playFrom({ fen, side: o.side, bot: 'echo' }) }}>Play on from here</Btn></div>}</Panel>
        : <Panel>{st.mine ? <><h2>{show ? `Play ${st.san}` : 'Your move'}</h2>{show ? st.why && <p>{st.why}</p> : <p>{bad ? '' : 'What comes next?'}</p>}{bad && <p class="err">{bad} is not the move in this line.</p>}{drill && !help && <Btn onClick={() => { setHelp(true); setMiss(miss + 1) }}>Show me</Btn>}</>
          : <><h2>{o.side === 'w' ? 'Black' : 'White'} plays {st.san}</h2>{st.why && <p>{st.why}</p>}</>}
          {prev && !prev.mine && st.mine && prev.why && <p class="quiet">Their {prev.san}: {prev.why}</p>}
          {drill && lastMine?.why && <p class="quiet">{lastMine.san}: {lastMine.why}</p>}</Panel>}
    </Table></Frame>
}
