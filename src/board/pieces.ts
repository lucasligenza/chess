import * as THREE from 'three'
import type { Color, PieceSymbol } from 'chess.js'
import type { Palette } from './palettes'

/** N voxels make one board square. Color slots: 1 body, 2 trim, 3 shade, 4 ink. */
export const N = 20
type Vox = Map<string, number>
const put = (v: Vox, x: number, y: number, z: number, c: number) => v.set(`${x},${y},${z}`, c)

function disc(v: Vox, y: number, r: number, c: number) {
  const n = Math.ceil(r)
  for (let x = -n; x < n; x++) for (let z = -n; z < n; z++) if ((x + 0.5) ** 2 + (z + 0.5) ** 2 <= r * r) put(v, x, y, z, c)
}
/** Stacks discs bottom to top, like turning a piece on a lathe. A negative radius means trim color. */
function lathe(rs: number[]): Vox {
  const v: Vox = new Map()
  rs.forEach((r, y) => disc(v, y, Math.abs(r), r < 0 ? 2 : 1))
  return v
}
const FOOT = [8, 8, -7.4, 6.2]

const HORSE = [
  '........XX..XX...',
  '........XXXXXX...',
  '.......XXXXXXTT..',
  '......XXXXXXXTTT.',
  '....XXXKKXXXXXTT.',
  '..XXXXXKKXXXXXTTT',
  'XXXXXXXXXXXXXXXTT',
  'XXXXXXXXXXXXXXXTT',
  'KXXXXXXXXXXXXXXTT',
  'XXXXXXXX.XXXXXXTT',
  'XKKXXX...XXXXXXTT',
  'XXXXX....XXXXXXTT',
  '.XX......XXXXXXTT',
  '........XXXXXXXTT',
  '........XXXXXXXTT',
  '.......XXXXXXXXT.',
  '......XXXXXXXXXT.',
  '.....XXXXXXXXXXT.',
  '....XXXXXXXXXXX..',
]

function build(t: PieceSymbol): Vox {
  if (t === 'p') return lathe([7, 7, -6.4, 5, 3.8, 3.2, 3, 3, -5, 3.4, 4.4, 5, 5.3, 5.3, 5, 4.4, 3])
  if (t === 'r') {
    const v = lathe([...FOOT, 5.2, 4.9, 4.9, 4.9, 4.9, 4.9, 4.9, 4.9, 5.2, -6.4, 7.2, 7.2])
    for (let y = 16; y < 20; y++) for (let x = -8; x < 8; x++) for (let z = -8; z < 8; z++) {
      const d = Math.hypot(x + 0.5, z + 0.5), k = Math.floor((Math.atan2(x + 0.5, z + 0.5) * 6) / Math.PI + 0.5)
      if (d <= 7.2 && d > 4.6 && (k & 1) === 0) put(v, x, y, z, 1)
    }
    disc(v, 15, 4.6, 3)
    return v
  }
  if (t === 'b') {
    const v = lathe([...FOOT, 4.6, 3.6, 3.1, 3, 3, 3, -5.4, -4.6, 3.6, 4.8, 5.6, 6, 6, 5.8, 5.3, 4.6, 3.8, 2.8, -2.2, -2.2, -1.5])
    // The mitre's slash, painted rather than cut so it survives at low resolution.
    for (const k of v.keys()) { const [x, y] = k.split(',').map(Number); if (y >= 14 && y <= 20 && (x === y - 17 || x === y - 16)) v.set(k, 4) }
    return v
  }
  if (t === 'q') {
    const v = lathe([...FOOT, 5, 4.1, 3.5, 3.2, 3.2, 3.2, 3.4, -5.6, -4.8, 4, 4.8, 5.6, 6.4, 7, 7.2])
    disc(v, 18, 5, 3)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8, x = Math.round(Math.sin(a) * 6 - 0.5), z = Math.round(Math.cos(a) * 6 - 0.5)
      for (let y = 19; y < 23; y++) for (const dx of [0, 1]) for (const dz of [0, 1]) put(v, x + dx - (x > 0 ? 1 : 0), y, z + dz - (z > 0 ? 1 : 0), y > 20 ? 2 : 1)
    }
    ;[3.4, 3.8, 3.4, 2.4].forEach((r, i) => disc(v, 19 + i, r, 2))
    return v
  }
  if (t === 'k') {
    const v = lathe([...FOOT, 5, 4.2, 3.7, 3.4, 3.4, 3.4, 3.6, -5.8, -5, 4.2, 5, 5.8, 6.5, 7, 7, 6.4])
    disc(v, 20, 5, 3); disc(v, 21, 3, 2)
    for (let y = 21; y < 37; y++) for (const x of [-2, -1, 0, 1]) for (const z of [-1, 0]) put(v, x, y, z, 2)
    for (const y of [28, 29, 30, 31]) for (let x = -6; x < 6; x++) for (const z of [-1, 0]) put(v, x, y, z, 2)
    return v
  }
  // The knight's profile is inflated, so its neck and cheek come out round instead of flat.
  const v = lathe([...FOOT, 5])
  const H = HORSE.length, on = (i: number, j: number) => j >= H || (!!HORSE[j]?.[i] && HORSE[j][i] !== '.')
  HORSE.forEach((row, j) => [...row].forEach((ch, i) => {
    if (ch === '.') return
    let d = 9
    for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (!on(i + a, j + b)) d = Math.min(d, Math.hypot(a, b))
    const thick = Math.max(1, Math.round(Math.min(3.6, Math.sqrt(d) * 1.7) * (j < 2 ? 0.7 : 1)))
    for (let z = -thick; z < thick; z++) put(v, i - 8, H - 1 - j + 4, z, ch === 'T' ? 2 : ch === 'K' && z >= thick - 1 ? 4 : 1)
  }))
  return v
}

const FACES = [
  { d: [1, 0, 0], q: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { d: [-1, 0, 0], q: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { d: [0, 1, 0], q: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { d: [0, 0, 1], q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { d: [0, 0, -1], q: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
]

const voxCache = new Map<PieceSymbol, Vox>()
export const voxels = (t: PieceSymbol) => { let v = voxCache.get(t); if (!v) voxCache.set(t, (v = build(t))); return v }

export function pieceColors(p: Palette, c: Color) {
  const body = new THREE.Color(c === 'w' ? p.white : p.black), trim = new THREE.Color(c === 'w' ? p.whiteTrim : p.blackTrim)
  const shade = body.clone().multiplyScalar(c === 'w' ? 0.7 : 0.8)
  return [body, body, trim, shade, new THREE.Color(c === 'w' ? '#2a1418' : p.white)]
}

/** A slightly swollen copy drawn inside out, which reads as a dark pixel outline. */
export function outlineGeometry(t: PieceSymbol): THREE.BufferGeometry {
  const v = voxels(t), pos: number[] = [], idx: number[] = [], S = 1 / N, o = 0.8
  for (const k of v.keys()) {
    const [x, y, z] = k.split(',').map(Number)
    for (const f of FACES) {
      if (v.has(`${x + f.d[0]},${y + f.d[1]},${z + f.d[2]}`)) continue
      const n = pos.length / 3
      for (const q of f.q) pos.push((x + q[0] + (q[0] ? o : -o)) * S, Math.max(0, (y + q[1] + (q[1] ? o : -o)) * S * TALL), (z + q[2] + (q[2] ? o : -o)) * S)
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
  return g
}
/** Pieces are squashed a little so back ranks stay readable at a tilt. */
const TALL = 0.88

const LIGHT = [-0.52, 0.66, 0.54]
/** Brightness from a softened surface normal, snapped to a few bands so it stays pixel art. */
function shadeOf(v: Vox, x: number, y: number, z: number) {
  let a = 0, b = 0, c = 0
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (!v.has(`${x + i},${y + j},${z + k}`)) { a += i; b += j; c += k }
  const l = Math.hypot(a, b, c) || 1
  const d = (a * LIGHT[0] + b * LIGHT[1] + c * LIGHT[2]) / l
  return Math.round(((d + 1) / 2) * 6) / 6
}

export function pieceGeometry(t: PieceSymbol, c: Color, pal: Palette): THREE.BufferGeometry {
  const v = voxels(t), cols = pieceColors(pal, c), tint = new THREE.Color(pal.hot), out = new THREE.Color()
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const S = 1 / N
  for (const [k, slot] of v) {
    const [x, y, z] = k.split(',').map(Number)
    let lit = -1
    for (const f of FACES) {
      if (v.has(`${x + f.d[0]},${y + f.d[1]},${z + f.d[2]}`)) continue
      if (lit < 0) lit = shadeOf(v, x, y, z)
      const n = pos.length / 3, face = f.d[1] ? 1.06 : 0.97
      // White falls into warm shadow, dark pieces rise into a colored highlight.
      if (slot === 4) out.copy(cols[4])
      else if (c === 'w') out.copy(cols[slot]).multiplyScalar(Math.min(1, 0.52 + lit * 0.6) * face)
      else out.copy(cols[slot]).multiplyScalar(slot === 2 ? 0.55 + lit * 0.6 : 0.75 + lit * 1.25).lerp(tint, slot === 2 ? 0 : Math.max(0, lit - 0.55) * 0.35).multiplyScalar(face)
      for (const q of f.q) { pos.push((x + q[0]) * S, (y + q[1]) * S * TALL, (z + q[2]) * S); col.push(out.r, out.g, out.b) }
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

/** Flat 16x16 icons, used for the top-down view and in the interface. */
export const ICONS: Record<PieceSymbol, string[]> = {
  p: ['', '', '', '      XXXX', '     XXXXXX', '     XXXXXX', '     XXXXXX', '      XXXX', '    XXXXXXXX', '      XXXX', '      XXXX', '     XXXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '   XXXXXXXXXX', ''],
  r: ['', '', '   XXX XX XXX', '   XXX XX XXX', '   XXXXXXXXXX', '    XXXXXXXX', '     XXXXXX', '     XXXXXX', '     XXXXXX', '     XXXXXX', '     XXXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', ''],
  n: ['', '      X  X', '     XXXXXX', '    XXXXXXXX', '   XX XXXXXXX', '  XXXXXXXXXXX', '  XXXXXXXXXXXX', '  XX  XXXXXXXX', '     XXXXXXXX', '    XXXXXXXXX', '    XXXXXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', ''],
  b: ['', '       XX', '       XX', '      XXXX', '     XXX XX', '    XXX XXXX', '    XX XXXXX', '    XXXXXXXX', '     XXXXXX', '    XXXXXXXX', '      XXXX', '      XXXX', '    XXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', ''],
  q: ['', '       XX', '  X    XX    X', '  X  X XX X  X', '  XX X XX X XX', '  XXXXXXXXXXXX', '   XXXXXXXXXX', '   XXXXXXXXXX', '    XXXXXXXX', '     XXXXXX', '     XXXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', ''],
  k: ['       XX', '     XXXXXX', '     XXXXXX', '       XX', '   XXX XX XXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', '   XXXXXXXXXX', '    XXXXXXXX', '     XXXXXX', '    XXXXXXXX', '   XXXXXXXXXX', '  XXXXXXXXXXXX', '  XXXXXXXXXXXX', ''],
}

/** Rows that carry the trim color: the collar and base ring of each piece, and the tips of the crowns. */
const TRIM: Record<PieceSymbol, number[]> = { p: [8, 13], r: [4, 12], n: [12], b: [1, 9, 13], q: [1, 2, 9, 13], k: [0, 1, 2, 3, 9, 13] }
const hex = (c: THREE.Color) => '#' + c.getHexString(THREE.LinearSRGBColorSpace)
/** The same silhouettes with light from the left, a shaded right side and a dark outline, for the 2D board. */
export function spriteCells(t: PieceSymbol, c: Color, pal: Palette): [number, number, string][] {
  const [body, , trim] = pieceColors(pal, c), on = (x: number, y: number) => ICONS[t][y]?.[x] === 'X', out: [number, number, string][] = []
  const mix = (a: THREE.Color, to: string, k: number) => hex(a.clone().lerp(new THREE.Color(to), k))
  const lite = c === 'w' ? mix(body, '#ffffff', 0.6) : mix(body, pal.hot, 0.34), dark = mix(body, '#000000', c === 'w' ? 0.24 : 0.35), base = c === 'w' ? hex(body) : mix(body, '#ffffff', 0.08)
  const edge = c === 'w' ? '#2a1418' : mix(body, '#ffffff', 0.72)
  for (let y = -1; y < 17; y++) for (let x = -1; x < 17; x++) {
    if (on(x, y)) out.push([x, y, TRIM[t].includes(y) ? (on(x + 2, y) ? hex(trim) : mix(trim, '#000000', 0.28)) : !on(x - 1, y) || !on(x - 2, y) ? lite : !on(x + 1, y) || !on(x + 2, y) ? dark : base])
    else if (on(x + 1, y) || on(x - 1, y) || on(x, y + 1) || on(x, y - 1)) out.push([x, y, edge])
  }
  return out
}
export function spriteCanvas(t: PieceSymbol, c: Color, pal: Palette) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 18
  const g = cv.getContext('2d')!
  for (const [x, y, f] of spriteCells(t, c, pal)) { g.fillStyle = f; g.fillRect(x + 1, y + 1, 1, 1) }
  return cv
}
