import { useEffect, useState } from 'preact/hooks'
import { backdrop } from '../board/backdrop'
import { Icon } from '../board/Board'
import { rankName, rankPiece, reached, rewardOf, stepOf, unlockName } from '../core/rewards'
import { sfx } from '../core/sound'
import { update, useStore } from '../core/store'

/** Notices new ranks and goals wherever you are, and celebrates them one at a time. */
export function Cheer() {
  const s = useStore(), [queue, setQueue] = useState<{ key: string; big: string; small: string; piece?: ReturnType<typeof rankPiece> }[]>([])
  useEffect(() => {
    if (!s.started) return
    const fresh = reached(s).filter((g) => !s.earned[g.id]), n = stepOf(s), up = s.rank !== undefined && n > s.rank
    if (!fresh.length && s.rank !== undefined && !up) return
    update((st) => ({ earned: { ...Object.fromEntries(fresh.map((g) => [g.id, Date.now()])), ...st.earned }, rank: Math.max(st.rank ?? 0, n) }))
    setQueue((q) => [...q, ...(up ? [{ key: 'rank' + n, big: rankName(n), small: 'You ranked up', piece: rankPiece(n) }] : []), ...[...fresh].sort((a, b) => Number(!!rewardOf(b.id)) - Number(!!rewardOf(a.id))).slice(0, 3).map((g) => ({ key: g.id, big: rewardOf(g.id) ? unlockName(rewardOf(g.id)!) : g.label, small: rewardOf(g.id) ? `${g.label}. Unlocked` : 'Goal reached' }))])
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
