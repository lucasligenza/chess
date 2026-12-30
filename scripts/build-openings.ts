// Turns the MIT-licensed chess-openings-graph data (from Lichess's CC0 tables) into a compact lookup.
// Usage: npm run build:openings -- <path to chess-openings-graph/dist/index.mjs>
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const { graph } = await import(pathToFileURL(process.argv[2]).href)
const out: Record<string, string> = {}
for (const o of graph.openings) out[o.fen.split(' ').slice(0, 2).join(' ')] = o.name
writeFileSync('src/data/opening-names.json', JSON.stringify(out))
console.log(Object.keys(out).length, 'positions')
