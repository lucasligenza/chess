import { act, currentStage, focusGame, nextBlock, pathOf, place, planDay, scoreGame, stageById, stepAt, type PathStep, type Stage } from '../core/path'
import { dayKey, getState, update } from '../core/store'
import { MIDDLEGAME } from '../data/lessons'
import { go } from './bits'
import { playFrom } from './Play'

/** Brings the path up to date: places what is already known, plans the day once, and counts finished games. */
export function settle() {
  const s = getState()
  if (!s.checked) return
  for (const g of s.games) if (g.focus && !g.scored) update((st) => scoreGame(st, g.id))
  if (!pathOf(getState()).placedAt) act((_, st) => place(st))
  if (pathOf(getState()).day?.key !== dayKey()) act((p, st) => ({ ...p, day: planDay(st) }))
}
/** One button leads through the whole day: this opens whatever comes next. */
export function onward() {
  settle()
  const s = getState(), p = pathOf(s)
  if (p.result) return go('stage/' + p.result.stage)
  const b = nextBlock(s)
  if (b === 'check') go('check')
  else if (b === 'match') go('play')
  else if (b === 'warm') go('stage/warm')
  else if (b === 'play') go('stage/focus')
  else if (b === 'done') go('stage/today')
  else openStage(currentStage(s)!)
}
export const lessonRoute = (id: string) => `${MIDDLEGAME.some((l) => l.id === id) ? 'middlegame' : 'endgames'}/${id}`
/** Lessons, lines and drills live on their own screens. The rest happens on the stage screen. */
export const stepRoute = (x: Stage, st: PathStep) => (st.kind === 'lesson' ? lessonRoute(st.id!) : st.kind === 'line' ? `openings/${st.id}${st.test ? '/drill' : ''}` : st.kind === 'vision' ? 'vision/loose1' : 'stage/' + x.id)
export function openStage(x: Stage) {
  act((p) => ({ ...p, from: 'stage/' + x.id }))
  go(stepRoute(x, stepAt(getState(), x)))
}
export function playStage(x: Stage, st: PathStep) {
  const last = getState().games[0]?.side
  playFrom({ bot: st.bot!, side: st.side ?? (last === 'w' ? 'b' : 'w'), fen: st.fen, focus: st.focus, stage: x.id, guard: st.guard, test: st.test })
}
export function playFocus() { const g = focusGame(getState()); playFrom({ ...g, test: false }) }
/** The stage that sent the person to the screen they are on, if any. */
export const sender = () => stageById(pathOf(getState()).from?.replace('stage/', ''))
export const onPath = () => { const f = pathOf(getState()).from; return !!f }
