import { Uci, type Line, type SearchOpts } from './uci'

export type EngineStatus = { state: 'loading'; done: number; total: number } | { state: 'ready' } | { state: 'failed'; why: string }
let status: EngineStatus = { state: 'loading', done: 0, total: 1845971 }
const subs = new Set<() => void>()
const set = (s: EngineStatus) => { status = s; subs.forEach((f) => f()) }
export const engineStatus = () => status
export const onEngine = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

const at = (f: string) => new URL('engine/' + f, document.baseURI).href
let wasmUrl: Promise<string> | null = null

/** Downloads the engine once, with progress, and hands every worker the same local copy. */
function loadWasm() {
  return (wasmUrl ??= (async () => {
    const r = await fetch(at('stockfish.wasm'))
    if (!r.ok || !r.body) throw new Error(`The engine file did not load (${r.status})`)
    const parts: BlobPart[] = [], rd = r.body.getReader()
    let done = 0
    for (;;) {
      const c = await rd.read()
      if (c.done) break
      parts.push(c.value as BlobPart); done += c.value.length
      set({ state: 'loading', done, total: Math.max(done, 1845971) })
    }
    return URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }))
  })())
}

async function spawn(): Promise<Uci> {
  const wasm = await loadWasm()
  // A blob worker works on hosts that refuse workers from ordinary script URLs.
  const js = await (await fetch(at('stockfish.js'))).blob()
  const w = new Worker(URL.createObjectURL(new Blob([js], { type: 'text/javascript' })) + '#' + encodeURIComponent(wasm))
  const uci = new Uci((s) => w.postMessage(s))
  const failed = new Promise<never>((_, no) => { w.onerror = (e) => no(new Error(e.message || 'The engine stopped')) })
  w.onmessage = (e) => { if (typeof e.data === 'string') e.data.split('\n').forEach((l) => uci.receive(l)) }
  await Promise.race([uci.ready, failed, new Promise((_, no) => setTimeout(() => no(new Error('The engine took too long to start')), 30000))])
  return uci
}

const make = () => { let p: Promise<Uci> | null = null; return () => (p ??= spawn().then((u) => { set({ state: 'ready' }); return u }, (e) => { p = null; wasmUrl = null; set({ state: 'failed', why: String(e.message ?? e) }); throw e })) }
const coach = make(), rival = make()

const cache = new Map<string, Promise<Line[]>>()
/** Coach analysis, cached by position so stepping through a game is instant. */
export function analyse(fen: string, o: SearchOpts = {}): Promise<Line[]> {
  const opts = { depth: 13, multipv: 1, ...o }
  const key = fen + '|' + opts.depth + '|' + opts.multipv
  let p = cache.get(key)
  if (!p) {
    p = coach().then((u) => u.search(fen, opts))
    p.catch(() => cache.delete(key))
    cache.set(key, p)
    if (cache.size > 400) cache.delete(cache.keys().next().value!)
  }
  return p
}
export const rivalSearch = async (fen: string, o: SearchOpts, signal?: AbortSignal) => (await rival()).search(fen, o, signal)
export const warmUp = () => { coach().catch(() => {}) }
