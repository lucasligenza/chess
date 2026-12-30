import { useEffect, useRef, useState } from 'preact/hooks'
import { SKILL_INFO } from '../core/explain'
import { THEMES } from '../core/puzzles'
import { dayKey, FOCUS, streak, useStore, weakSpots } from '../core/store'
import { average, ofSrs, ofTheme, ofVision, VISION_GOAL, type Level } from '../core/mastery'
import { ENDGAMES, MIDDLEGAME } from '../data/lessons'
import { OPENINGS } from '../data/openings'
import type { State } from '../core/store'
import { PALETTES } from '../board/palettes'
import { SPARKS } from '../board/sparks'
import { botById } from '../core/bots'
import { setSettings } from '../core/store'
import { Face } from './Play'
import { goals, isOpen, thenAndNow, unlockName, UNLOCKS, type Unlock } from '../core/rewards'
import { Trophy } from './Cheer'
import { Btn, Pips, Screen, go } from './bits'

export function Progress() {
  const s = useStore(), weak = weakSpots(s), top = Math.max(1, ...weak.map((w) => w.score))
  const change = thenAndNow(s), won = goals(s).filter((g) => s.earned[g.id]).sort((a, b) => s.earned[b.id] - s.earned[a.id])
  const days = Array.from({ length: 28 }, (_, i) => { const t = Date.now() - (27 - i) * 864e5, d = s.days[dayKey(t)]; return { t, n: d ? Object.values(d).reduce((a, b) => a + (b ?? 0), 0) : 0 } })
  return <Screen title="Progress" sub="What is improving, and what still costs you games.">
    <div class="stats"><div><b>{s.rating}</b><span>game level</span></div><div><b>{s.puzzle}</b><span>puzzle level</span></div><div><b>{streak(s)}</b><span>day streak</span></div><div><b>{s.games.filter((g) => g.result === 1).length}/{s.games.length}</b><span>recent wins</span></div></div>
    {change.length > 0 && <section class="panel"><h2>You, then and now</h2>{change.map((c) => <div class="change" key={c.label}><span>{c.label}</span><span class="then">{c.then}</span><b class={c.better ? 'up' : ''}>{c.now}</b></div>)}</section>}
    <section class="panel"><h2>Skill map</h2><p>Blocks fill as things stick. A hollow block is fading and wants a repeat.</p><SkillMap s={s} /></section>
    <section class="panel"><h2>Unlocks</h2><p>{UNLOCKS.filter((u) => isOpen(s, u.id)).length} of {UNLOCKS.length} open. These are extras: every bit of training is open from the start.</p><Unlocks s={s} /></section>
    <section class="panel"><h2>Goals reached</h2>{won.length ? <ul class="cups">{won.map((g) => <li key={g.id}><Trophy size={30} /><span><b>{g.label}</b><small>{new Date(s.earned[g.id]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></span></li>)}</ul> : <p>Your first one is a single puzzle away.</p>}</section>
    <section class="panel"><h2>Levels over time</h2>{s.history.length > 2 ? <Trend h={s.history} /> : <p>Play a rated game or solve a few puzzles and your line starts here.</p>}</section>
    <section class="panel"><h2>Where games slip away</h2>{weak.length ? weak.map((w) => <div class="meter" key={w.skill}><span>{SKILL_INFO[w.skill].label}</span><div class="bar"><i style={{ width: (100 * w.score) / top + '%' }} /></div><Btn kind="small" onClick={() => go(SKILL_INFO[w.skill].route)}>Train</Btn></div>) : <p>No mistakes recorded yet. Recent ones count more than old ones, so this list shrinks as you fix things.</p>}</section>
    <section class="panel"><h2>Last four weeks</h2><div class="cal" role="img" aria-label={`Trained on ${days.filter((d) => d.n).length} of the last 28 days`}>{days.map((d) => <i key={d.t} title={`${new Date(d.t).toLocaleDateString()}: ${d.n}`} data-n={d.n === 0 ? 0 : d.n < 5 ? 1 : d.n < 15 ? 2 : 3} />)}</div><p>{FOCUS.map((f) => { const n = Object.values(s.days).reduce((a, d) => a + (d[f.id] ?? 0), 0); return n ? `${f.label}: ${n}` : '' }).filter(Boolean).join('. ') || 'Each square is a day. Brighter means more training.'}</p></section>
  </Screen>
}

function Unlocks({ s }: { s: State }) {
  const all = new Map(goals(s).map((g) => [g.id, g]))
  const use = (u: Unlock) => (u.kind === 'look' ? setSettings({ palette: u.id }) : u.kind === 'blast' ? setSettings({ sparks: u.id }) : go('play'))
  const on = (u: Unlock) => u.id === (u.kind === 'look' ? s.settings.palette : u.kind === 'blast' ? s.settings.sparks : '')
  return <ul class="unlocks">{[...UNLOCKS].sort((a, b) => Number(isOpen(s, b.id)) - Number(isOpen(s, a.id))).map((u) => { const g = all.get(u.goal)!, open = isOpen(s, u.id)
    return <li key={u.id} class={open ? '' : 'shut'}>
      {u.kind === 'rival' ? <Face bot={botById(u.id, s.rating)} /> : <span class="swatch" aria-hidden="true">{(u.kind === 'look' ? [PALETTES[u.id].light, PALETTES[u.id].dark, PALETTES[u.id].hot, PALETTES[u.id].panel2] : [0, 1, 2, 3].map((i) => SPARKS[u.id].colors![i])).map((c) => <i key={c} style={{ background: c }} />)}</span>}
      <span><b>{unlockName(u)}</b><small>{open ? g.label : `${g.label}: ${Math.min(g.have, g.need)}/${g.need}`}</small></span>
      {open && <Btn kind="small" disabled={on(u)} onClick={() => use(u)}>{on(u) ? 'In use' : u.kind === 'rival' ? 'Play' : 'Use it'}</Btn>}</li> })}</ul>
}

function Trend({ h }: { h: { at: number; r: number; p: number }[] }) {
  const ref = useRef<HTMLDivElement>(null), [w, setW] = useState(600)
  useEffect(() => { const ro = new ResizeObserver(() => setW(ref.current!.clientWidth)); ro.observe(ref.current!); return () => ro.disconnect() }, [])
  const H = 190, all = h.flatMap((x) => [x.r, x.p]), lo = Math.floor((Math.min(...all) - 40) / 100) * 100, hi = Math.ceil((Math.max(...all) + 40) / 100) * 100
  const X = (i: number) => 44 + ((w - 140) * i) / (h.length - 1), Y = (v: number) => 12 + (H - 28) * (1 - (v - lo) / (hi - lo))
  const last = h.at(-1)!, step = (hi - lo) / 2, close = Math.abs(Y(last.r) - Y(last.p)) < 18
  return <div ref={ref} class="trend"><svg width={w} height={H} role="img" aria-label={`Game level ${last.r}, puzzle level ${last.p}`}>
    {[lo, lo + step, hi].map((v) => <g key={v}><line x1="44" x2={w - 96} y1={Y(v)} y2={Y(v)} /><text x="0" y={Y(v) + 4}>{v}</text></g>)}
    <polyline class="p" points={h.map((x, i) => `${X(i)},${Y(x.p)}`).join(' ')} /><polyline class="r" points={h.map((x, i) => `${X(i)},${Y(x.r)}`).join(' ')} />
    <text class="lr" x={w - 90} y={Y(last.r) + (close ? (last.r >= last.p ? -6 : 14) : 4)}>Games {last.r}</text><text class="lp" x={w - 90} y={Y(last.p) + (close ? (last.r >= last.p ? 14 : -6) : 4)}>Puzzles {last.p}</text>
  </svg></div>
}

export function skillMap(s: State): { name: string; route: string; items: { name: string; level: Level; route: string }[] }[] {
  const own = OPENINGS.filter((o) => s.settings.repertoire.includes(o.id))
  return [
    { name: 'Tactics', route: 'puzzles', items: THEMES.map((t) => ({ name: t.label, level: ofTheme(s.themes[t.id]), route: 'puzzles/' + t.id })) },
    { name: 'Board vision', route: 'vision', items: Object.keys(VISION_GOAL).map((k) => ({ name: { loose: 'Loose pieces', squares: 'Square names', knight: 'Knight routes' }[k]!, level: ofVision(s, k), route: 'vision/' + k })) },
    { name: 'Openings', route: 'openings', items: own.flatMap((o) => o.lines.map((l) => ({ name: l.name, level: ofSrs(s.lines[l.id]), route: `openings/${l.id}${s.lines[l.id] ? '/drill' : ''}` }))) },
    { name: 'Middlegame', route: 'middlegame', items: MIDDLEGAME.map((l) => ({ name: l.name, level: ofSrs(s.lessons[l.id]), route: 'middlegame/' + l.id })) },
    { name: 'Endgame', route: 'endgames', items: ENDGAMES.map((l) => ({ name: l.name, level: ofSrs(s.lessons[l.id]), route: 'endgames/' + l.id })) },
  ].filter((g) => g.items.length)
}
function SkillMap({ s }: { s: State }) {
  return <div class="skillmap">{skillMap(s).map((g) => { const pct = Math.round(average(g.items.map((i) => i.level)) * 20), due = g.items.filter((i) => i.level.due && i.level.n).length
    return <details key={g.name}><summary><b>{g.name}</b><div class="bar"><i style={{ width: pct + '%' }} /></div><span>{pct}%</span>{due > 0 && <em>{due} fading</em>}</summary><ul>{g.items.map((i) => <li key={i.route}><button onClick={() => go(i.route)}><span>{i.name}</span><Pips level={i.level} /></button></li>)}</ul></details> })}</div>
}
