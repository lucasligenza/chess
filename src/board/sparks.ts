import type { Palette } from './palettes'
/** Colors a piece bursts into. Classic uses the piece itself. */
export const SPARKS: Record<string, { name: string; colors?: string[] }> = {
  classic: { name: 'Classic' },
  gold: { name: 'Gold', colors: ['#ffd94d', '#ffb31f', '#fff2b0', '#d98200'] },
  ice: { name: 'Ice', colors: ['#dffaff', '#8fe3ff', '#4db5f0', '#ffffff'] },
  rainbow: { name: 'Rainbow', colors: ['#ff4d6a', '#ff9a3d', '#ffe14d', '#5fdd6b', '#4dc3ff', '#b57bff'] },
}
export const sparkColors = (id: string | undefined, p: Palette) => SPARKS[id ?? 'classic']?.colors ?? [p.hot]
