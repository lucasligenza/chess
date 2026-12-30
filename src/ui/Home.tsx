import { useMemo, useState } from 'preact/hooks'
import { Board } from '../board/Board'
import { buildSession } from '../core/session'
import { SKILL_INFO } from '../core/explain'
import { streak, update, useStore, weakSpots } from '../core/store'
import { Btn, Choice, Panel, Screen, Table, go } from './bits'

const SCENE = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1'
export function Home() {
  const s = useStore(), tasks = useMemo(() => buildSession(s), [s]), weak = weakSpots(s)[0], days = streak(s)
  if (!s.started) return <Welcome />
  const next = tasks.find((t) => t.done < t.target)
  return <Screen title={next ? "Today's training" : 'Done for today'} sub={next ? `About ${s.settings.minutes} minutes, built from your focus and your recent mistakes.` : 'Everything on the list is finished. Anything more is a bonus.'} wide>
    <Table board={<Board fen={s.games[0]?.plies.at(-1)?.fen ?? SCENE} side={s.games[0]?.side ?? 'w'} />} first>
      <Panel><ol class="tasks">{tasks.map((t) => <li key={t.focus} class={t.done >= t.target ? 'done' : ''}><button onClick={() => go(t.route)}><span><b>{t.label}</b><small>{t.detail}</small></span><em>{t.done}/{t.target}</em></button><div class="bar"><i style={{ width: (100 * t.done) / t.target + '%' }} /></div></li>)}</ol>
        {next && <Btn kind="primary" onClick={() => go(next.route)}>{tasks.some((t) => t.done) ? 'Continue' : 'Start'} with {next.label.toLowerCase()}</Btn>}</Panel>
      {weak && <Panel tone="hot"><h2>Your biggest leak: {SKILL_INFO[weak.skill].label.toLowerCase()}</h2><p>{SKILL_INFO[weak.skill].advice}</p><Btn onClick={() => go(SKILL_INFO[weak.skill].route)}>Work on it</Btn></Panel>}
      <div class="stats"><div><b>{days}</b><span>day streak</span></div><div><b>{s.rating}</b><span>game level</span></div><div><b>{s.puzzle}</b><span>puzzle level</span></div></div>
      <Btn kind="small" onClick={() => go('tune')}>Change how I train</Btn>
    </Table>
  </Screen>
}

function Welcome() {
  const s = useStore()
  const [lvl, setLvl] = useState(500), [style, setStyle] = useState(s.settings.style), [min, setMin] = useState(s.settings.minutes)
  const begin = () => update((st) => ({ started: true, rating: lvl, puzzle: lvl, settings: { ...st.settings, style, minutes: min, voice: 'every' } }))
  return <Screen title="Let's set up your training" sub="Three quick questions. You can change every answer later." wide>
    <Table board={<Board fen={SCENE} side="w" />}><Panel>
      <Choice label="Where are you now?" help="Only used to pick rivals and puzzles. It adjusts as you play." value={lvl} options={[[300, 'Still learning the rules'], [500, 'I play, but drop pieces'], [800, 'I spot simple tactics'], [1100, 'I win most casual games']]} onPick={setLvl} />
      <Choice label="When you make a mistake" value={style} options={[['show', 'Show me right away'], ['find', 'Let me find the fix first']]} onPick={setStyle} />
      <Choice label="Time per day" value={min} options={[[10, '10 min'], [20, '20 min'], [30, '30 min'], [45, '45 min']]} onPick={setMin} />
      <Btn kind="primary" onClick={begin}>Build my plan</Btn></Panel></Table>
  </Screen>
}
