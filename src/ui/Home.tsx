import { useEffect, useMemo, useState } from 'preact/hooks'
import { Board, Icon } from '../board/Board'
import { botName } from '../core/bots'
import { helperTip, nearest, rank, rankPiece, rewardOf, today, unlockName } from '../core/rewards'
import { buildSession } from '../core/session'
import { SKILL_INFO } from '../core/explain'
import { saveStatus, streak, update, useStore, weakSpots } from '../core/store'
import { Btn, Choice, Panel, SavedNote, Screen, Table, go } from './bits'

const SCENE = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1'
export function Home() {
  const s = useStore(), tasks = useMemo(() => buildSession(s), [s]), weak = weakSpots(s)[0], days = streak(s)
  const tip = helperTip(s), r = rank(s), t = today(s)
  if (!s.started) return <Start />
  const next = tasks.find((t) => t.done < t.target)
  return <Screen title={next ? "Today's training" : 'Done for today'} sub={next ? `About ${s.settings.minutes} minutes, built from your focus and your recent mistakes.` : 'Everything on the list is finished. Anything more is a bonus.'} wide>
    <Table board={<Board fen={s.games[0]?.plies.at(-1)?.fen ?? SCENE} side={s.games[0]?.side ?? 'w'} />} first>
      {s.match && <Panel tone="hot"><h2>Your game against {botName(s.match.bot)} is waiting</h2><p>Move {Math.floor(s.match.plies.length / 2) + 1}. It is right where you left it.</p><Btn onClick={() => go('play')}>Carry on</Btn></Panel>}
      {!s.checked && <Panel tone="hot"><h2>First, find your level</h2><p>Ten quick puzzles, about three minutes. Then everything starts where you are.</p><Btn kind="primary" onClick={() => go('check')}>{s.checking ? `Continue at puzzle ${s.checking.n + 1}` : 'Start the level check'}</Btn></Panel>}
      {!next && <Panel tone="good"><h2>That's a full session</h2><p>{[t.puzzle > 0 && `Puzzle level up ${t.puzzle}.`, t.game > 0 && `Game level up ${t.game}.`, t.earned.length > 0 && `Reached: ${t.earned.map((g) => g.label.toLowerCase()).join(', ')}.`].filter(Boolean).join(' ') || 'Showing up on the hard days is what makes the next one easier.'}</p></Panel>}
      <Panel><ol class="tasks">{tasks.map((t) => <li key={t.focus} class={t.done >= t.target ? 'done' : ''}><button onClick={() => go(t.route)}><span><b>{t.label}</b><small>{t.detail}</small></span><em>{t.done}/{t.target}</em></button><div class="bar"><i style={{ width: (100 * t.done) / t.target + '%' }} /></div></li>)}</ol>
        {next && <Btn kind={s.checked ? 'primary' : ''} onClick={() => go(next.route)}>{tasks.some((t) => t.done) ? 'Continue' : 'Start'} with {next.label.toLowerCase()}</Btn>}</Panel>
      {weak && <Panel tone="hot"><h2>Your biggest leak: {SKILL_INFO[weak.skill].label.toLowerCase()}</h2><p>{SKILL_INFO[weak.skill].advice}</p><Btn onClick={() => go(SKILL_INFO[weak.skill].route)}>Work on it</Btn></Panel>}
      {tip && <Panel tone={tip.on ? '' : 'good'}><h2>{tip.on ? 'A little help?' : 'You are outgrowing a helper'}</h2><p>{tip.text}</p><div class="row"><Btn kind="primary" onClick={() => update((st) => ({ tipAt: Date.now(), settings: { ...st.settings, loose: tip.on } }))}>{tip.on ? 'Turn them on' : 'Take them off'}</Btn><Btn onClick={() => update(() => ({ tipAt: Date.now() }))}>Not now</Btn></div></Panel>}
      <Panel><div class="rank"><Icon type={rankPiece(r.n)} color="w" size={56} /><div><h2>{r.name}</h2><div class="bar"><i style={{ width: r.part * 100 + '%' }} /></div><small>{r.left} points to {r.next}</small></div></div>
        <h3>Within reach</h3>{nearest(s).map((g) => <div class="goal" key={g.id}><span><b>{g.label}</b><small>{g.what}{rewardOf(g.id) && <i>Unlocks {unlockName(rewardOf(g.id)!)}</i>}</small></span><em>{Math.min(g.have, g.need)}/{g.need}</em></div>)}</Panel>
      <div class="stats"><div><b>{days}</b><span>day streak</span></div><div><b>{s.rating}</b><span>game level</span></div><div><b>{s.puzzle}</b><span>puzzle level</span></div></div>
      <SavedNote /><Btn kind="small" onClick={() => go('tune')}>Change how I train</Btn>
    </Table>
  </Screen>
}

/** On a new browser, give the account a moment to answer before asking setup questions again. */
function Start() {
  useStore()
  const [late, setLate] = useState(false)
  useEffect(() => { const t = setTimeout(() => setLate(true), 10000); return () => clearTimeout(t) }, [])
  if (saveStatus() === 'looking' && !late) return <Screen title="Welcome"><p class="notice" role="status">Looking for your saved progress</p></Screen>
  return <Welcome />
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
