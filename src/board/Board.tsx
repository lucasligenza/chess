import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { BoardScene, type ArrowSpec, type Badge, type Look, type Mark } from './scene'
import { spriteCanvas } from './pieces'
import { FrameCtx } from '../ui/frame'
import { glyphCells, type GlyphKind } from './glyphs'
import { PALETTES } from './palettes'
import { useStore } from '../core/store'
import { NAME, outlook, uciOf } from '../core/tactics'
import { sfx } from '../core/sound'
import { backdrop } from './backdrop'

export interface BoardProps {
  fen: string
  last?: { from: string; to: string } | null
  side: Color
  /** Color the person may move, or null to lock the board. */
  mover?: Color | null
  onMove?: (uci: string) => void
  /** When set, taps report squares instead of moving pieces. */
  onSquare?: (s: Square) => void
  marks?: Mark[]
  arrows?: ArrowSpec[]
  blast?: string | null
  badges?: Badge[]
  /** Marks each square a picked-up piece can go to as fine, risky or winning. */
  outlooks?: boolean
  /** Fill the box it is given instead of keeping its own shape. */
  fill?: boolean
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Board({ fen, last, side, mover = null, onMove, onSquare, marks = [], arrows = [], blast, badges = [], outlooks, fill: full }: BoardProps) {
  const framed = useContext(FrameCtx), fill = full || !!framed
  const s = useStore().settings
  const pal = PALETTES[s.palette] ?? PALETTES.ember
  const look: Look = { tilt: s.tilt, pixel: s.pixel, flat: s.flat, effects: reduced() ? 0 : s.effects, coords: s.coords, sparks: s.sparks, fill }
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), scene = useRef<BoardScene | null>(null)
  const [sel, setSel] = useState<Square | null>(null)
  const [cursor, setCursor] = useState<Square | null>(null)
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null)
  const [broken, setBroken] = useState(false)
  const chess = useMemo(() => new Chess(fen, { skipValidation: true }), [fen])
  const legal = useMemo(() => (mover && chess.turn() === mover ? chess.moves({ verbose: true }) : []), [chess, mover])
  const targets = sel ? legal.filter((m) => m.from === sel) : []
  const views = useMemo(() => (outlooks && sel ? outlook(fen, sel) : null), [outlooks, sel, fen])
  const drag = useRef<{ from: Square; x: number; y: number; moved: boolean; was: boolean } | null>(null)
  const prev = useRef(fen)

  useLayoutEffect(() => {
    try { scene.current = new BoardScene(cv.current!, pal, look, side) } catch { setBroken(true); return }
    const fit = () => { const w = box.current!.clientWidth; if (w) scene.current?.resize(w, box.current!.clientHeight) }
    const ro = new ResizeObserver(fit); ro.observe(box.current!); fit()
    return () => { ro.disconnect(); scene.current?.dispose(); scene.current = null }
  }, [])
  useLayoutEffect(() => { scene.current?.configure(pal, look, side); scene.current?.resize(box.current!.clientWidth, box.current!.clientHeight) })
  useLayoutEffect(() => {
    if (prev.current !== fen && last) {
      const took = [...prev.current.split(' ')[0]].filter((c) => /[a-z]/i.test(c)).length > [...fen.split(' ')[0]].filter((c) => /[a-z]/i.test(c)).length
      setTimeout(() => {
        sfx(took ? 'take' : 'move')
        const r = cv.current?.getBoundingClientRect()
        if (took && r && look.effects) backdrop()?.ripple(r.left + r.width / 2, r.top + r.height / 2, 0.8)
      }, look.effects ? 220 : 0)
    }
    prev.current = fen
    scene.current?.setPosition(fen, last ?? undefined); setSel(null); setPromo(null)
  }, [fen])
  useEffect(() => { if (blast) scene.current?.blast(blast) }, [blast])
  useLayoutEffect(() => {
    const m: Mark[] = []
    if (last) m.push({ square: last.from, tone: 'last' }, { square: last.to, tone: 'last' })
    m.push(...marks)
    if (sel) m.push({ square: sel, tone: 'select' })
    if (s.dots) m.push(...[...new Set(targets.map((t) => t.to))].map((q) => ({ square: q, tone: views && views.get(q) !== 'safe' ? views.get(q) ?? 'dot' : 'dot' }) as Mark))
    if (cursor) m.push({ square: cursor, tone: 'cursor' })
    scene.current?.setMarks(m)
    scene.current?.setBadges(badges)
  })
  const key = JSON.stringify(arrows) + s.palette
  useLayoutEffect(() => { scene.current?.setArrows(arrows) }, [key])

  const go = (from: Square, to: Square) => {
    const ms = legal.filter((m) => m.from === from && m.to === to)
    if (!ms.length) return false
    if (ms[0].promotion) { setPromo({ from, to }); scene.current?.release(from) } else { onMove?.(uciOf(ms[0])); requestAnimationFrame(() => scene.current?.release(from)) }
    setSel(null)
    return true
  }
  const press = (q: Square) => {
    if (onSquare) { sfx('tap'); onSquare(q); return }
    if (sel && go(sel, q)) return
    const mine = legal.some((m) => m.from === q)
    if (mine) sfx('tap')
    setSel(mine && sel !== q ? q : null)
  }
  const resolve = (x: number, y: number): Square | null => {
    const p = scene.current!.pick(x, y)
    if (s.flat) return p.tile
    const can = (q: Square | null) => q && targets.some((t) => t.to === q)
    if (can(p.piece)) return p.piece
    if (can(p.tile)) return p.tile
    // Tall pieces overlap the square behind them, so when only one of the two can move, that is the one meant.
    const own = (q: Square | null) => !!q && legal.some((m) => m.from === q)
    if (!onSquare && !own(p.piece) && own(p.tile)) return p.tile
    return p.piece ?? p.tile
  }
  const down = (e: PointerEvent) => {
    if (!scene.current || promo) return
    const q = resolve(e.clientX, e.clientY)
    if (!q) { setSel(null); return }
    if (!onSquare && legal.some((m) => m.from === q) && !(sel && targets.some((t) => t.to === q))) {
      drag.current = { from: q, x: e.clientX, y: e.clientY, moved: false, was: sel === q }
      try { cv.current!.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ }
      if (sel !== q) { sfx('tap'); setSel(q) }
      return
    }
    press(q)
  }
  const moveP = (e: PointerEvent) => {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return
    d.moved = true; scene.current?.drag(d.from, e.clientX, e.clientY)
  }
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null
    if (!d) return
    if (!d.moved) { if (d.was) setSel(null); return }
    const t = scene.current?.pick(e.clientX, e.clientY).tile
    if (!t || !go(d.from, t)) scene.current?.release(d.from)
  }
  const onKey = (e: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }
    const c = cursor ?? (side === 'w' ? 'e2' : 'e7')
    if (e.key in step) {
      e.preventDefault()
      const k = side === 'w' ? 1 : -1, f = Math.min(7, Math.max(0, c.charCodeAt(0) - 97 + step[e.key][0] * k)), r = Math.min(8, Math.max(1, Number(c[1]) + step[e.key][1] * k))
      setCursor(cursor ? (('abcdefgh'[f] + r) as Square) : (c as Square))
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); press(cursor) } else if (e.key === 'Escape') setSel(null)
  }
  const at = cursor && chess.get(cursor)
  return (
    <div class={fill ? 'board fill' : 'board'} ref={box} data-fen={fen} style={fill ? undefined : { aspectRatio: String(1 / BoardScene.aspect(look)) }}>
      <canvas ref={cv} tabIndex={0} role="application" aria-label="Chess board. Arrow keys move the cursor, Enter picks up and puts down a piece."
        onPointerDown={down} onPointerMove={moveP} onPointerUp={up} onPointerCancel={() => { if (drag.current) scene.current?.release(drag.current.from); drag.current = null }}
        onKeyDown={onKey} onBlur={() => setCursor(null)} />
      <div class="sr" aria-live="polite">{cursor ? `${cursor} ${at ? (at.color === 'w' ? 'white ' : 'black ') + NAME[at.type] : 'empty'}` : ''}</div>
      {broken && <p class="notice">This browser could not start 3D graphics. Turn on hardware acceleration, or try another browser.</p>}
      {promo && <div class="promo" role="dialog" aria-label="Choose a piece">
        {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((t) => <button key={t} aria-label={NAME[t]} onClick={() => { const p = promo; setPromo(null); onMove?.(p.from + p.to + t) }}><Icon type={t} color={mover ?? 'w'} size={44} /></button>)}
        <button class="ghost" onClick={() => setPromo(null)}>Cancel</button>
      </div>}
    </div>
  )
}

const urls = new Map<string, string>()
export function Icon({ type, color, size = 20 }: { type: PieceSymbol; color: Color; size?: number }) {
  const p = PALETTES[useStore().settings.palette] ?? PALETTES.ember
  const k = type + color + p.name
  if (!urls.has(k)) urls.set(k, spriteCanvas(type, color, p).toDataURL())
  return <img src={urls.get(k)} width={size} height={size} alt="" class="icon" />
}

/** The same icon that floats on the board, for use in text. */
export function Glyph({ kind, size = 22 }: { kind: GlyphKind; size?: number }) {
  const p = PALETTES[useStore().settings.palette] ?? PALETTES.ember
  return <svg class="glyph" viewBox="0 0 11 11" width={size} height={size} aria-hidden="true" shape-rendering="crispEdges">{glyphCells(kind, p).map(([x, y, f]) => <rect key={x + '-' + y} x={x} y={y} width="1" height="1" fill={f} />)}</svg>
}
