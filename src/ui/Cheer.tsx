import { useEffect, useState } from 'preact/hooks'
import { backdrop } from '../board/backdrop'
import { Icon } from '../board/Board'
import { reached } from '../core/rewards'
import { sfx } from '../core/sound'
import { update, useStore, type State } from '../core/store'

/** Celebrates what the path hands out, one at a time. Older goals are still noted, quietly, so what they open stays open. */
export function Cheer() {
  const s = useStore(), [queue, setQueue] = useState<NonNullable<State['path']>['news']>([]), news = s.path?.news ?? []
  useEffect(() => {
    if (!s.started) return
    const fresh = reached(s).filter((g) => !s.earned[g.id])
    if (fresh.length) update((st) => ({ earned: { ...Object.fromEntries(fresh.map((g) => [g.id, Date.now()])), ...st.earned } }))
    if (news.length) { setQueue((q) => [...q, ...news]); update((st) => ({ path: st.path && { ...st.path, news: [] } })) }
  }, [s])
  const c = queue[0]
  useEffect(() => {
    if (!c) return
    sfx('win')
    if (s.settings.effects) for (const [i, x] of [0.5, 0.3, 0.7].entries()) setTimeout(() => backdrop()?.ripple(innerWidth * x, innerHeight * 0.85, 1), i * 160)
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 3600)
    return () => clearTimeout(t)
  }, [c?.key])
  return <div class="cheer" role="status">{c && <button key={c.key} onClick={() => setQueue(queue.slice(1))}>{c.piece ? <Icon type={c.piece} color="w" size={48} /> : <Trophy />}<span><small>{c.small}</small><b>{c.big}</b></span></button>}</div>
}
const CUP = ['.#######.', '###...###', '#.#...#.#', '###...###', '..#...#..', '...###...', '....#....', '..#####..']
export const Trophy = ({ size = 48, off }: { size?: number; off?: boolean }) => <svg viewBox="0 0 9 8" width={size} height={(size * 8) / 9} aria-hidden="true" shape-rendering="crispEdges" class={off ? 'cup off' : 'cup'}>{CUP.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? <rect key={x + '-' + y} x={x} y={y} width="1" height="1" /> : null)))}</svg>
