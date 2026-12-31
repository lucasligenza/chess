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
import { You } from './ui/Progress'
import { Practice } from './ui/Practice'
import { Stage } from './ui/Stage'
import { Icon } from './board/Board'
import { Tune } from './ui/Tune'

const NAV = [['home', 'Path', 'n'], ['play', 'Play', 'r'], ['practice', 'Practice', 'b'], ['you', 'You', 'k']] as const
/** Which tab a screen belongs to. Older addresses keep working. */
const TAB: Record<string, string> = { home: 'home', check: 'home', stage: 'home', play: 'play', review: 'play', practice: 'practice', puzzles: 'practice', vision: 'practice', openings: 'practice', middlegame: 'practice', endgames: 'practice', you: 'you', progress: 'you', tune: 'you' }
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
  const page = TAB[r[0]] ? r[0] : 'home', sub = r.slice(1).join('/') || undefined
  return <>
    <canvas id="backdrop" ref={bg} aria-hidden="true" />
    <nav class="tabs" aria-label="Main">{NAV.map(([k, l, i]) => <a key={k} href={'#' + k} aria-current={TAB[page] === k ? 'page' : undefined}><Icon type={i} color="w" size={26} />{l}</a>)}</nav>
    {page === 'check' && <Check />}{page === 'home' && <Home />}{page === 'play' && <Play />}{page === 'puzzles' && <Puzzles sub={sub} />}{page === 'vision' && <Vision sub={sub} />}{page === 'openings' && <Openings sub={sub} />}
    {page === 'middlegame' && <Lessons kind="middlegame" sub={sub} />}{page === 'endgames' && <Lessons kind="endgames" sub={sub} />}{page === 'review' && <Review sub={sub} />}{(page === 'progress' || page === 'you') && <You />}{page === 'practice' && <Practice />}{page === 'stage' && <Stage key={sub} sub={sub} />}{page === 'tune' && <Tune />}
    <Cheer />
  </>
}
document.getElementById('app')!.replaceChildren()
render(<App />, document.getElementById('app')!)
