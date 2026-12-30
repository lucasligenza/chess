// Downloads the Maia-3 5M model (AGPL-3.0, CSSLab, University of Toronto) used by the human-like rivals.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const URL_ = 'https://huggingface.co/bqrio/maia3-onnx/resolve/main/maia3-5m.fp16.onnx'
const SHA = 'ca22fc3031975932e693f9758149302efc177749165443ed52de828add8864fa', to = 'public/maia/maia3-5m.onnx.wasm'
const ok = (b) => createHash('sha256').update(b).digest('hex') === SHA
mkdirSync('public/maia', { recursive: true })
if (existsSync(to) && ok(readFileSync(to))) process.exit(0)
try {
  const r = await fetch(URL_), b = Buffer.from(await r.arrayBuffer())
  if (!r.ok || !ok(b)) throw new Error('unexpected file')
  writeFileSync(to, b)
} catch (e) { console.warn(`Maia-3 was not downloaded (${e.message}). Rivals fall back to Stockfish. Run "npm run fetch:maia" to try again.`) }
