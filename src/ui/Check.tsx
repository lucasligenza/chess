import { useEffect, useMemo, useState } from 'preact/hooks'
import { Board } from '../board/Board'
import { CHECK_LENGTH, checkPuzzle, checkStep, KEY, loadPuzzles, type Puzzle } from '../core/puzzles'
import { stepOf } from '../core/rewards'
import { tryMove } from '../core/tactics'
import { update, useStore } from '../core/store'
import { sfx } from '../core/sound'
import { Btn, Dots, Frame, Panel, Screen, Table, go } from './bits'
import { arrowOf } from './Play'

/** Ten puzzles that home in on your level: right makes the next one harder, wrong makes it easier. */
export function Check() {
  const s = useStore()
  const [list, setList] = useState<Puzzle[] | null>(null), [fail, setFail] = useState(false)
  const [n, setN] = useState(s.checking?.n ?? 0), [level, setLevel] = useState(s.checking?.level ?? s.puzzle), [seen, setSeen] = useState<string[]>(s.checking?.seen ?? []), [ans, setAns] = useState<{ uci: string; ok: boolean } | null>(null)
  useEffect(() => { loadPuzzles().then(setList, () => setFail(true)) }, [])
  const p = useMemo(() => (list && n < CHECK_LENGTH ? checkPuzzle(list, level, n, seen) : null), [list, n])
  const answer = (uci: string | null) => {
    if (!p || ans) return
    const ok = !!uci && (uci === p.line[0] || tryMove(p.fen, uci)!.after.isCheckmate())
    sfx(ok ? 'good' : 'tap'); setAns({ uci: ok ? uci! : p.line[0], ok })
    const to = checkStep(level, n, ok)
    setTimeout(() => {
      setLevel(to); setSeen([...seen, KEY(p)]); setAns(null); setN(n + 1)
      if (n + 1 < CHECK_LENGTH) update(() => ({ checking: { n: n + 1, level: to, seen: [...seen, KEY(p)] } }))
      // Puzzle ratings run higher than game ratings, so the first game level starts a little lower.
      if (n + 1 === CHECK_LENGTH) { update((st) => { const next = { ...st, checked: Date.now(), puzzle: to, rating: st.ratedGames ? st.rating : Math.max(300, to - 100), seen: [...seen, KEY(p), ...st.seen].slice(0, 500) }; return { checking: undefined, checked: next.checked, puzzle: next.puzzle, rating: next.rating, seen: next.seen, rank: st.checked ? Math.max(st.rank ?? 0, stepOf(next)) : stepOf(next), history: [...st.history, { at: Date.now(), r: next.rating, p: to }] } }); sfx('win') }
    }, ok ? 700 : 1500)
  }
  if (fail) return <Screen title="Level check"><p class="notice">The puzzles did not load. Check your connection and reload.</p></Screen>
  if (n >= CHECK_LENGTH) return <Screen title="You're all set"><Panel tone="good"><h2>Your starting point is set</h2><p>That is only where we begin. Every puzzle and game adjusts it, so training stays at the edge of what you can do.</p><div class="row"><Btn kind="primary" onClick={() => go('home')}>See your path</Btn></div></Panel></Screen>
  if (!p) return <Screen title="Level check"><p>Loading puzzles</p></Screen>
  const side = p.fen.split(' ')[1] as 'w' | 'b'
  return <Frame title="Level check" back={() => go('home')} dots={<Dots n={CHECK_LENGTH} got={'x'.repeat(n)} at={n} />}>
    <Table board={<Board key={p.fen} fen={ans ? tryMove(p.fen, ans.uci)!.after.fen() : p.fen} side={side} last={arrowOf(ans?.uci ?? p.last)} mover={ans ? null : side} onMove={answer} />}>
      <Panel><h2>{ans ? (ans.ok ? 'Yes!' : `It was ${tryMove(p.fen, p.line[0])!.move.san}`) : `${side === 'w' ? 'White' : 'Black'} to move`}</h2><p>{ans ? (ans.ok ? 'Next one is harder.' : 'Next one is easier.') : n ? 'Find the best move.' : 'Find the best move. Some will be too hard on purpose, so skipping is fine.'}</p><Btn onClick={() => answer(null)} disabled={!!ans}>I don't see it</Btn></Panel>
    </Table></Frame>
}
