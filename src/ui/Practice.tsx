import { useEffect } from 'preact/hooks'
import { act, CHAPTERS, currentStage, STAGES } from '../core/path'
import { THEMES } from '../core/puzzles'
import { dueCards, setSettings, useStore } from '../core/store'
import { Btn, Pips, Screen, go } from './bits'
import { Lock } from './Path'
import { skillMap } from './Progress'

/** The chapter where the path first uses something, so the hub and the path open together. */
function chapterOf(route: string): number {
  const [kind, id] = route.split('/')
  const hit = STAGES.find((x) => [...x.practice, x.test].some((t) => (kind === 'puzzles' ? t.kind === 'puzzles' && THEMES.find((h) => h.id === id)!.match.some((m) => t.themes!.includes(m)) : kind === 'vision' ? true : (t.id ?? t.lesson) === id)))
  return hit?.chapter.n ?? (kind === 'openings' ? 4 : 6)
}
export function Practice() {
  const s = useStore(), at = (currentStage(s) ?? STAGES.at(-1)!).chapter.n, due = dueCards(s).length, all = !!s.settings.openAll
  useEffect(() => act((p) => ({ ...p, from: undefined })), [])
  const groups = skillMap(s, true).map((g) => ({ ...g, items: g.items.map((i) => ({ ...i, n: chapterOf(i.route) })) }))
  const shut = groups.some((g) => g.items.some((i) => i.n > at && !i.level.n))
  return <Screen title="Practice" sub="Extra training on anything you like. The path tells you what matters most.">
    <section class="panel"><h2>Quick start</h2><div class="hub"><button onClick={() => go('puzzles')}><span><b>Mixed puzzles</b><small>Picked for your level</small></span></button><button onClick={() => go('puzzles/mine')}><span><b>Your own mistakes</b><small>{due ? `${due} ready` : 'All caught up'}</small></span></button></div></section>
    {groups.map((g) => <section class="panel" key={g.name}><h2>{g.name}</h2><div class="hub">{g.items.map((i) => { const open = all || i.n <= at || i.level.n > 0
      return <button key={i.route} disabled={!open} onClick={() => go(i.route)}><span><b>{i.name}</b>{!open && <small>Opens in chapter {i.n}: {CHAPTERS[i.n - 1].title.toLowerCase()}</small>}</span>{open ? <Pips level={i.level} label={false} /> : <Lock />}</button> })}</div></section>)}
    {(shut || all) && <Btn kind="small" onClick={() => setSettings({ openAll: !all })}>{all ? 'Follow the path order again' : 'Show everything'}</Btn>}
  </Screen>
}
