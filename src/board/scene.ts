import { SPARKS, sparkColors } from './sparks'
import * as THREE from 'three'
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { spriteCanvas, spriteCells, N, outlineGeometry, pieceColors, pieceGeometry, voxels } from './pieces'
import { glyphCanvas, type GlyphKind } from './glyphs'
import type { Palette } from './palettes'

export interface Look { tilt: number; pixel: number; flat: boolean; effects: 0 | 1 | 2; coords: boolean; sparks?: string; fill?: boolean }
export type Tone = 'good' | 'bad' | 'info' | 'last' | 'select' | 'dot' | 'risk' | 'win' | 'cursor'
export interface Badge { square: string; kind: GlyphKind }
export interface Mark { square: string; tone: Tone }
export interface ArrowSpec { from: string; to: string; tone: 'good' | 'bad' | 'info' }

interface Piece { mesh: THREE.Mesh; type: PieceSymbol; color: Color; square: Square; shadow: THREE.Mesh }
interface Tween { t: number; dur: number; step: (k: number) => void; end?: () => void }

const X = (s: string) => s.charCodeAt(0) - 97 - 3.5
const Z = (s: string) => 3.5 - (Number(s[1]) - 1)
/** Rim around the tiles and whole texture, in texels. A tile is 16. */
const M = 3, T = 128 + 2 * M, SPAN = T / 16 + 0.05, FRONT = 0.5
/** How much height the view needs at an angle, with headroom for the tallest piece on the far rank. */
const tall = (el: number, flat: boolean) => (SPAN + FRONT) * Math.sin(el) + (flat ? 0 : 1.75 * Math.cos(el))
const FONT: Record<string, string> = {
  a: '010101111101101', b: '110101110101110', c: '011100100100011', d: '110101101101110', e: '111100110100111', f: '111100110100100', g: '011100101101011', h: '101101111101101',
  1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100110101010', 7: '111001010010010', 8: '010101010101010',
}

export class BoardScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.OrthographicCamera()
  private pieces: Piece[] = []
  private geo = new Map<string, THREE.BufferGeometry>()
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true })
  private ink = new THREE.MeshBasicMaterial({ side: THREE.BackSide })
  private iconMat = new Map<string, THREE.MeshBasicMaterial>()
  private marks = new THREE.Group()
  private arrows = new THREE.Group()
  private badges = new THREE.Group()
  private badgeMat = new Map<GlyphKind, THREE.MeshBasicMaterial>()
  private badgeList: Badge[] = []
  private board?: THREE.Group
  private boardMat?: THREE.ShaderMaterial
  private tweens: Tween[] = []
  private bits: { mesh: THREE.InstancedMesh; p: Float32Array; v: Float32Array; n: number; life: number }[] = []
  private waves: { x: number; z: number; t: number; power: number }[] = []
  private raf = 0
  private angle = 0.9
  private last = 0
  private shake = 0
  private fen = ''
  private size = { w: 0, h: 0 }
  private ray = new THREE.Raycaster()
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  private base = new THREE.Vector3()

  constructor(private canvas: HTMLCanvasElement, private pal: Palette, private look: Look, private side: Color) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    THREE.ColorManagement.enabled = false
    this.scene.add(this.marks, this.arrows, this.badges)
    this.rebuild()
  }

  configure(pal: Palette, look: Look, side: Color) {
    if (pal === this.pal && side === this.side && JSON.stringify(look) === JSON.stringify(this.look)) return
    this.pal = pal; this.look = look; this.side = side
    this.rebuild()
  }

  private rebuild() {
    this.geo.forEach((g) => g.dispose()); this.geo.clear()
    this.iconMat.forEach((m) => { m.map?.dispose(); m.dispose() }); this.iconMat.clear()
    this.badgeMat.forEach((m) => { m.map?.dispose(); m.dispose() }); this.badgeMat.clear()
    this.buildBoard()
    const f = this.fen; this.fen = ''
    if (f) this.setPosition(f)
    this.resize(this.size.w, this.size.h, true)
    const b = this.badgeList; this.badgeList = []; this.setBadges(b)
  }

  private buildBoard() {
    if (this.board) this.scene.remove(this.board)
    const g = new THREE.Group(), p = this.pal
    const c = document.createElement('canvas'); c.width = c.height = T
    const x = c.getContext('2d')!
    x.fillStyle = p.rim; x.fillRect(0, 0, T, T)
    x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(M - 1, M - 1, 130, 130)
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const light = (r + f) % 2 === 0, X0 = M + f * 16, Y0 = M + r * 16
      x.fillStyle = light ? p.light : p.dark; x.fillRect(X0, Y0, 16, 16)
      x.fillStyle = light ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.10)'; x.fillRect(X0, Y0, 16, 1); x.fillRect(X0, Y0, 1, 16)
      x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(X0, Y0 + 15, 16, 1); x.fillRect(X0 + 15, Y0, 1, 16)
      // Sparse deterministic speckle keeps the tiles from looking flat.
      x.fillStyle = light ? 'rgba(0,0,0,.05)' : 'rgba(0,0,0,.10)'
      for (let i = 0; i < 9; i++) { const h = (r * 73 + f * 151 + i * 97) * 2654435761 >>> 0; x.fillRect(X0 + 2 + (h % 12), Y0 + 2 + ((h >>> 8) % 12), 1, 1) }
    }
    if (this.look.coords) {
      // Numbers sit in the corner of the edge tiles, so the board itself can use the full width. Letters go on the front edge.
      const w = this.side === 'w'
      const glyph = (ch: string, f: number, r: number) => {
        x.fillStyle = (r + f) % 2 === 0 ? p.dark : p.light
        const X0 = M + f * 16, Y0 = M + r * 16;
        [...FONT[ch]].forEach((b, i) => {
          if (b !== '1') return
          const dx = 1 + (i % 3), dy = 1 + Math.floor(i / 3)
          w ? x.fillRect(X0 + dx, Y0 + dy, 1, 1) : x.fillRect(X0 + 15 - dx, Y0 + 15 - dy, 1, 1)
        })
      }
      for (let i = 0; i < 8; i++) { glyph(String(8 - i), w ? 0 : 7, i) }
    }
    const tex = new THREE.CanvasTexture(c)
    tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false
    this.boardMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, waves: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, hot: { value: new THREE.Color(p.hot) } },
      vertexShader: 'varying vec2 u; varying vec2 w; void main(){ u=uv; w=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `
        uniform sampler2D map; uniform vec4 waves[4]; uniform vec3 hot; varying vec2 u; varying vec2 w;
        float bayer(vec2 p){ p=mod(floor(p),4.); float x=p.x,y=p.y; float a=mod(x,2.),b=mod(y,2.),c=floor(x/2.),d=floor(y/2.);
          return (4.*mod(2.*a+3.*b,4.)+mod(2.*c+3.*d,4.)+.5)/16.; }
        void main(){
          vec3 c=texture2D(map,u).rgb; vec2 q=floor(u*${T}.); vec2 pos=(q+.5)/16.-${T / 32}; float e=0.;
          for(int i=0;i<4;i++){ vec4 k=waves[i]; if(k.w<=0.) continue; float d=distance(pos,vec2(k.x,-k.y)); float r=k.z*9.;
            e=max(e,k.w*(1.-k.z)*smoothstep(1.3,0.,abs(d-r))); }
          gl_FragColor=vec4(e>bayer(q)? mix(hot,vec3(1.),step(.75,e)) : c,1.);
        }`,
    })
    const W = T / 16
    const top = new THREE.Mesh(new THREE.PlaneGeometry(W, W), this.boardMat)
    top.rotation.x = -Math.PI / 2
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(W, 0.55, W + FRONT), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.rim).multiplyScalar(0.6) }))
    const front = this.side === 'w' ? 1 : -1
    skirt.position.set(0, -0.285, (front * FRONT) / 2)
    const lip = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, W + FRONT), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.hot).multiplyScalar(0.75) }))
    lip.position.set(0, -0.3, (front * FRONT) / 2); lip.scale.set(1.006, 1, 1.006)
    const e = document.createElement('canvas'); e.width = T; e.height = 8
    const y = e.getContext('2d')!
    y.fillStyle = p.rim; y.fillRect(0, 0, T, 8); y.fillStyle = p.ink
    if (this.look.coords) for (let i = 0; i < 8; i++) [...FONT['abcdefgh'[this.side === 'w' ? i : 7 - i]]].forEach((b, j) => { if (b === '1') y.fillRect(M + i * 16 + 7 + (j % 3), 1 + Math.floor(j / 3), 1, 1) })
    const et = new THREE.CanvasTexture(e); et.magFilter = et.minFilter = THREE.NearestFilter; et.generateMipmaps = false
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(W, FRONT), new THREE.MeshBasicMaterial({ map: et }))
    edge.rotation.set(-Math.PI / 2, 0, this.side === 'w' ? 0 : Math.PI); edge.position.z = front * (W / 2 + FRONT / 2)
    g.add(top, skirt, lip, edge)
    this.board = g
    this.scene.add(g)
  }

  private make(type: PieceSymbol, color: Color, square: Square): Piece {
    const k = type + color
    let mesh: THREE.Mesh
    if (this.look.flat) {
      let m = this.iconMat.get(k)
      if (!m) {
        const t = new THREE.CanvasTexture(spriteCanvas(type, color, this.pal))
        t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false
        m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, depthTest: false, transparent: true }); this.iconMat.set(k, m)
      }
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(18 / 16, 18 / 16), m); mesh.renderOrder = 3
      mesh.rotation.set(-Math.PI / 2, 0, this.side === 'w' ? 0 : Math.PI)
    } else {
      let g = this.geo.get(k)
      if (!g) this.geo.set(k, (g = pieceGeometry(type, color, this.pal)))
      mesh = new THREE.Mesh(g, this.mat)
      let o = this.geo.get(type + 'o')
      if (!o) this.geo.set(type + 'o', (o = outlineGeometry(type)))
      this.ink.color.set(this.pal.bg).multiplyScalar(0.6)
      mesh.add(new THREE.Mesh(o, this.ink))
      if (this.side === 'b') mesh.rotation.y = Math.PI
      // The horse's head is a side view, so tip it up slightly to face the camera.
      if (type === 'n') mesh.rotation.x = this.side === 'w' ? -0.3 : 0.3
    }
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.43, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: this.look.flat ? 0 : 0.32, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    shadow.renderOrder = 2
    const p: Piece = { mesh, type, color, square, shadow }
    this.place(p, square)
    this.scene.add(mesh, shadow)
    return p
  }
  private place(p: Piece, s: string) { this.put(p, X(s), 0, Z(s)) }
  private put(p: Piece, x: number, y: number, z: number) {
    p.mesh.position.set(x, y + (this.look.flat ? 0.05 : 0.01), z)
    // Seen from above, a hop reads as the piece growing toward you.
    if (this.look.flat) { p.mesh.scale.setScalar(1 + y * 0.45); p.mesh.renderOrder = y > 0.02 ? 6 : 3 }
    p.shadow.position.set(x + 0.06, 0.02, z + (this.side === 'w' ? 0.05 : -0.05))
  }
  private drop(p: Piece) { this.scene.remove(p.mesh, p.shadow); this.pieces = this.pieces.filter((q) => q !== p) }

  /** Shows a position. When `move` explains the change it is animated, otherwise pieces are just set. */
  setPosition(fen: string, move?: { from: string; to: string }) {
    if (fen === this.fen) return
    this.finishTweens()
    this.fen = fen
    const want = new Map<Square, { type: PieceSymbol; color: Color }>()
    for (const row of new Chess(fen, { skipValidation: true }).board()) for (const p of row) if (p) want.set(p.square, p)
    if (move && this.look.effects > 0) {
      const mover = this.pieces.find((p) => p.square === move.from)
      if (mover) {
        const hit = this.pieces.find((p) => p !== mover && p.color !== mover.color && (p.square === move.to || (!want.has(p.square))))
        mover.square = move.to as Square
        const rook = mover.type === 'k' && Math.abs(X(move.from) - X(move.to)) === 2
          ? this.pieces.find((p) => p.type === 'r' && p.color === mover.color && p.square === (move.to[0] === 'g' ? 'h' : 'a') + move.to[1]) : undefined
        const hopTo = (p: Piece, to: string, delay: number, end?: () => void) => {
          const x0 = p.mesh.position.x, z0 = p.mesh.position.z, x1 = X(to), z1 = Z(to)
          const lift = p.type === 'n' || rook ? 0.9 : 0.32
          this.tweens.push({ t: -delay, dur: 0.24, step: (k) => { const e = k * k * (3 - 2 * k); this.put(p, x0 + (x1 - x0) * e, Math.sin(Math.PI * k) * lift, z0 + (z1 - z0) * e) }, end })
        }
        hopTo(mover, move.to, 0, () => {
          if (hit) { this.explode(hit); this.drop(hit) } else this.wave(X(move.to), Z(move.to), 0.45)
          this.sync(want)
        })
        if (rook) { const to = (move.to[0] === 'g' ? 'f' : 'd') + move.to[1]; rook.square = to as Square; hopTo(rook, to, 0.08) }
        this.kick(); return
      }
    }
    this.sync(want); this.kick()
  }

  private sync(want: Map<Square, { type: PieceSymbol; color: Color }>) {
    for (const p of [...this.pieces]) {
      const w = want.get(p.square)
      if (w && w.type === p.type && w.color === p.color && this.pieces.find((q) => q.square === p.square) === p) this.place(p, p.square)
      else this.drop(p)
    }
    for (const [s, w] of want) if (!this.pieces.some((p) => p.square === s)) this.pieces.push(this.make(w.type, w.color, s))
  }
  private finishTweens() { const t = this.tweens; this.tweens = []; for (const x of t) { x.step(1); x.end?.() } }

  /** Turns a captured piece into a shower of its own voxels. */
  private explode(p: Piece) {
    const lvl = this.look.effects
    if (!lvl) return
    const flat = this.look.flat, turn = this.side === 'w' ? 1 : -1, cells = flat ? spriteCells(p.type, p.color, this.pal) : []
    const all: [string, number][] = flat ? cells.flatMap(([x, y], i) => [[`${(x - 7.5) * 1.25 * turn},0,${(y - 7.5) * 1.25 * turn}`, i] as [string, number]]) : [...voxels(p.type)], keep = lvl === 2 ? 420 : 150, n = Math.min(keep, all.length)
    const cols = pieceColors(this.pal, p.color), sparks = sparkColors(this.look.sparks, this.pal), share = SPARKS[this.look.sparks ?? '']?.colors ? 0.75 : 0.22
    const S = (flat ? 1 : lvl === 2 ? 1.7 : 2) / 16
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(S, S, S), new THREE.MeshBasicMaterial(), n)
    const P = new Float32Array(n * 3), V = new Float32Array(n * 3), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [k, slot] = all[Math.floor((i * all.length) / n)], [x, y, z] = k.split(',').map(Number)
      P.set([p.mesh.position.x + x / N, y / N + 0.05, p.mesh.position.z + z / N], i * 3)
      const a = Math.atan2(z + 0.5, x + 0.5) + (Math.random() - 0.5), s = 1.2 + Math.random() * 3.2
      V.set([Math.cos(a) * s, 2 + Math.random() * 5, Math.sin(a) * s], i * 3)
      mesh.setColorAt(i, Math.random() < share ? c.set(sparks[i % sparks.length]) : flat ? c.set(cells[slot][2]) : cols[slot])
    }
    mesh.frustumCulled = false; mesh.renderOrder = 8
    this.scene.add(mesh)
    this.bits.push({ mesh, p: P, v: V, n, life: 1.25 })
    this.wave(p.mesh.position.x, p.mesh.position.z, 1)
    if (lvl === 2) this.shake = 0.16
  }
  wave(x: number, z: number, power: number) {
    if (!this.look.effects) return
    this.waves.push({ x, z, t: 0, power }); if (this.waves.length > 4) this.waves.shift(); this.kick()
  }
  /** Celebration burst on a square. */
  blast(square: string) {
    const p = this.pieces.find((q) => q.square === square)
    if (p) this.explode(p)
    this.wave(X(square), Z(square), 1.2)
  }

  setMarks(list: Mark[]) {
    this.marks.clear()
    const col = (t: Tone) => t === 'good' || t === 'win' ? this.pal.good : t === 'bad' || t === 'risk' ? this.pal.bad : t === 'info' || t === 'select' ? this.pal.info : t === 'cursor' ? this.pal.ink : this.pal.hot
    list.forEach((m, i) => {
      const dot = m.tone === 'dot' || m.tone === 'risk' || m.tone === 'win', ring = m.tone === 'cursor'
      const occupied = this.pieces.some((p) => p.square === m.square)
      const mk = (w: number, h: number, dx = 0, dz = 0, o = 0.62, turn = 0) => {
        const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col(m.tone), transparent: true, opacity: o, depthWrite: false }))
        q.rotation.set(-Math.PI / 2, 0, turn); q.position.set(X(m.square) + dx, 0.012 + i * 0.0002, Z(m.square) + dz); q.renderOrder = 1
        this.marks.add(q)
      }
      // Shape as well as color: a cross loses the piece, a diamond wins something, a square is fine.
      if (m.tone === 'risk' && !occupied) { mk(0.62, 0.15, 0, 0, 0.95, Math.PI / 4); mk(0.62, 0.15, 0, 0, 0.95, -Math.PI / 4) }
      else if (m.tone === 'win' && !occupied) mk(0.4, 0.4, 0, 0, 0.95, Math.PI / 4)
      else if (dot && !occupied) mk(5 / 16, 5 / 16, 0, 0, 0.9)
      else if (dot || ring) for (const s of [-1, 1]) { mk(1, 2 / 16, 0, s * 7 / 16, 0.95); mk(2 / 16, 12 / 16, s * 7 / 16, 0, 0.95) }
      else mk(1, 1, 0, 0, m.tone === 'last' ? 0.38 : 0.62)
    })
    this.kick()
  }

  /** Small icons that float beside a piece: move grades, pieces in danger, pieces to win. */
  setBadges(list: Badge[]) {
    if (JSON.stringify(list) === JSON.stringify(this.badgeList)) return
    const old = new Set(this.badgeList.map((b) => b.square + b.kind))
    this.badgeList = list
    this.badges.clear()
    const right = this.side === 'w' ? 1 : -1, el = this.look.flat ? Math.PI / 2 : this.angle
    for (const b of list) {
      let m = this.badgeMat.get(b.kind)
      if (!m) {
        const t = new THREE.CanvasTexture(glyphCanvas(b.kind, this.pal))
        t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false
        m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, depthTest: false, transparent: true }); this.badgeMat.set(b.kind, m)
      }
      const q = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), m)
      q.position.set(X(b.square) + 0.32 * right, this.look.flat ? 0.2 : 0.62, Z(b.square) - (this.look.flat ? 0.32 : 0.1) * right)
      q.rotation.order = 'YXZ'; q.rotation.set(-el, this.side === 'w' ? 0 : Math.PI, 0)
      q.renderOrder = 10
      this.badges.add(q)
      if (this.look.effects && !old.has(b.square + b.kind)) { q.scale.setScalar(0.01); this.tweens.push({ t: 0, dur: 0.3, step: (k) => q.scale.setScalar(Math.max(0.01, k < 0.7 ? (k / 0.7) * 1.35 : 1.35 - ((k - 0.7) / 0.3) * 0.35)) }) }
    }
    this.kick()
  }

  setArrows(list: ArrowSpec[]) {
    this.arrows.clear()
    for (const a of list) {
      const x0 = X(a.from), z0 = Z(a.from), x1 = X(a.to), z1 = Z(a.to), len = Math.hypot(x1 - x0, z1 - z0)
      if (!len) continue
      // A trail of chunky pixels that ends in a stepped head.
      const m = new THREE.MeshBasicMaterial({ color: this.pal[a.tone], depthTest: false, transparent: true, opacity: 0.92 })
      const ux = (x1 - x0) / len, uz = (z1 - z0) / len
      const box = (d: number, w: number, l: number) => {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(l, w), m)
        b.rotation.set(-Math.PI / 2, 0, -Math.atan2(uz, ux)); b.position.set(x0 + ux * d, 0.06, z0 + uz * d); b.renderOrder = 5
        this.arrows.add(b)
      }
      for (let d = 0.35; d < len - 0.5; d += 0.25) box(d, 0.15, 0.17)
      for (let i = 0; i < 5; i++) box(len - 0.42 + i * 0.09, 0.56 - i * 0.12, 0.092)
    }
    this.kick()
  }

  /** Lifts a piece to follow the pointer while dragging. */
  drag(square: string, cx: number, cy: number) {
    const p = this.pieces.find((q) => q.square === square), h = this.hit(cx, cy)
    if (p && h) { this.put(p, h.x, 0.45, h.z); this.kick() }
  }
  release(square: string) { const p = this.pieces.find((q) => q.square === square); if (p) { this.place(p, square); this.kick() } }

  private aim(cx: number, cy: number) {
    const r = this.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.cam)
  }
  private hit(cx: number, cy: number) { this.aim(cx, cy); return this.ray.ray.intersectPlane(this.plane, new THREE.Vector3()) }
  /** What is under the pointer: the tile, and the piece standing in front of it, if any. */
  pick(cx: number, cy: number): { tile: Square | null; piece: Square | null } {
    const v = this.hit(cx, cy)
    const f = v ? Math.floor(v.x + 4) : -1, r = v ? Math.floor(4 - v.z) : -1
    const hitPiece = this.ray.intersectObjects(this.pieces.map((p) => p.mesh), false)[0]
    return {
      tile: f >= 0 && f < 8 && r >= 0 && r < 8 ? (('abcdefgh'[f] + (r + 1)) as Square) : null,
      piece: hitPiece ? this.pieces.find((p) => p.mesh === hitPiece.object)!.square : null,
    }
  }

  resize(w: number, h: number, force = false) {
    if (!w || !h || (!force && w === this.size.w && h === this.size.h)) return
    this.size = { w, h }
    this.renderer.setPixelRatio(1)
    // The 2D board is already pixel art, so it is drawn at full sharpness to keep its pixels even.
    const px = this.look.flat ? 1 / Math.min(3, globalThis.devicePixelRatio || 1) : this.look.pixel
    this.renderer.setSize(Math.max(80, Math.round(w / px)), Math.max(80, Math.round(h / px)), false)
    this.angle = this.fitAngle(w, h)
    const el = this.look.flat ? Math.PI / 2 : this.angle
    const s = this.side === 'w' ? 1 : -1
    this.base.set(0, Math.sin(el) * 20, Math.cos(el) * 20 * s)
    this.cam.up.set(0, this.look.flat ? 0 : 1, this.look.flat ? -s : 0)
    this.cam.position.copy(this.base); this.cam.lookAt(0, 0, 0)
    // Fit the tilted board plus headroom for the tallest piece on the far rank.
    const up = this.look.flat ? 0 : 1.3 * Math.cos(el), needH = tall(el, this.look.flat), needW = SPAN + 0.05
    const k = Math.max(needW / w, needH / h)
    this.cam.left = (-w * k) / 2; this.cam.right = (w * k) / 2
    const mid = (up - 0.42 * Math.cos(el) - FRONT * Math.sin(el)) / 2
    this.cam.top = mid + (h * k) / 2; this.cam.bottom = mid - (h * k) / 2
    this.cam.near = 0.1; this.cam.far = 60
    this.cam.updateProjectionMatrix()
    this.kick()
  }
  /** In a game the view leans back or stands up a little so the board is as large as the space allows. */
  private fitAngle(w: number, h: number) {
    const own = (this.look.tilt * Math.PI) / 180
    if (!this.look.fill) return own
    for (let d = Math.max(this.look.tilt, 62); d > 42; d--) if ((tall((d * Math.PI) / 180, false) / (SPAN + 0.05)) * w <= h) return (d * Math.PI) / 180
    return (42 * Math.PI) / 180
  }
  /** Height over width that fits the board exactly at the current tilt. */
  static aspect(l: Look) { const e = l.flat ? Math.PI / 2 : (l.tilt * Math.PI) / 180; return tall(e, l.flat) / (SPAN + 0.05) }

  private kick() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame) } }
  private frame = (now: number) => {
    this.raf = 0
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now
    for (const t of [...this.tweens]) {
      t.t += dt
      if (t.t < 0) continue
      t.step(Math.min(1, t.t / t.dur))
      if (t.t >= t.dur) { this.tweens = this.tweens.filter((x) => x !== t); t.end?.() }
    }
    const m4 = new THREE.Matrix4()
    for (const b of [...this.bits]) {
      b.life -= dt
      if (b.life <= 0) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.dispose(); this.bits = this.bits.filter((x) => x !== b); continue }
      const k = Math.min(1, b.life * 1.6)
      for (let i = 0; i < b.n; i++) {
        const j = i * 3
        b.v[j + 1] -= 14 * dt
        for (let a = 0; a < 3; a++) b.p[j + a] += b.v[j + a] * dt
        if (b.p[j + 1] < 0.05 && Math.abs(b.p[j]) < 4.6 && Math.abs(b.p[j + 2]) < 4.6) { b.p[j + 1] = 0.05; b.v[j + 1] *= -0.42; b.v[j] *= 0.7; b.v[j + 2] *= 0.7 }
        m4.makeScale(k, k, k).setPosition(b.p[j], b.p[j + 1], b.p[j + 2])
        b.mesh.setMatrixAt(i, m4)
      }
      b.mesh.instanceMatrix.needsUpdate = true
    }
    const u = this.boardMat!.uniforms.waves.value as THREE.Vector4[]
    for (const w of this.waves) w.t += dt * 1.5
    this.waves = this.waves.filter((w) => w.t < 1)
    u.forEach((v, i) => { const w = this.waves[i]; w ? v.set(w.x, w.z, w.t, w.power) : v.set(0, 0, 0, 0) })
    this.shake = Math.max(0, this.shake - dt * 0.7)
    this.cam.position.copy(this.base).add(new THREE.Vector3((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake, 0))
    this.renderer.render(this.scene, this.cam)
    if (this.tweens.length || this.bits.length || this.waves.length || this.shake > 0) { this.last = now; this.raf = requestAnimationFrame(this.frame) }
  }
  dispose() { cancelAnimationFrame(this.raf); this.renderer.dispose() }
}
