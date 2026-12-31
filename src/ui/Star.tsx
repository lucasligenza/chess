const CELLS = ['....#....', '...###...', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.#.....#.']
export const Star = ({ on, size = 18 }: { on?: boolean; size?: number }) => <svg class={on ? 'star on' : 'star'} viewBox="0 0 9 9" width={size} height={size} aria-hidden="true" shape-rendering="crispEdges">{CELLS.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? <rect key={x + '-' + y} x={x} y={y} width="1" height="1" /> : null)))}</svg>
/** Learned, used in a game, kept after a break. */
export const Stars = ({ n, size, fade }: { n: number; size?: number; fade?: boolean }) => <span class={'stars' + (fade ? ' fade' : '')} role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <Star key={i} on={i <= n} size={size} />)}</span>
