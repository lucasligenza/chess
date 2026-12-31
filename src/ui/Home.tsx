import { useEffect, useState } from 'preact/hooks'
import { Board } from '../board/Board'
import { saveStatus, update, useStore } from '../core/store'
import { Btn, Choice, Panel, Screen, Table } from './bits'
import { Path } from './Path'

const SCENE = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 1'
export const Home = () => (useStore().started ? <Path /> : <Start />)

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
  const begin = () => update((st) => ({ started: true, path: { stages: {}, focusRun: '', news: [], greeted: true }, rating: lvl, puzzle: lvl, settings: { ...st.settings, style, minutes: min, voice: 'every' } }))
  return <Screen title="Let's set up your training" sub="Three quick questions. You can change every answer later." wide>
    <Table board={<Board fen={SCENE} side="w" />}><Panel>
      <Choice label="Where are you now?" help="Only used to pick rivals and puzzles. It adjusts as you play." value={lvl} options={[[300, 'Still learning the rules'], [500, 'I play, but drop pieces'], [800, 'I spot simple tactics'], [1100, 'I win most casual games']]} onPick={setLvl} />
      <Choice label="When you make a mistake" value={style} options={[['show', 'Show me right away'], ['find', 'Let me find the fix first']]} onPick={setStyle} />
      <Choice label="Time per day" value={min} options={[[10, '10 min'], [20, '20 min'], [30, '30 min'], [45, '45 min']]} onPick={setMin} />
      <Btn kind="primary" onClick={begin}>Show me the path</Btn></Panel></Table>
  </Screen>
}
