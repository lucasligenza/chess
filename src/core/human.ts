import type * as Ort from 'onnxruntime-web'
import { Chess } from 'chess.js'
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { uciOf } from './tactics'

/** Maia-3 predicts the move a person of a given rating would play. It never searches: it is the "human" half of the trainer. */
export const MAIA_LOW = 600, MAIA_HIGH = 2600
// The model is an ONNX file. The .wasm ending is only there because some hosts refuse to serve unknown file types.
const SIZE = { 'maia3-5m.onnx.wasm': 10755531, 'ort.wasm': 14848852 }
export type Load = { on: boolean; done: number; total: number; failed?: boolean }
let load: Load = { on: false, done: 0, total: SIZE['maia3-5m.onnx.wasm'] + SIZE['ort.wasm'] }
const subs = new Set<() => void>()
export const humanStatus = () => load
export const onHuman = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
const set = (l: Partial<Load>) => { load = { ...load, ...l }; subs.forEach((f) => f()) }

async function grab(f: keyof typeof SIZE) {
  const r = await fetch(f === 'ort.wasm' ? wasmUrl : new URL('maia/' + f, document.baseURI).href)
  if (!r.ok || !r.body) throw new Error('not available')
  const out = new Uint8Array(SIZE[f]), rd = r.body.getReader()
  let at = 0
  for (;;) { const c = await rd.read(); if (c.done) break; if (at + c.value.length > out.length) throw new Error('unexpected size'); out.set(c.value, at); at += c.value.length; set({ done: load.done + c.value.length }) }
  if (at !== out.length) throw new Error('incomplete')
  return out
}

let ort: typeof Ort
let session: Promise<Ort.InferenceSession> | null = null
/** Lets scripts and tests hand in a ready session instead of downloading one. */
export const useSession = (o: typeof Ort, s: Ort.InferenceSession) => { ort = o; session = Promise.resolve(s) }
export function loadHuman() {
  return (session ??= (async () => {
    set({ on: true, done: 0, failed: false })
    const [lib, wasm, model] = await Promise.all([import('onnxruntime-web/wasm'), grab('ort.wasm'), grab('maia3-5m.onnx.wasm')])
    ort = lib
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm.buffer as ArrayBuffer
    const s = await ort.InferenceSession.create(model, { graphOptimizationLevel: 'basic', executionProviders: ['wasm'] })
    set({ on: false }); return s
  })().catch((e) => { session = null; set({ on: false, failed: true }); throw e }))
}
export const humanReady = () => !!session && !load.on && !load.failed

/** Board seen from the side to move, one plane per piece kind, mine first. */
export function encode(c: Chess) {
  const t = new Float32Array(64 * 12), flip = c.turn() === 'b'
  for (const row of c.board()) for (const p of row) if (p) {
    const r = Number(p.square[1]) - 1, i = (flip ? 7 - r : r) * 8 + p.square.charCodeAt(0) - 97
    t[i * 12 + 'pnbrqk'.indexOf(p.type) + (p.color === c.turn() ? 0 : 6)] = 1
  }
  return t
}
/** Position of a move in the model's output. Queen promotions have their own slots after the 4096 from-to pairs. */
export function slot(uci: string, flip: boolean) {
  const sq = (s: string) => { const r = Number(s[1]) - 1; return (flip ? 7 - r : r) * 8 + s.charCodeAt(0) - 97 }
  const a = sq(uci), b = sq(uci.slice(2))
  return uci[4] ? 4096 + (a % 8) * 32 + (b % 8) * 4 : a * 64 + b
}

const cache = new Map<string, Promise<Map<string, number>>>()
/** How likely people at this rating are to play each legal move. Under-promotions are left out: people almost never choose them. */
export function humanMoves(fen: string, rating: number, against = rating): Promise<Map<string, number>> {
  const elo = (n: number) => Math.max(MAIA_LOW, Math.min(MAIA_HIGH, Math.round(n / 50) * 50)), a = elo(rating), b = elo(against), key = `${fen}|${a}|${b}`
  let p = cache.get(key)
  if (!p) {
    p = (async () => {
      const s = await loadHuman(), c = new Chess(fen)
      const o = await s.run({ tokens: new ort.Tensor('float32', encode(c), [1, 64, 12]), elo_self: new ort.Tensor('float32', [a], [1]), elo_oppo: new ort.Tensor('float32', [b], [1]) })
      const v = o.logits_move.data as Float32Array, legal = c.moves({ verbose: true }).filter((m) => !m.promotion || m.promotion === 'q').map(uciOf)
      const x = legal.map((u) => v[slot(u, c.turn() === 'b')]), top = Math.max(...x), e = x.map((n) => Math.exp(n - top)), sum = e.reduce((t, n) => t + n, 0)
      return new Map(legal.map((u, i) => [u, e[i] / sum]))
    })()
    p.catch(() => cache.delete(key)); cache.set(key, p)
    if (cache.size > 300) cache.delete(cache.keys().next().value!)
  }
  return p
}
/** Draws a move the way a crowd of players would, ignoring the very unlikely tail. */
export function sample(m: Map<string, number>, rng = Math.random) {
  const l = [...m].filter(([, p]) => p >= 0.01), pool = l.length ? l : [...m]
  let r = rng() * pool.reduce((t, [, p]) => t + p, 0)
  for (const [u, p] of pool) if ((r -= p) <= 0) return u
  return pool[0][0]
}
