import { games, shuffle, teams } from './games.js'
import { openTwelve, resolveTwelve, twelveGame, twelveStage, twelveConfig } from './twelve.js'
import { residents } from '../public/plan.js'
export const roster = residents.map((r) => r.name)
const playable = (id) =>
  typeof id === 'string' && Object.hasOwn(games, id) && !games[id].solo && !games[id].coop
export function configure(config = {}) {
  if (config?.format === 'twelve') return twelveConfig(config.edition)
  let playlist = Array.isArray(config.playlist) ? config.playlist.filter(playable).slice(0, 12) : []
  return {
    count: [3, 4, 5, 6, 7, 8].includes(config.count) ? config.count : 4,
    pieces: [1, 3, 5, 8].includes(config.pieces) ? config.pieces : 3,
    playlist: playlist.length ? playlist : ['crown', 'dice', 'bid'],
    duel: playable(config.duel) ? config.duel : 'stairs',
    final: playable(config.final) ? config.final : 'crown',
    group: config.group !== false,
    exile: config.exile !== false,
    knockout: config.knockout !== false,
  }
}
export function createSeason(players, config) {
  if (config?.format === 'twelve') return openTwelve(players, roster, config.edition)
  let c = configure(config),
    members = players.map(({ id, name }) => ({ id, name }))
  for (let j = 0; members.length < c.count; j++) members.push({ id: 'bot' + j, name: roster[j] })
  return {
    members: shuffle(members).map((m, j) => ({
      ...m,
      pieces: c.pieces,
      seed: j + 1,
      wins: 0,
      alive: true,
    })),
    config: c,
    day: 1,
    phase: 'main',
    log: [],
    ready: [],
    running: false,
  }
}
const active = (t) =>
  t.members
    .filter((m) => m.alive)
    .sort((a, b) => b.pieces - a.pieces || b.wins - a.wins || a.seed - b.seed)
export function stageGame(t) {
  if (t.draw) return twelveGame(t)
  const c = t.config
  return {
    complete: null,
    duel: c.duel,
    exile: 'magic',
    final: c.final,
    main: c.playlist[(t.day - 1) % c.playlist.length],
  }[t.phase]
}
export function stage(t) {
  if (t.draw) return twelveStage(t)
  let a = active(t),
    game = stageGame(t)
  if (t.phase === 'complete') return null
  if (t.phase === 'duel') return { game, pairs: [t.bottom] }
  if (t.phase === 'exile') return { game, pairs: [[t.out, 'keeper']] }
  if (t.phase === 'final') return { game, pairs: [a.map((m) => m.id)] }
  if (game === 'crown' && t.config.group) return { game, pairs: [a.map((m) => m.id)] }
  let [left, right] = teams(shuffle(a))
  return { game, pairs: left.map((p, i) => [p.id, right[i]?.id || 'keeper']) }
}
function dayEnd(t, returns = false) {
  let m = t.members.find((m) => m.id === t.out)
  if (returns) {
    m.pieces = Math.max(2, m.pieces)
    m.returned = true
    t.log.unshift(m.name + ' escaped exile with ' + m.pieces + ' pieces.')
  } else {
    m.alive = false
    t.log.unshift(m.name + ' was eliminated on day ' + t.day + '.')
  }
  t.day++
  t.phase = active(t).length === 2 ? 'final' : 'main'
}
export function resolveStage(t, results) {
  if (t.draw) return resolveTwelve(t, results)
  t.ready = []
  t.running = false
  const member = (id) =>
    t.members.find((m) => m.id === id) || { name: 'The Keeper', seed: 999, pieces: 0, wins: 0 }
  for (let { ids, winner, score } of results) {
    if (ids.length > 2) {
      const top = Math.max(...score),
        low = Math.min(...score)
      if (top !== low)
        ids.forEach((id, i) => {
          const player = member(id)
          if (score[i] === top) {
            player.pieces += 2
            player.wins++
          }
          if (score[i] === low) player.pieces = Math.max(0, player.pieces - 1)
        })
      t.log.unshift(
        'Day ' +
          t.day +
          ' · Crown & Ash   /   ' +
          ids.map((id, i) => member(id).name + ' ' + score[i]).join(' · '),
      )
      continue
    }
    let [a, b] = ids.map(member)
    let tie = winner === -1
    if (tie)
      winner =
        t.phase === 'exile'
          ? 1
          : a.pieces !== b.pieces
            ? +(a.pieces < b.pieces)
            : a.wins !== b.wins
              ? +(a.wins < b.wins)
              : +(a.seed > b.seed)
    let w = member(ids[winner]),
      l = member(ids[1 - winner])
    t.log.unshift(
      'Day ' +
        t.day +
        ' · ' +
        w.name +
        (tie && t.phase === 'main' ? ' drew with ' : ' beat ') +
        l.name +
        (tie && t.phase !== 'main' ? ' on tiebreak.' : '.'),
    )
    if (t.phase === 'main') {
      if (!tie) {
        w.pieces += 2
        w.wins++
        l.pieces = Math.max(0, l.pieces - 1)
      }
    } else if (t.phase === 'duel') {
      w.pieces++
      t.out = l.id
    } else if (t.phase === 'exile') {
      dayEnd(t, winner === 0)
      return
    } else if (t.phase === 'final') {
      t.winner = w.id
      t.phase = 'complete'
      l.alive = false
      return
    }
  }
  if (t.phase === 'main') {
    t.bottom = active(t)
      .slice(-2)
      .map((m) => m.id)
    if (t.config.knockout) {
      t.phase = 'duel'
      return
    }
    t.out = t.bottom[1]
  }
  if (t.config.exile && !member(t.out).returned) t.phase = 'exile'
  else dayEnd(t)
}
