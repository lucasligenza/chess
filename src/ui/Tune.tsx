import { useState } from 'preact/hooks'
import { Board } from '../board/Board'
import { PALETTES } from '../board/palettes'
import { OPENINGS } from '../data/openings'
import { SPARKS } from '../board/sparks'
import { isOpen, UNLOCKS } from '../core/rewards'
import { defaults, earlier, FOCUS, getState, replaceState, restoreEarlier, setSettings, useStore } from '../core/store'
import { Btn, Choice, Panel, SavedNote, Screen, Table, go } from './bits'

const yes: [boolean, string][] = [[true, 'On'], [false, 'Off']]
export function Tune() {
  const s = useStore(), t = s.settings, [io, setIo] = useState(''), [note, setNote] = useState(''), [wipe, setWipe] = useState(false)
  const load = () => { try { const x = JSON.parse(io); if (x?.v !== 1) throw 0; replaceState(x); setNote('Loaded.') } catch { setNote('That is not a backup from this trainer.') } }
  const copy = async () => { const j = JSON.stringify(getState()); setIo(j); try { await navigator.clipboard.writeText(j); setNote('Copied. Keep it somewhere safe.') } catch { setNote('Select the text below and copy it.') } }
  return <Screen title="Tune your trainer" sub="Shape it around how you learn. Changes apply straight away.">
    <section class="panel"><h2>What to spend time on</h2>
      {FOCUS.map((f) => <Choice key={f.id} label={f.label} help={f.what} value={t.focus[f.id]} options={[[0, 'Off'], [1, 'Some'], [2, 'More'], [3, 'Lots']]} onPick={(v) => setSettings({ focus: { ...t.focus, [f.id]: v as 0 | 1 | 2 | 3 } })} />)}
      <Choice label="Time per day" value={t.minutes} options={[[10, '10 min'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '60 min']]} onPick={(minutes) => setSettings({ minutes })} />
      <Choice label="Shift the plan toward my mistakes" help="Adds time to whatever has been losing you games lately." value={t.adapt} options={yes} onPick={(adapt) => setSettings({ adapt })} />
      <div class="row"><Btn onClick={() => go('check')}>Check my level again</Btn></div>
      <Choice label="Puzzle difficulty" value={t.stretch} options={[[-1, 'Easier'], [0, 'Four in five right'], [1, 'Stretch me']]} onPick={(stretch) => setSettings({ stretch })} />
    </section>
    <section class="panel"><h2>How the coach talks</h2>
      <Choice label="Speak up" value={t.voice} options={[['every', 'After every move'], ['mistakes', 'Only on mistakes'], ['quiet', 'After the game']]} onPick={(voice) => setSettings({ voice })} />
      <Choice label="When I make a mistake" value={t.style} options={[['show', 'Show me right away'], ['find', 'Let me find the fix first']]} onPick={(style) => setSettings({ style })} />
      <Choice label="Ask me why after puzzles" help="Naming the idea yourself helps you spot it again." value={t.why} options={yes} onPick={(why) => setSettings({ why })} />
      <Choice label="Explanations" value={t.detail} options={[['short', 'One line'], ['full', 'Full reasons']]} onPick={(detail) => setSettings({ detail })} />
      <Choice label="Warn me before I drop a piece" help="A training wheel. Turn it off once you catch these yourself." value={t.guard} options={yes} onPick={(guard) => setSettings({ guard })} />
      <Choice label="Show what they are threatening" value={t.threats} options={yes} onPick={(threats) => setSettings({ threats })} />
      <Choice label="Mark my pieces in danger" value={t.loose} options={yes} onPick={(loose) => setSettings({ loose })} />
      <Choice label="Mark pieces I can win" help="Appears after 8 seconds, so you get the first look." value={t.prizes} options={yes} onPick={(prizes) => setSettings({ prizes })} />
      <Choice label="Mark risky squares when I pick up a piece" value={t.outlook} options={yes} onPick={(outlook) => setSettings({ outlook })} />
      <Choice label="Grade my moves on the board" value={t.grades} options={yes} onPick={(grades) => setSettings({ grades })} />
      <Choice label="Winning chance bar" value={t.evalBar} options={yes} onPick={(evalBar) => setSettings({ evalBar })} />
    </section>
    <section class="panel"><h2>My openings</h2><div class="chips">{OPENINGS.map((o) => <button key={o.id} aria-pressed={t.repertoire.includes(o.id)} onClick={() => setSettings({ repertoire: t.repertoire.includes(o.id) ? t.repertoire.filter((x) => x !== o.id) : [...t.repertoire, o.id] })}>{o.name}</button>)}</div></section>
    <Table board={<Board fen="r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4" side="w" last={{ from: 'g8', to: 'f6' }} />}><Panel><h2>Look and sound</h2>
      <Choice label="Colors" value={t.palette} options={Object.entries(PALETTES).filter(([k]) => isOpen(s, k)).map(([k, p]) => [k, p.name] as [string, string])} onPick={(palette) => setSettings({ palette })} />
      <Choice label="Blast colors" value={t.sparks} options={Object.entries(SPARKS).filter(([k]) => isOpen(s, k)).map(([k, p]) => [k, p.name] as [string, string])} onPick={(sparks) => setSettings({ sparks })} />
      {UNLOCKS.some((u) => !isOpen(s, u.id)) && <Btn kind="small" onClick={() => go('progress')}>See what else you can unlock</Btn>}
      <Choice label="View" value={t.flat} options={[[false, '2.5D'], [true, 'Flat, like most chess apps']]} onPick={(flat) => setSettings({ flat })} />
      {!t.flat && <label class="slide" for="tilt">Tilt<input id="tilt" type="range" min="40" max="75" value={t.tilt} onInput={(e) => setSettings({ tilt: Number(e.currentTarget.value) })} /></label>}
      <Choice label="Pixel size" value={t.pixel} options={[[1, 'Fine'], [1.25, 'Medium'], [2.5, 'Chunky']]} onPick={(pixel) => setSettings({ pixel })} />
      <Choice label="Blast effects" value={t.effects} options={[[0, 'None'], [1, 'Small'], [2, 'Full blast']]} onPick={(effects) => setSettings({ effects })} />
      <Choice label="Show where pieces can go" value={t.dots} options={yes} onPick={(dots) => setSettings({ dots })} />
      <Choice label="Coordinates" value={t.coords} options={yes} onPick={(coords) => setSettings({ coords })} />
      <Choice label="Sound" value={t.sound} options={yes} onPick={(sound) => setSettings({ sound })} /></Panel></Table>
    <section class="panel"><h2>Your data</h2><SavedNote /><p>Every move, puzzle and setting is kept through refreshes and updates, including a game you are in the middle of.</p><div class="row"><Btn onClick={copy}>Copy backup</Btn>{earlier() && <Btn onClick={() => { restoreEarlier(); setNote('Your earlier save is back.') }}>Go back to the save from {new Date(earlier()!.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Btn>}<Btn onClick={load} disabled={!io.trim()}>Load the text below</Btn><Btn kind={wipe ? 'danger' : ''} onClick={() => { if (wipe) { replaceState(defaults()); setWipe(false); setNote('Everything was reset.') } else setWipe(true) }}>{wipe ? 'Tap again to erase everything' : 'Start over'}</Btn></div>
      <label for="backup">Backup text</label><textarea id="backup" rows={3} value={io} onInput={(e) => setIo(e.currentTarget.value)} />{note && <p role="status">{note}</p>}</section>
    <p class="opening"><small>Analysis by Stockfish 19. Human-style rivals by Maia-3 (CSSLab, University of Toronto). Puzzles from Lichess. <a href="https://github.com/lucasligenza/chess" target="_blank" rel="noreferrer">Source code and licenses</a></small></p>
  </Screen>
}
