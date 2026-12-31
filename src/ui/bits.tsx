import type { ComponentChildren } from 'preact'
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { FrameCtx, type FrameInfo } from './frame'
import { engineStatus, onEngine, warmUp } from '../core/engine'
import { Glyph } from '../board/Board'
import { LEVELS, type Level } from '../core/mastery'
import type { Explanation } from '../core/explain'
import { getState, saveStatus, update, useStore, type Card } from '../core/store'
import { fmtEval, winPct, type Verdict } from '../core/evalmath'

export const go = (r: string) => { location.hash = r.replaceAll('/', '--') }

export function Screen({ title, sub, children, wide }: { title: string; sub?: string; children: ComponentChildren; wide?: boolean }) {
  return <main class={wide ? 'screen wide' : 'screen'}><header><h1>{title}</h1>{sub && <p>{sub}</p>}</header>{children}</main>
}
/** Board on one side, coach on the other. Stacks on a phone. */
export function Table({ board, children }: { board: ComponentChildren; children: ComponentChildren }) {
  const f = useContext(FrameCtx), words = useRef<HTMLDivElement>(null)
  // Long texts get a tighter setting before anything has to scroll.
  useLayoutEffect(() => { const p = words.current?.querySelector(':scope > .panel'); if (!p) return; p.classList.remove('tiny'); if (p.scrollHeight > p.clientHeight + 1) p.classList.add('tiny') })
  if (!f) return <div class="table"><div class="left">{board}</div><div class="right">{children}</div></div>
  return <main class={'stage frame' + (board ? '' : ' plain')}><header><button class="back" aria-label="Back" onClick={f.back}>&lt;</button><h1>{f.title}</h1>{f.dots}</header>{board && <div class="play">{board}</div>}<div class="words" ref={words}>{children}</div></main>
}
/** Gives the Table inside it the whole screen, so the board is big and nothing needs scrolling. */
export function Frame({ children, ...info }: FrameInfo & { children: ComponentChildren }) {
  useLayoutEffect(() => { document.documentElement.classList.add('staged'); scrollTo(0, 0); return () => document.documentElement.classList.remove('staged') }, [])
  return <FrameCtx.Provider value={info}>{children}</FrameCtx.Provider>
}
export function Dots({ n, got, at }: { n: number; got: string; at: number }) {
  return <div class="dots" role="img" aria-label={`${Math.min(at + 1, n)} of ${n}`}>{Array.from({ length: n }, (_, i) => <i key={i} class={got[i] === '1' ? 'yes' : got[i] === '0' ? 'no' : got[i] ? 'seen' : i === at ? 'now' : ''} />)}</div>
}
export const Panel = ({ children, tone }: { children: ComponentChildren; tone?: string }) => <section class={'panel ' + (tone ?? '')}>{children}</section>
export const Btn = ({ children, onClick, kind = '', disabled }: { children: ComponentChildren; onClick: () => void; kind?: string; disabled?: boolean }) => <button class={'btn ' + kind} onClick={onClick} disabled={disabled}>{children}</button>

export function Choice<T extends string | number | boolean>({ label, help, value, options, onPick }: { label: string; help?: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <fieldset class="choice"><legend>{label}</legend>{help && <p>{help}</p>}<div class="seg">{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div></fieldset>
}

export function EngineNote() {
  const [, tick] = useState(0)
  useEffect(() => { const off = onEngine(() => tick((n) => n + 1)); warmUp(); return off }, [])
  const s = engineStatus()
  if (s.state === 'ready') return null
  if (s.state === 'failed') return <div class="notice" role="alert"><p>The chess engine did not start: {s.why}. CPU games and explanations need it.</p><Btn onClick={() => { warmUp(); tick((n) => n + 1) }}>Try again</Btn></div>
  return <div class="notice"><p>Waking up the engine</p><div class="bar"><i style={{ width: `${Math.round((100 * s.done) / s.total)}%` }} /></div></div>
}

export const VERDICT: Record<Verdict, string> = { book: 'Book', best: 'Best', great: 'Great', good: 'Good', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' }

export function Explain({ ex, san, onLine, hideBetter }: { ex: Explanation; san: string; onLine?: (pv: string[], from: 'before' | 'after') => void; hideBetter?: boolean }) {
  const full = getState().settings.detail === 'full'
  return <div class="explain">
    <p class="tag"><Glyph kind={ex.verdict} size={26} /><b class={'v ' + ex.verdict}>{VERDICT[ex.verdict]}</b><span>You played {san}</span></p>
    <h2>{ex.headline}</h2>
    {(full ? ex.why : ex.why.slice(0, 1)).map((w) => <p key={w}>{w}</p>)}
    {!hideBetter && ex.better && <div class="better"><p><b>{ex.verdict === 'great' || ex.verdict === 'good' ? 'Slightly better' : 'Better'}: {ex.better.san}</b> {(full ? ex.better.why : ex.better.why.slice(0, 1)).join(' ')}</p></div>}
    {!hideBetter && ex.peers && getState().settings.peers && <p class="peers">{ex.peers}</p>}
    {!hideBetter && onLine && (ex.better || ex.punish) && <div class="row">
      {ex.better && <Btn kind="small" onClick={() => onLine(ex.better!.pv, 'before')}>Show the better line</Btn>}
      {ex.punish && <Btn kind="small" onClick={() => onLine(ex.punish!.pv, 'after')}>Show what goes wrong</Btn>}
    </div>}
  </div>
}

export function EvalBar({ cp, side }: { cp: number | null; side: 'w' | 'b' }) {
  const v = cp === null ? 50 : winPct(cp), mine = side === 'w' ? v : 100 - v
  return <div class="evalbar" role="img" aria-label={cp === null ? 'Evaluating' : `Evaluation ${fmtEval(cp)} for White`}><i style={{ width: `${mine}%` }} /><span>{cp === null ? '...' : `You ${Math.round(mine)}%`}</span></div>
}

export function addCard(c: Omit<Card, 'id' | 'due'>) {
  update((s) => s.cards.some((x) => x.fen === c.fen) ? {} : { cards: [{ ...c, id: Math.random().toString(36).slice(2), due: Date.now() }, ...s.cards].slice(0, 200) })
}

/** Five blocks that fill as something sticks. The last one hollows out when it is time to repeat it. */
export function Pips({ level, label = true }: { level: Level; label?: boolean }) {
  const text = level.due && level.n > 0 ? 'Fading, repeat it' : LEVELS[level.n]
  return <span class={'pips' + (level.due && level.n ? ' due' : '')} role="img" aria-label={`${text}, level ${level.n} of 5`}><span>{[1, 2, 3, 4, 5].map((i) => <i key={i} class={i <= level.n ? (level.due && i === level.n ? 'fade' : 'on') : ''} />)}</span>{label && <small>{text}</small>}</span>
}
/** Shown after practice: where you were, where you are now, and when it comes back. */
export function Gain({ what, from, to, note }: { what: string; from: Level; to: Level; note?: string }) {
  const up = to.n > from.n, down = to.n < from.n
  return <div class={'gain ' + (up ? 'up' : down ? 'down' : '')}><p><b>{what}</b> {up ? `went up to ${LEVELS[to.n].toLowerCase()}` : down ? `dropped to ${LEVELS[to.n].toLowerCase()}` : `is ${LEVELS[to.n].toLowerCase()}`}</p><Pips level={{ ...to, due: false }} label={false} />{note && <small>{note}</small>}</div>
}

export function SavedNote() {
  useStore()
  const x = saveStatus()
  return <p class={'saved ' + x} role="status">{x === 'saved' ? 'Saved to your account' : x === 'device' ? 'Saved on this device' : x === 'retrying' ? 'Saved on this device. Trying your account again' : x === 'looking' ? 'Checking your account for saved progress' : 'Saving'}</p>
}
