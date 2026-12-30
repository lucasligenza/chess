import { FOCUS, dayKey, dueCards, weakSpots, type Focus, type State } from './store'
import { SKILL_INFO, type Skill } from './explain'

export interface Task { focus: Focus | 'review'; label: string; detail: string; route: string; target: number; done: number }
const FOR_SKILL: Record<Skill, Focus> = { hanging: 'vision', free: 'vision', forks: 'tactics', pins: 'tactics', mates: 'tactics', opening: 'openings', endgame: 'endgame', trades: 'middlegame', calculation: 'tactics' }
/** Rough minutes for one unit of each activity. */
const COST: Record<Focus, number> = { play: 12, tactics: 1, vision: 1, openings: 2.5, middlegame: 4, endgame: 4 }
const UNIT: Record<Focus, [string, string]> = { play: ['game', 'games'], tactics: ['puzzle', 'puzzles'], vision: ['drill', 'drills'], openings: ['line', 'lines'], middlegame: ['lesson', 'lessons'], endgame: ['lesson', 'lessons'] }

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
    out.push({ focus: 'review', label: 'Fix your own mistakes', detail: `${n} ${n === 1 ? 'position' : 'positions'} from your games`, route: 'puzzles/mine', target: n, done: Math.min(n, reviewed) })
  }
  const chosen = FOCUS.filter((f) => w[f.id] > 0).sort((a, b) => w[b.id] - w[a.id])
  // Short sessions rotate through the lighter topics instead of cramming everything in.
  const room = s.settings.minutes <= 10 ? 2 : s.settings.minutes <= 20 ? 3 : s.settings.minutes <= 30 ? 4 : 6
  const day = Math.floor((now - new Date(now).getTimezoneOffset() * 6e4) / 864e5)
  const head = chosen.slice(0, Math.min(2, room)), rest = chosen.slice(head.length)
  const picked = [...head, ...rest.map((_, i) => rest[(i + day) % rest.length]).slice(0, room - head.length)]
  const total = picked.reduce((t, f) => t + w[f.id], 0) || 1
  for (const f of picked) {
    const n = Math.max(f.id === 'tactics' || f.id === 'vision' ? 3 : 1, Math.round((budget * w[f.id]) / total / COST[f.id]))
    const why = f.id === boosted ? `Extra time here: ${SKILL_INFO[weak[0].skill].label.toLowerCase()} keeps costing you` : f.what
    out.push({ focus: f.id, label: f.label, detail: `${n} ${UNIT[f.id][n === 1 ? 0 : 1]}. ${why}`, route: { play: 'play', tactics: 'puzzles', vision: 'vision', openings: 'openings', middlegame: 'middlegame', endgame: 'endgames' }[f.id], target: n, done: Math.min(n, today[f.id] ?? 0) })
  }
  return out
}
