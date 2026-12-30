import '@fontsource/jersey-10/400.css'
import '@fontsource-variable/figtree'
import './style.css'
import { render } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { mountBackdrop } from './board/backdrop'
import { PALETTES } from './board/palettes'
import { connectRemote, useStore } from './core/store'
import { Check } from './ui/Check'
import { Cheer } from './ui/Cheer'
import { Home } from './ui/Home'
import { Play } from './ui/Play'
import { Puzzles } from './ui/Puzzles'
import { Vision } from './ui/Vision'
import { Openings } from './ui/Openings'
import { Lessons } from './ui/Lessons'
import { Review } from './ui/Review'
import { Progress } from './ui/Progress'
import { Tune } from './ui/Tune'

const NAV = [['home', 'Today'], ['play', 'Play'], ['puzzles', 'Tactics'], ['vision', 'Vision'], ['openings', 'Openings'], ['middlegame', 'Middlegame'], ['endgames', 'Endgame'], ['review', 'Review'], ['progress', 'Progress'], ['tune', 'Tune']] as const
// Routes use "--" between parts because some hosts only pass plain #names along.
const read = () => location.hash.replace(/^#\/?/, '').split('--')

function App() {
  const s = useStore(), bg = useRef<HTMLCanvasElement>(null)
  const [r, setR] = useState(read)
  useEffect(() => { const f = () => { setR(read()); scrollTo(0, 0) }; addEventListener('hashchange', f); connectRemote(); return () => removeEventListener('hashchange', f) }, [])
  const p = PALETTES[s.settings.palette] ?? PALETTES.ember, fx = s.settings.effects
  useEffect(() => {
    for (const [k, v] of Object.entries(p)) if (k !== 'name') document.documentElement.style.setProperty('--' + k, v)
    const b = mountBackdrop(bg.current!); b.animate = fx > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches; b.paint(p)
    const f = (e: PointerEvent) => b.ripple(e.clientX, e.clientY, 0.7)
    addEventListener('pointerdown', f); return () => removeEventListener('pointerdown', f)
  }, [p, fx])
  const page = r[0] === 'check' || NAV.some(([k]) => k === r[0]) ? r[0] : 'home', sub = r.slice(1).join('/') || undefined
  const nav = useRef<HTMLElement>(null)
  useEffect(() => { nav.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [page])
  return <>
    <canvas id="backdrop" ref={bg} aria-hidden="true" />
    <nav class="top" ref={nav} aria-label="Main">{NAV.map(([k, l]) => <a key={k} href={'#' + k} aria-current={page === k ? 'page' : undefined}>{l}</a>)}</nav>
    {page === 'check' && <Check />}{page === 'home' && <Home />}{page === 'play' && <Play />}{page === 'puzzles' && <Puzzles sub={sub} />}{page === 'vision' && <Vision sub={sub} />}{page === 'openings' && <Openings sub={sub} />}
    {page === 'middlegame' && <Lessons kind="middlegame" sub={sub} />}{page === 'endgames' && <Lessons kind="endgames" sub={sub} />}{page === 'review' && <Review sub={sub} />}{page === 'progress' && <Progress />}{page === 'tune' && <Tune />}
    <Cheer />
  </>
}
document.getElementById('app')!.replaceChildren()
render(<App />, document.getElementById('app')!)
