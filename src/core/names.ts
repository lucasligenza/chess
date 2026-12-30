import { Chess } from 'chess.js'
let book: Record<string, string> | null = null
export const loadBook = async () => (book ??= (await import('../data/opening-names.json')).default as Record<string, string>)
export const openingName = (fen: string) => book?.[fen.split(' ').slice(0, 2).join(' ')]
/** Name of the latest known opening a game passed through. */
export function nameOf(ucis: string[]) {
  const c = new Chess()
  let name = ''
  for (const u of ucis.slice(0, 24)) { try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }) } catch { break } name = openingName(c.fen()) ?? name }
  return name
}
