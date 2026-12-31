import { useEffect, useRef, useState } from 'preact/hooks'
import { Icon } from '../board/Board'
import { act, chapterDone, CHAPTERS, currentStage, FOCI, focusGame, isFading, nextBlock, pathOf, prog, starCount, STAGES, stepAt, stepLabel, type Stage } from '../core/path'
import { botName } from '../core/bots'
import { getState, streak, useStore, type State } from '../core/store'
import { Btn, SavedNote, go } from './bits'
import { onward, openStage, settle } from './flow'
import { Star, Stars } from './Star'
import { Steps } from './Stage'

/** What the one button does right now, in a line. */
function nextUp(s: State): { at: number; line: string; label: string; quiet?: boolean } {
  const b = nextBlock(s), x = currentStage(s), p = pathOf(s), d = p.day
  if (b === 'check') return { at: 0, line: 'Ten quick positions to find where you start. About three minutes.', label: s.checking ? `Continue at position ${s.checking.n + 1}` : 'Find my starting point' }
  if (b === 'match') return { at: 2, line: `Your game against ${botName(s.match!.bot)} is waiting at move ${Math.floor(s.match!.plies.length / 2) + 1}.`, label: 'Finish your game' }
  if (b === 'warm') return { at: 0, line: `${d!.warm - d!.warmDone} quick positions on things you have seen before.`, label: 'Warm up' }
  if (b === 'play') { const g = focusGame(s); return { at: 2, line: `One game against ${botName(g.bot)}. Your one job: ${FOCI[g.focus].name.toLowerCase()}.`, label: 'Play' } }
  if (b === 'done') { const n = (d?.moved ?? []).filter((m) => !m.startsWith('Focus')).length; return { at: 4, line: `Done for today.${n ? ` ${n} new ${n === 1 ? 'star' : 'stars'}.` : ''} See you tomorrow.`, label: x ? 'One more step' : 'Play a game', quiet: true } }
  const st = stepAt(s, x!), going = pathOf(s).run?.stage === x!.id && pathOf(s).run!.got
  return st.kind === 'teach' ? { at: 1, line: `New: ${x!.title}. ${x!.idea}`, label: 'Start' } : { at: 1, line: `${x!.title}: ${stepLabel(st)}.${st.test && st.pass ? ` ${st.pass} of ${st.count} to pass.` : ''}`, label: going ? 'Carry on' : st.test ? 'Take the test' : 'Continue' }
}

const SWAY = [0, 1, 1, 0, -1, -1]
export function Path() {
  const s = useStore(), cur = currentStage(s), at = (cur ?? STAGES.at(-1)!).chapter, p = pathOf(s), here = useRef<HTMLButtonElement>(null)
  const [toast, setToast] = useState('')
  useEffect(() => { act((q) => (q.from ? { ...q, from: undefined } : q)); settle() }, [])
  useEffect(() => { here.current?.scrollIntoView({ block: 'center' }) }, [cur?.id])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])
  const up = nextUp(s), mine = STAGES.filter((x) => prog(s, x.id).placed).length, days = streak(s)
  const seen = Object.keys(s.days).length > 1 || s.games.length > 0 || Object.keys(s.lessons).length > 0
  const tap = (x: Stage) => { const g = prog(s, x.id); if (g.stars) go('stage/' + x.id); else if (x === cur && s.checked) openStage(x); else if ((g.later || s.settings.openAll) && s.checked) go('stage/' + x.id); else setToast(s.checked ? `First: ${cur!.title}` : 'First, find your starting point') }
  return <main class="path">
    <header><Icon type={at.piece} color="w" size={34} /><h1><small>Chapter {at.n}</small>{at.title}</h1><span class="count" aria-label={`${starCount(s)} of ${STAGES.length * 3} stars`}><Star on size={20} />{starCount(s)}</span>{days > 0 && <span class="count">{days} {days === 1 ? 'day' : 'days'}</span>}</header>
    <div class="trail">{CHAPTERS.map((c) => <section key={c.id} class={c === at ? 'here' : ''}><div class="band"><Icon type={c.piece} color={chapterDone(s, c) ? 'w' : 'b'} size={44} /><div><h2>{c.n}. {c.title}</h2><p>{c.promise}</p></div></div>
      <ol>{c.stages.map((x, i) => { const g = prog(s, x.id), now = x === cur, state = g.stars ? 'done' : now ? 'now' : g.later ? 'later' : 'shut', off = SWAY[i % 6], nx = SWAY[(i + 1) % 6]
        return <li key={x.id} style={{ '--x': off, '--to': nx - off }} class={i === c.stages.length - 1 ? 'last' : ''}>
          <button ref={now ? here : undefined} class={'node ' + state} aria-current={now ? 'step' : undefined} aria-label={`${x.n}. ${x.title}. ${g.stars ? `${g.stars} of 3 stars` : now ? 'You are here' : g.later ? 'Come back to this' : 'Not open yet'}`} onClick={() => tap(x)}>{state === 'shut' ? <Lock /> : x.n}</button>
          <span class="name"><b>{x.title}</b>{g.stars > 0 ? <Stars n={g.stars} fade={isFading(s, x.id)} /> : g.later ? <small>Come back to this</small> : null}</span></li> })}</ol></section>)}<SavedNote /></div>
    {toast && <p class="toast" role="status">{toast}</p>}
    <section class="next">
      {s.checked && p.placedAt && !p.greeted && seen ? <><h2>Your training is now a path</h2><p>Everything you did is still here.{mine > 0 && ` ${mine} ${mine === 1 ? 'stage is' : 'stages are'} already yours.`} One button leads the way.</p><Btn kind="primary" onClick={() => act((q) => ({ ...q, greeted: true }))}>Show me</Btn></>
        : <><Steps on={up.at} /><p>{up.line}</p><Btn kind={up.quiet ? '' : 'primary'} onClick={() => { const c = currentStage(getState()); if (!up.quiet) onward(); else if (c) openStage(c); else go('stage/focus') }}>{up.label}</Btn></>}
    </section>
  </main>
}
export const Lock = () => <svg class="lock" viewBox="0 0 9 9" width="22" height="22" aria-hidden="true" shape-rendering="crispEdges"><path d="M2 4V2h1V1h3v1h1v2h1v5H1V4zM3 4h3V2H3z" fill-rule="evenodd" /></svg>
