import { FOCUS, dayKey, dueCards, weakSpots, type Focus, type State } from './store'
import { ENDGAMES, MIDDLEGAME } from '../data/lessons'
import { OPENINGS } from '../data/openings'
import { SKILL_INFO, type Skill } from './explain'

export interface Task { focus: Focus | 'review'; label: string; detail: string; route: string; target: number; done: number }
const FOR_SKILL: Record<Skill, Focus> = { hanging: 'vision', free: 'vision', forks: 'tactics', pins: 'tactics', mates: 'tactics', opening: 'openings', endgame: 'endgame', trades: 'middlegame', calculation: 'tactics' }
/** Rough minutes for one unit of each activity. */
const COST: Record<Focus, number> = { play: 12, tactics: 1, vision: 1, openings: 2.5, middlegame: 4, endgame: 4 }
const UNIT: Record<Focus, [string, string]> = { play: ['game', 'games'], tactics: ['puzzle', 'puzzles'], vision: ['drill', 'drills'], openings: ['line', 'lines'], middlegame: ['lesson', 'lessons'], endgame: ['lesson', 'lessons'] }

/** The item to do next: something fading first, then the first one not started yet. */
export function nextLesson(s: State, kind: 'middlegame' | 'endgame', now = Date.now()) {
  const l = kind === 'middlegame' ? MIDDLEGAME : ENDGAMES
  return l.find((x) => s.lessons[x.id] && s.lessons[x.id].due <= now) ?? l.find((x) => !s.lessons[x.id]) ?? [...l].sort((a, b) => s.lessons[a.id].due - s.lessons[b.id].due)[0]
}
export function nextLine(s: State, now = Date.now()) {
  const l = OPENINGS.filter((o) => s.settings.repertoire.includes(o.id)).flatMap((o) => o.lines)
  const due = l.find((x) => s.lines[x.id] && s.lines[x.id].due <= now), fresh = l.find((x) => !s.lines[x.id])
  return due ? { ...due, drill: true } : fresh ? { ...fresh, drill: false } : l[0] ? { ...l[0], drill: true } : null
}

/** Turns your focus sliders, time budget and recent mistakes into today's list. */
export function buildSession(s: State, now = Date.now()): Task[] {
  const w: Record<string, number> = { ...s.settings.focus }
  const weak = weakSpots(s, now)
  const boosted = s.settings.adapt && weak[0] && weak[0].score >= 1.5 ? FOR_SKILL[weak[0].skill] : null
  if (boosted && w[boosted] > 0) w[boosted] += 1.5
  const today = s.days[dayKey(now)] ?? {}
  const out: Task[] = []
  const due = dueCards(s, now).length, reviewed = today.review ?? 0
  let budget = s.settings.minutes
  if (due + reviewed > 0) {
    const n = Math.min(8, due + reviewed)
    budget -= n * 0.75
    out.push({ focus: 'review', label: 'Repair your misses', detail: `${n} ${n === 1 ? 'position' : 'positions'} you missed, back at the right moment`, route: 'puzzles/mine', target: n, done: Math.min(n, reviewed) })
  }
  const chosen = FOCUS.filter((f) => w[f.id] > 0).sort((a, b) => w[b.id] - w[a.id])
  // Short sessions rotate through the lighter topics instead of cramming everything in.
  const room = s.settings.minutes <= 10 ? 2 : s.settings.minutes <= 20 ? 3 : s.settings.minutes <= 30 ? 4 : 6
  const day = Object.keys(s.days).filter((k) => k !== dayKey(now)).length
  const head = chosen.slice(0, Math.min(2, room)), rest = chosen.slice(head.length)
  const picked = [...head, ...rest.map((_, i) => rest[(i + day) % rest.length]).slice(0, room - head.length)]
  const total = picked.reduce((t, f) => t + w[f.id], 0) || 1
  for (const f of picked) {
    const n = Math.max(f.id === 'tactics' || f.id === 'vision' ? 3 : 1, Math.round((budget * w[f.id]) / total / COST[f.id]))
    const why = f.id === boosted ? `Extra time here: ${SKILL_INFO[weak[0].skill].label.toLowerCase()} keeps costing you` : f.what
    const line = f.id === 'openings' ? nextLine(s, now) : null, lesson = f.id === 'middlegame' || f.id === 'endgame' ? nextLesson(s, f.id, now) : null
    const up = line ? `Next: ${line.name}` : lesson ? `Next: ${lesson.name}` : why
    out.push({ focus: f.id, label: f.label, detail: `${n} ${UNIT[f.id][n === 1 ? 0 : 1]}. ${f.id === boosted ? why : up}`, route: { play: 'play', tactics: 'puzzles', vision: 'vision', openings: line ? `openings/${line.id}${line.drill ? '/drill' : ''}` : 'openings', middlegame: `middlegame/${lesson?.id}`, endgame: `endgames/${lesson?.id}` }[f.id], target: n, done: Math.min(n, today[f.id] ?? 0) })
  }
  // Tactics open the day: they decide most games early on, and fresh eyes find more. The game comes last, to put it all to use.
  const rank = (t: Task) => (t.focus === 'tactics' ? 0 : t.focus === 'review' ? 1 : t.focus === 'play' ? 3 : 2)
  return out.sort((a, b) => rank(a) - rank(b))
}
