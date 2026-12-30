import { useEffect, useRef, useState } from 'preact/hooks'
import { SKILL_INFO } from '../core/explain'
import { THEMES } from '../core/puzzles'
import { dayKey, FOCUS, streak, useStore, weakSpots } from '../core/store'
import { Btn, Screen, go } from './bits'

export function Progress() {
  const s = useStore(), weak = weakSpots(s), top = Math.max(1, ...weak.map((w) => w.score))
  const days = Array.from({ length: 28 }, (_, i) => { const t = Date.now() - (27 - i) * 864e5, d = s.days[dayKey(t)]; return { t, n: d ? Object.values(d).reduce((a, b) => a + (b ?? 0), 0) : 0 } })
  const themes = THEMES.filter((t) => s.themes[t.id]?.seen)
  return <Screen title="Progress" sub="What is improving, and what still costs you games.">
    <div class="stats"><div><b>{s.rating}</b><span>game level</span></div><div><b>{s.puzzle}</b><span>puzzle level</span></div><div><b>{streak(s)}</b><span>day streak</span></div><div><b>{s.games.filter((g) => g.result === 1).length}/{s.games.length}</b><span>recent wins</span></div></div>
    <section class="panel"><h2>Levels over time</h2>{s.history.length > 2 ? <Trend h={s.history} /> : <p>Play a rated game or solve a few puzzles and your line starts here.</p>}</section>
    <section class="panel"><h2>Where games slip away</h2>{weak.length ? weak.map((w) => <div class="meter" key={w.skill}><span>{SKILL_INFO[w.skill].label}</span><div class="bar"><i style={{ width: (100 * w.score) / top + '%' }} /></div><Btn kind="small" onClick={() => go(SKILL_INFO[w.skill].route)}>Train</Btn></div>) : <p>No mistakes recorded yet. Recent ones count more than old ones, so this list shrinks as you fix things.</p>}</section>
    <section class="panel"><h2>Puzzle accuracy</h2>{themes.length ? themes.map((t) => { const x = s.themes[t.id]; return <div class="meter" key={t.id}><span>{t.label}</span><div class="bar"><i style={{ width: (100 * x.right) / x.seen + '%' }} /></div><b>{x.right}/{x.seen}</b></div> }) : <p>Solve some puzzles to see which patterns you know.</p>}</section>
    <section class="panel"><h2>Last four weeks</h2><div class="cal" role="img" aria-label={`Trained on ${days.filter((d) => d.n).length} of the last 28 days`}>{days.map((d) => <i key={d.t} title={`${new Date(d.t).toLocaleDateString()}: ${d.n}`} data-n={d.n === 0 ? 0 : d.n < 5 ? 1 : d.n < 15 ? 2 : 3} />)}</div><p>{FOCUS.map((f) => { const n = Object.values(s.days).reduce((a, d) => a + (d[f.id] ?? 0), 0); return n ? `${f.label}: ${n}` : '' }).filter(Boolean).join('. ') || 'Each square is a day. Brighter means more training.'}</p></section>
  </Screen>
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
