import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Chess, type Color } from 'chess.js'
import { Board, Glyph } from '../board/Board'
import type { GlyphKind } from '../board/glyphs'
import type { ArrowSpec, Badge, Mark } from '../board/scene'
import { BOTS, botById, botMove, echo, newRating, special, SPECIAL, type Bot } from '../core/bots'
import { rivalSearch } from '../core/engine'
import { humanReady, humanStatus, loadHuman, onHuman } from '../core/human'
import { explainReply, guardWarning, hints, type Explanation } from '../core/explain'
import { accuracy, before, judge, peers, threat } from '../core/coach'
import { isError, type Verdict } from '../core/evalmath'
import { fromUci, hanging, tryMove, uciOf } from '../core/tactics'
import { loadBook, nameOf, openingName } from '../core/names'
import { getState, log, setSettings, update, useStore, type Match as SavedMatch, type Ply, type Settings } from '../core/store'
import { isOpen } from '../core/rewards'
import { currentStage, FOCI, judgeFocus, scoreGame, STAGES, type FocusId } from '../core/path'
import { onward } from './flow'
import { Games } from './Review'
import { sfx } from '../core/sound'
import { Btn, Choice, EngineNote, EvalBar, Explain, Panel, Screen, VERDICT, addCard, go } from './bits'

export interface Setup { fen?: string; side: Color; bot: string; resume?: SavedMatch; focus?: string; stage?: string; guard?: boolean; test?: boolean }
const resumed = (): Setup | null => { const m = getState().match; return m ? { side: m.side, bot: m.bot, resume: m, fen: m.fen, focus: m.focus, stage: m.stage, guard: m.guard, test: m.test } : null }
let pending: Setup | null = null
/** Lets lessons and openings hand a position over to the play screen. */
export const playFrom = (s: Setup) => { pending = s; go('play') ; dispatchEvent(new Event('play-from')) }

export function Play() {
  const [setup, setSetup] = useState<(Setup & { key: number }) | null>(() => { const x = pending ?? resumed(); return x && { ...x, key: Date.now() } })
  useEffect(() => {
    pending = null; loadBook()
    const f = () => { if (pending) { setSetup({ ...pending, key: Date.now() }); pending = null } }
    addEventListener('play-from', f); return () => removeEventListener('play-from', f)
  }, [])
  return setup ? <Match key={setup.key} setup={setup} again={(s) => setSetup(s ? { ...s, key: Date.now() } : null)} /> : <Lobby start={(s) => setSetup({ ...s, key: Date.now() })} />
}

function Lobby({ start }: { start: (s: Setup) => void }) {
  const s = useStore(), rival = (currentStage(s) ?? STAGES.at(-1)!).chapter.rival
  const [bot, setBot] = useState('echo')
  const [side, setSide] = useState<Color | 'r'>('w')
  const [fen, setFen] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { loadHuman().catch(() => {}) }, [])
  const begin = () => {
    const f = fen.trim()
    if (f) {
      try {
        const c = new Chess(f), them = c.turn() === 'w' ? 'b' : 'w'
        const k = c.findPiece({ type: 'k', color: them })[0]
        if (c.isGameOver() || c.isAttacked(k, c.turn())) throw new Error('That position is already over or cannot happen in a game.')
      } catch (e) { setErr(String((e as Error).message).replace('Invalid FEN: ', 'That is not a valid position: ')); return }
    }
    start({ bot, side: side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side, fen: f || undefined })
  }
  return <Screen title="Pick a rival" sub="Every move you make gets explained. Easiest first, and most of them play like real people, mistakes included.">
    <EngineNote /><HumanNote />
    <div class="bots" role="radiogroup" aria-label="Rival">{[echo(s.rating), ...SPECIAL.filter((b) => isOpen(s, b.id)).map((b) => special(b.id, s.rating)), ...BOTS].map((b) => <button key={b.id} role="radio" aria-checked={bot === b.id} onClick={() => setBot(b.id)}>
      <Face bot={b} /><span><b>{b.name}</b>{b.id === rival && <em>Path rival</em>}{b.id === 'echo' || b.taste ? <em>Adapts to you</em> : s.earned['beat-' + b.id] ? <em>Beaten</em> : null}<small>{b.blurb}</small></span></button>)}</div>
    <Panel>
      <Choice label="Your side" value={side} options={[['w', 'White'], ['b', 'Black'], ['r', 'Surprise me']]} onPick={setSide} />
      <details><summary>Start from a position</summary><label for="fen">Paste a FEN</label><input id="fen" value={fen} onInput={(e) => { setFen(e.currentTarget.value); setErr('') }} placeholder="Leave empty for a normal game" /></details>
      {err && <p class="err" role="alert">{err}</p>}
      <Btn kind="primary" onClick={begin}>Play</Btn>
    </Panel>
    <Games />
  </Screen>
}

function HumanNote() {
  const [, tick] = useState(0)
  useEffect(() => onHuman(() => tick((n) => n + 1)), [])
  const l = humanStatus()
  if (humanReady()) return null
  if (l.failed) return <div class="notice"><p>The human-style rivals did not load, so Stockfish is standing in for them.</p><Btn onClick={() => { loadHuman().catch(() => {}) }}>Try again</Btn></div>
  return l.on ? <div class="notice"><p>Fetching the human-style rivals, about 25 MB the first time</p><div class="bar"><i style={{ width: `${Math.min(100, Math.round((100 * l.done) / l.total))}%` }} /></div></div> : null
}

/** Each rival gets a small symmetric pixel face grown from its name. */
export function Face({ bot }: { bot: Bot }) {
  const cells = useMemo(() => {
    let h = [...bot.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
    const on: [number, number, string][] = []
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0
      const edge = (x === 0 && (y < 2 || y > 6))
      if (!edge && (h >>> 24) > (y > 1 && y < 7 && x > 0 ? 30 : 140)) for (const xx of [x, 7 - x]) on.push([xx, y, (h >>> 16) % 5 === 0 ? 'var(--info)' : 'var(--hot)'])
    }
    for (const x of [2, 5]) on.push([x, 3, 'var(--bg)'])
    for (const x of bot.rating > 1100 ? [2, 3, 4, 5] : [3, 4]) on.push([x, 5, 'var(--bg)'])
    return on
  }, [bot.id])
  return <svg class="face" viewBox="0 0 8 8" width="44" height="44" aria-hidden="true" shape-rendering="crispEdges">{cells.map(([x, y, f], i) => <rect key={i} x={x} y={y} width="1" height="1" fill={f} />)}</svg>
}

function Match({ setup, again }: { setup: Setup; again: (s: Setup | null) => void }) {
  const s = useStore(), focus = setup.focus && FOCI[setup.focus as FocusId], test = !!setup.test
  // On the path the habit has to be yours, so the app does not catch slips for you. A test also hides the marks.
  const set: Settings = focus ? { ...s.settings, guard: !!setup.guard, ...(test ? { threats: false, loose: false, prizes: false, outlook: false } : {}) } : s.settings
  const bot = useMemo(() => botById(setup.bot, setup.resume?.level ?? s.rating), []), me = setup.side
  const start = useMemo(() => setup.fen ?? new Chess().fen(), [])
  const [plies, setPlies] = useState<Ply[]>(setup.resume?.plies ?? [])
  const [view, setView] = useState<number | null>(null)
  const [ex, setEx] = useState<{ ex: Explanation; san: string; ply: number } | null>(null)
  const [reply, setReply] = useState<{ san: string; why: string[] } | null>(null)
  const [danger, setDanger] = useState<{ text: string; arrow?: ArrowSpec } | null>(null)
  const [guard, setGuard] = useState<{ uci: string; text: string } | null>(null)
  const [ask, setAsk] = useState(false)
  const [hint, setHint] = useState<{ list: string[]; n: number; uci: string } | null>(null)
  const [demo, setDemo] = useState<{ fens: string[]; moves: string[]; i: number; label: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [oops, setOops] = useState('')
  const [helped, setHelped] = useState(setup.resume?.helped ?? false)
  const [menu, setMenu] = useState(false)
  // The game takes the whole screen, so nothing it shows is ever below the fold.
  useLayoutEffect(() => { document.documentElement.classList.add('staged'); scrollTo(0, 0); return () => document.documentElement.classList.remove('staged') }, [])
  const [over, setOver] = useState<{ text: string; score: 0 | 0.5 | 1; delta: number } | null>(null)
  const [blast, setBlast] = useState<string | null>(null)
  const live = useRef({ id: 0, plies: [] as Ply[], over: false, saved: '' })
  live.current.plies = plies

  const game = useMemo(() => { const c = new Chess(start); for (const p of plies) c.move(fromUci(p.uci)); return c }, [plies])
  const fen = game.fen(), myTurn = game.turn() === me && !over
  const commit = (list: Ply[]) => { live.current.plies = list; setPlies(list) }

  // Warm the coach up while the person thinks, and point out the current threat.
  useEffect(() => {
    if (!myTurn) return
    let on = true
    before(fen).catch(() => {})
    setDanger(null); setHint(null)
    if (set.threats) threat(fen).then((t) => on && setDanger(t)).catch(() => {})
    return () => { on = false }
  }, [fen, myTurn])
  useEffect(() => { loadHuman().catch(() => {}) }, [])
  // Saved after every move, so closing the page never costs a game. Practice positions are not kept.
  useEffect(() => { if ((!setup.fen || focus) && !live.current.over && (plies.length || getState().match)) update(() => ({ match: plies.length ? { at: Date.now(), bot: bot.id, level: bot.rating, side: me, plies, helped, fen: setup.fen, focus: setup.focus, stage: setup.stage, guard: setup.guard, test: setup.test } : undefined })) }, [plies, helped])
  useEffect(() => { if (me !== game.turn() && !game.isGameOver()) rival(plies) ; return () => { live.current.id++ } }, [])

  function ended(list: Ply[]): boolean {
    const c = new Chess(start); for (const p of list) c.move(fromUci(p.uci))
    if (!c.isGameOver()) return false
    const score = c.isCheckmate() ? (c.turn() === me ? 0 : 1) : 0.5
    const why = c.isCheckmate() ? 'Checkmate' : c.isStalemate() ? 'Stalemate' : c.isInsufficientMaterial() ? 'Draw, not enough pieces to mate' : c.isThreefoldRepetition() ? 'Draw by repetition' : 'Draw by the fifty-move rule'
    if (c.isCheckmate()) setTimeout(() => setBlast(c.findPiece({ type: 'k', color: c.turn() })[0]), 420)
    finish(list, score, why)
    return true
  }
  function finish(list: Ply[], score: 0 | 0.5 | 1, why: string) {
    if (live.current.over) return
    live.current.over = true
    const rated = !helped && !setup.fen && list.length >= 8
    const losses = list.filter((p) => p.mine && p.ex).map((p) => p.ex!.loss)
    let delta = 0
    update((st) => {
      const r = rated ? newRating(st.rating, bot.rating, score, st.ratedGames) : st.rating
      delta = r - st.rating
      const g = { id: Date.now().toString(36), at: Date.now(), bot: bot.id, side: me, result: score, rated, opening: setup.fen ? 'Custom position' : nameOf(list.map((p) => p.uci)), accuracy: accuracy(losses), plies: list, focus: setup.focus, stage: setup.stage, helped }
      live.current.saved = g.id
      return { ...(setup.fen && !focus ? {} : { match: undefined }), rating: r, ratedGames: st.ratedGames + (rated ? 1 : 0), games: list.length > 3 || focus ? [g, ...st.games].slice(0, 30) : st.games, history: rated ? [...st.history, { at: Date.now(), r, p: st.puzzle }].slice(-300) : st.history }
    })
    if (list.length >= 8) log('play')
    setOver({ text: why, score, delta })
    sfx(score === 1 ? 'win' : 'good')
  }

  async function rival(list: Ply[]) {
    const id = ++live.current.id
    setBusy(true); setOops('')
    try {
      const c = new Chess(start); for (const p of list) c.move(fromUci(p.uci))
      const f = c.fen()
      const [u] = await Promise.all([botMove(rivalSearch, f, bot), new Promise((r) => setTimeout(r, 550))])
      if (id !== live.current.id) return
      const m = c.move(fromUci(u))
      // Use the live list: the coach may have attached a verdict to it while the rival was thinking.
      const next = [...live.current.plies, { fen: f, uci: uciOf(m), san: m.san, mine: false }]
      commit(next); setReply({ san: m.san, why: explainReply(f, u) }); setBusy(false); setView(null)
      ended(next)
    } catch { if (id === live.current.id) { setBusy(false); setOops('Your rival got stuck.') } }
  }

  async function play(uci: string, sure = false) {
    if (!myTurn || busy || ask) return
    if (set.guard && !sure) { const w = guardWarning(fen, uci); if (w) { setGuard({ uci, text: w }); return } }
    setGuard(null); setReply(null); setEx(null); setView(null); setBusy(true)
    const id = ++live.current.id
    const c = new Chess(fen), m = c.move(fromUci(uci))
    const list = [...plies, { fen, uci, san: m.san, mine: true } as Ply], ply = list.length - 1
    commit(list)
    const past = new Chess(start); for (const p of list) past.move(fromUci(p.uci))
    const done = ended(list)
    const verdict = judge(fen, uci, past.history({ verbose: true })).then(async ({ ex: e, cp }) => {
      const said = e.verdict === 'book' || !set.peers ? null : await peers(fen, uci, e.better?.uci, getState().rating)
      if (said) e.peers = said
      const cur = live.current.plies
      if (cur[ply]?.uci !== uci || cur[ply].fen !== fen) return null
      const judged = cur.map((p, i) => (i === ply ? { ...p, ex: e, cp } : p))
      commit(judged)
      // The last move of a game is judged after the game is saved, so patch the saved copy too.
      if (live.current.saved) update((st) => ({ games: st.games.map((g) => (g.id === live.current.saved ? { ...g, plies: judged, accuracy: accuracy(judged.filter((p) => p.mine && p.ex).map((p) => p.ex!.loss)) } : g)) }))
      if (isError(e.verdict) && e.better && e.verdict !== 'inaccuracy') {
        addCard({ fen, answer: e.better.uci, note: `${e.headline}. ${e.better.san}: ${e.better.why[0] ?? ''}`, skill: e.skill ?? 'calculation', from: `Your game against ${bot.name}` })
      }
      if (e.skill) update((st) => ({ skills: [...st.skills, { at: Date.now(), skill: e.skill! }].slice(-150) }))
      if (set.voice === 'every' || (set.voice === 'mistakes' && isError(e.verdict))) { setEx({ ex: e, san: m.san, ply }); if (isError(e.verdict)) sfx('bad') }
      return e
    }).catch(() => null)
    if (done) { setBusy(false); return }
    const e = set.voice === 'quiet' ? null : await verdict
    if (id !== live.current.id) return
    // "Let me find it" pauses here so the person can look for the better move themselves.
    if (set.style === 'find' && !test && e && (e.verdict === 'mistake' || e.verdict === 'blunder')) { setAsk(true); setBusy(false); return }
    rival(list)
  }

  const undo = () => {
    live.current.id++; setBusy(false); setAsk(false); setEx(null); setReply(null); setGuard(null); setView(null); setHelped(true)
    const i = plies.findLastIndex((p) => p.mine)
    if (i >= 0) commit(plies.slice(0, i))
  }
  const giveHint = async () => {
    setHelped(true)
    if (hint) { setHint({ ...hint, n: Math.min(hint.n + 1, hint.list.length) }); return }
    try { const [b] = await before(fen); if (b && live.current.plies === plies) setHint({ list: hints(fen, b), n: 1, uci: b.pv[0] }) } catch { setOops('No hint available while the engine is offline.') }
  }
  const showLine = (pv: string[], from: 'before' | 'after') => {
    if (!ex) return
    const base = plies[ex.ply].fen
    const c = new Chess(from === 'before' ? base : tryMove(base, plies[ex.ply].uci)!.after.fen())
    const fens = [c.fen()], moves: string[] = []
    for (const u of pv) { const r = tryMove(c.fen(), u); if (!r) break; c.load(r.after.fen()); fens.push(c.fen()); moves.push(u) }
    setDemo({ fens, moves, i: 0, label: from === 'before' ? 'The better line' : 'What goes wrong' })
  }
  useEffect(() => {
    if (!demo || demo.i >= demo.moves.length) return
    const t = setTimeout(() => setDemo((d) => d && { ...d, i: d.i + 1 }), demo.i ? 1000 : 500)
    return () => clearTimeout(t)
  }, [demo?.i, demo?.label])

  const shown = demo ? demo.fens[demo.i] : view === null ? fen : plies[view + 1]?.fen ?? fen
  const lastU = demo ? demo.moves[demo.i - 1] : (view === null ? plies.at(-1) : plies[view])?.uci
  const viewed = view !== null ? plies[view] : null
  const card = viewed?.ex ? { ex: viewed.ex, san: viewed.san, ply: view! } : ex
  const calm = !demo && view === null && !over
  const lost = useMemo(() => (myTurn ? hanging(fen, me) : []), [fen, myTurn])
  const prizes = useMemo(() => (myTurn && !game.inCheck() ? hanging(fen, me === 'w' ? 'b' : 'w') : []), [fen, myTurn])
  // Free pieces stay hidden for a moment so there is a chance to spot them first.
  const [looked, setLooked] = useState('')
  useEffect(() => { if (!myTurn || !set.prizes) return; const t = setTimeout(() => setLooked(fen), 8000); return () => clearTimeout(t) }, [fen, myTurn, set.prizes])
  const graded = viewed?.ex ? { p: viewed, on: true } : { p: ex && plies[ex.ply], on: !!ex && calm && ex.ply >= plies.length - 2 }
  const badges: Badge[] = demo ? [] : [
    ...(calm && set.loose ? lost.map((h) => ({ square: h.square, kind: 'danger' as const })) : []),
    ...(calm && set.prizes && looked === fen ? prizes.map((h) => ({ square: h.square, kind: 'prize' as const })) : []),
  ]
  if (set.grades && !demo && graded.on && graded.p?.ex) { const q = graded.p.uci.slice(2, 4); badges.splice(0, badges.length, ...badges.filter((b) => b.square !== q), { square: q, kind: graded.p.ex.verdict }) }
  const marks: Mark[] = []
  const arrows: ArrowSpec[] = demo ? [] : guard ? [{ ...arrowOf(guard.uci), tone: 'bad' }]
    : ask && ex ? ex.ex.arrows.filter((a) => a.tone === 'bad')
    : view === null && hint && hint.n >= 3 ? [{ ...arrowOf(hint.uci), tone: 'good' }]
    : view === null && myTurn && danger?.arrow && set.threats ? [danger.arrow] : []
  if (hint && hint.n === 2) marks.push({ square: hint.uci.slice(0, 2), tone: 'info' })
  const cp = (viewed ?? [...plies].reverse().find((p) => p.cp !== undefined))?.cp ?? null
  const named = openingName(shown)

  const done = over && live.current.saved ? s.games.find((g) => g.id === live.current.saved) : undefined, verdict = done && judgeFocus(done)
  // Counted once every move has its explanation, or when the person moves on.
  const waiting = done?.plies.some((p) => p.mine && !p.ex)
  useEffect(() => { if (focus && done && !waiting && !done.scored) update((st) => scoreGame(st, done.id)) }, [done?.id, waiting])
  const status = over ? over.text : guard || ask ? 'Your choice' : busy && !myTurn ? 'Thinking' : busy ? 'Checking your move' : focus ? focus.name : 'Your move'
  const cur = view ?? plies.length - 1, look = (i: number) => { setDemo(null); setView(i >= plies.length - 1 ? null : Math.max(0, i)) }
  const list = <Moves plies={plies} view={view} pick={look} first={new Chess(start).turn()} />
  const said = card?.ex, talk = view === null && !over
  // Lower numbers matter more: when space runs out, the highest number leaves first and stays readable under More.
  const notes: Note[] = demo ? [[1, <h2>{demo.label}</h2>], [1, <p>{demo.moves.length ? `Move ${demo.i} of ${demo.moves.length}` : ''}</p>]]
    : guard ? [[1, <h2>Hold on</h2>], [1, <p>{guard.text}</p>]] : [
      ...(over && view === null && focus ? [[1, <h2>{waiting && !verdict ? 'Looking at your moves' : verdict ? verdict.text.split('. ')[0] : over.score === 1 ? 'You won!' : 'Too short to judge'}</h2>], ...(verdict ? [[1, <p>{verdict.text.split('. ').slice(1).join('. ')}</p>]] : waiting || over.score === 1 ? [] : [[1, <p>Play a longer one and the habit has time to show.</p>]]), [2, <p>{over.score === 1 ? (verdict ? 'You won.' : '') : over.score === 0 ? `${bot.name} won.` : 'A draw.'} {over.text}.{helped && test ? ' Help was used, so this was practice.' : ''}</p>]] as Note[] : []),
      ...(over && view === null && !focus ? [[1, <h2>{over.score === 1 ? 'You won!' : over.score === 0 ? `${bot.name} won` : 'A draw'}</h2>], [1, <p>{over.text}. {over.delta > 0 ? 'Your rivals get a little stronger from here.' : 'Every slip is saved for practice.'}</p>]] as Note[] : []),
      ...(hint && talk ? [[1, <h2>Hint</h2>], [1, <p>{hint.list[hint.n - 1]}</p>], ...hint.list.slice(0, hint.n - 1).map((h) => [4, <p>{h}</p>] as Note)] as Note[] : []),
      ...(said && !(hint && talk) && !(over && view === null) ? [
        [1, <p class="tag"><Glyph kind={said.verdict} size={24} /><b class={'v ' + said.verdict}>{VERDICT[said.verdict]}</b><span>You played {card!.san}</span></p>],
        [1, <h2>{said.headline}</h2>], ...said.why.map((w, i) => [i ? 6 + i : 3, <p>{w}</p>] as Note),
        ...(ask && !viewed ? [[1, <p><b>There is a better move here. Want to look for it?</b></p>]] : said.better ? [[2, <p class="better"><b>Better: {said.better.san}</b></p>], ...(said.better.why[0] ? [[5, <p>{said.better.why[0]}</p>]] : [])] : []),
        ...(!viewed && !ask && (said.better || said.punish) ? [[5, <div class="row">{said.better && <Btn kind="small" onClick={() => showLine(said.better!.pv, 'before')}>Show the better line</Btn>}{said.punish && <Btn kind="small" onClick={() => showLine(said.punish!.pv, 'after')}>Show what goes wrong</Btn>}</div>]] : []),
        ...(said.peers && !ask ? [[9, <p class="peers">{said.peers}</p>]] : []),
      ] as Note[] : []),
      ...(reply && talk && !ask ? [[2, <p><b>{bot.name} played {reply.san}.</b></p>], ...(reply.why[0] ? [[4, <p>{reply.why[0]}</p>]] : [])] as Note[] : []),
      ...(danger && myTurn && talk ? [[1, <p class="threat"><b>Watch out.</b> {danger.text}</p>]] as Note[] : []),
      ...(!said && !hint && !over && !reply ? [[1, <h2>{plies.length ? 'Your move' : focus ? 'Your one job' : me === 'w' ? 'You are White. Make your first move' : 'You are Black'}</h2>], [focus ? 1 : 5, <p class={focus ? 'say' : ''}>{focus ? focus.say : 'Look for checks, captures and threats, yours and theirs.'}</p>]] as Note[] : []),
      ...(plies.some((p) => p.mine && p.ex) ? [[8, <Flow plies={plies} />]] as Note[] : []),
      ...(named ? [[10, <p class="opening">{named}</p>]] as Note[] : []),
    ]
  const resign = <Resign onYes={() => { live.current.id++; setMenu(false); setBusy(false); setAsk(false); plies.length > 1 ? finish(plies, 0, 'You resigned') : (update(() => ({ match: undefined })), focus ? go('home') : again(null)) }} />

  return <main class="stage">
    <h1 class="sr">You against {bot.name}</h1>
    <header><button class="back" aria-label={over ? 'Pick another rival' : 'Leave, your game is saved'} onClick={() => (focus ? go('home') : over || setup.fen ? again(null) : go('home'))}>&lt;</button><Face bot={bot} /><p><b>{bot.name}</b><small role="status">{status}</small></p>{set.evalBar && set.voice !== 'quiet' && <EvalBar cp={cp} side={me} />}</header>
    <div class="play"><Board fill fen={shown} side={me} last={lastU ? arrowOf(lastU) : null} mover={!demo && view === null && myTurn && !busy && !ask && !guard ? me : null} onMove={play} marks={marks} badges={badges} outlooks={set.outlook} arrows={arrows} blast={blast} /></div>
    <div class="strip">{list}</div>
    <div class={'coach ' + (guard ? 'warn' : over ? 'hot' : '')}><EngineNote />{bot.maia && <HumanNote />}
      {oops ? <div class="notice" role="alert"><p>{oops}</p>{!myTurn && !over && <Btn onClick={() => rival(plies)}>Try again</Btn>}</div> : <Fit notes={notes} />}</div>
    <div class="acts">
      {demo ? <><Btn onClick={() => setDemo({ ...demo, i: 0 })}>Replay</Btn><Btn kind="primary" onClick={() => setDemo(null)}>Back to the game</Btn></>
        : guard ? <><Btn kind="primary" onClick={() => { setHelped(true); setGuard(null) }}>Let me rethink</Btn><Btn onClick={() => play(guard.uci, true)}>Play it anyway</Btn></>
        : ask && !viewed ? <><Btn kind="primary" onClick={undo}>Try again</Btn><Btn onClick={() => { setAsk(false); rival(plies) }}>Show me and play on</Btn></>
        : over && view === null && focus ? <><Btn kind="primary" onClick={onward}>Continue your path</Btn>{verdict && verdict.ply >= 0 ? <Btn onClick={() => setView(verdict.ply)}>See that move</Btn> : done && <Btn onClick={() => go('review/' + done.id)}>Review</Btn>}</>
        : over && view === null ? <><Btn kind="primary" onClick={() => go('review')}>Review</Btn><Btn onClick={() => again({ ...setup, resume: undefined, side: setup.fen ? me : me === 'w' ? 'b' : 'w' })}>Rematch</Btn><Btn onClick={() => again(null)}>New rival</Btn></>
        : <><span class="step"><button aria-label="Previous move" disabled={cur < 1} onClick={() => look(cur - 1)}>&lt;</button><button aria-label="Next move" disabled={view === null} onClick={() => look(cur + 1)}>&gt;</button></span>
          {view !== null ? <Btn kind="primary" onClick={() => setView(null)}>Back to now</Btn> : test ? <Btn disabled onClick={() => {}}>No help in tests</Btn> : <><Btn onClick={giveHint} disabled={!myTurn || busy}>{hint ? 'More help' : 'Hint'}</Btn><Btn onClick={undo} disabled={!plies.some((p) => p.mine)}>Take back</Btn></>}</>}
      {!guard && !demo && !(over && view === null) && !(ask && !viewed) && <Btn onClick={() => setMenu(true)}>More</Btn>}
    </div>
    {menu && <div class="sheet" role="dialog" aria-label="More about this game" onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}><div class="row"><Btn kind="primary" onClick={() => setMenu(false)}>Back to the board</Btn>{!over && resign}</div>
      {list}{card && <Panel><Explain ex={card.ex} san={card.san} hideBetter={ask && !viewed} onLine={viewed || ask ? undefined : (pv, from) => { setMenu(false); showLine(pv, from) }} /></Panel>}
      {reply && !over && <Panel><h2>{bot.name} played {reply.san}</h2>{reply.why.map((w) => <p key={w}>{w}</p>)}</Panel>}<Helpers /></div>}
  </main>
}

type Note = [priority: number, body: preact.ComponentChildren]
/** Shows as much coaching as fits without scrolling, dropping the least important lines first. */
function Fit({ notes }: { notes: Note[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const fit = () => {
    const el = ref.current; if (!el) return
    const kids = [...el.children] as HTMLElement[], order = kids.map((k, i) => [k, notes[i]?.[0] ?? 0, i] as const).sort((a, b) => b[1] - a[1] || b[2] - a[2])
    el.classList.remove('tiny'); for (const k of kids) k.hidden = false
    const over = () => el.scrollHeight > el.clientHeight + 1
    for (const [k, p] of order) { if (!over()) return; if (p >= 3) k.hidden = true }
    if (over()) el.classList.add('tiny')
    for (const [k, p] of order) { if (!over()) return; if (p === 2) k.hidden = true }
  }
  useLayoutEffect(fit)
  useEffect(() => { const ro = new ResizeObserver(fit); ro.observe(ref.current!); document.fonts?.ready.then(fit); return () => ro.disconnect() }, [notes])
  return <div class="fit" ref={ref} aria-live="polite">{notes.map(([, n], i) => <div key={i}>{n}</div>)}</div>
}

const WEIGHT: Record<Verdict, number> = { book: 4, best: 5, great: 5, good: 4, inaccuracy: 3, mistake: 2, blunder: 1 }
/** The shape of your game so far: one block per move, tall is strong. */
function Flow({ plies }: { plies: Ply[] }) {
  const mine = plies.filter((p) => p.mine && p.ex)
  if (!mine.length) return null
  const slip = mine.findLastIndex((p) => isError(p.ex!.verdict)), run = mine.length - 1 - slip
  return <div class="flow"><div aria-hidden="true">{mine.slice(-24).map((p, i) => <i key={i} class={'v ' + p.ex!.verdict} style={{ height: WEIGHT[p.ex!.verdict] * 6 + 'px' }} />)}</div>
    <p>{run >= 2 ? `${run} solid moves in a row` : run === 1 ? 'Solid move. Build on it' : 'Slow down and check what is loose'}</p></div>
}

const HELPERS: { key: 'loose' | 'prizes' | 'outlook' | 'grades'; kinds: GlyphKind[]; label: string; what: string }[] = [
  { key: 'loose', kinds: ['danger'], label: 'In danger', what: 'Your piece can be taken for a loss' },
  { key: 'prizes', kinds: ['prize'], label: 'Free piece', what: 'You can win this. Appears after 8 seconds' },
  { key: 'outlook', kinds: ['safe', 'risk'], label: 'Safe squares', what: 'Pick up a piece: a cross means it gets taken there, a diamond means it wins something' },
  { key: 'grades', kinds: ['best', 'mistake'], label: 'Move grades', what: 'How good your last move was' },
]
/** Doubles as the legend and the switches. */
function Helpers() {
  const set = useStore().settings, on = HELPERS.filter((h) => set[h.key]).length
  return <details class="helpers"><summary><b>Board helpers</b><span>{HELPERS.map((h) => set[h.key] && h.kinds.map((k) => <Glyph key={k} kind={k} />))}</span><small>{on} of {HELPERS.length} on</small></summary>
    {HELPERS.map((h) => <button key={h.key} aria-pressed={set[h.key]} onClick={() => setSettings({ [h.key]: !set[h.key] } as Partial<Settings>)}><span>{h.kinds.map((k) => <Glyph key={k} kind={k} />)}</span><span><b>{h.label}</b><small>{h.what}</small></span><em>{set[h.key] ? 'On' : 'Off'}</em></button>)}
    <p class="quiet">Turn these off one at a time as you start seeing them yourself.</p></details>
}

function Resign({ onYes }: { onYes: () => void }) {
  const [sure, set] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => set(false), 4000); return () => clearTimeout(t) }, [sure])
  return <Btn kind={sure ? 'danger' : ''} onClick={() => (sure ? onYes() : set(true))}>{sure ? 'Tap again to resign' : 'Resign'}</Btn>
}
export const arrowOf = (u: string) => ({ from: u.slice(0, 2), to: u.slice(2, 4) })

export function Moves({ plies, view, pick, first = 'w' }: { plies: Ply[]; view: number | null; pick: (i: number) => void; first?: Color }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = ref.current; if (el && view === null) el.scrollLeft = el.scrollWidth }, [plies.length])
  const cur = view ?? plies.length - 1, off = first === 'b' ? 1 : 0
  if (!plies.length) return null
  return <nav class="moves" aria-label="Moves"><button onClick={() => pick(Math.max(0, cur - 1))} aria-label="Previous move">&lt;</button><div ref={ref}>{plies.map((p, i) => <button key={i} class={p.ex && isError(p.ex.verdict) ? p.ex.verdict : ''} aria-current={i === cur} onClick={() => pick(i)}>{p.ex && isError(p.ex.verdict) && <Glyph kind={p.ex.verdict} size={16} />}{(i + off) % 2 === 0 ? `${(i + off) / 2 + 1}. ` : ''}{p.san}</button>)}</div><button onClick={() => pick(Math.min(plies.length - 1, cur + 1))} aria-label="Next move">&gt;</button></nav>
}
