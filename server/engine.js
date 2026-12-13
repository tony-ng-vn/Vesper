import { card, leader } from '../public/scoring.js'
export { card, leader }
import { studyChoice } from './rivals.js'
import { decide, recall } from './bots.js'
import { setting } from '../public/plan.js'
export const games = {}
export const seq = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i))
export const pick = (a) => a[Math.floor(Math.random() * a.length)]
export const dice = (n = 6) => Math.floor(Math.random() * n) + 1
export const sum = (a) => a.reduce((x, y) => x + y, 0)
export function shuffle(a) {
  let b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    let j = dice(i + 1) - 1
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}
export const deck = () => shuffle(seq(52))
export const bid = (a, b) => (a === b ? -1 : a > b ? 0 : 1)
export function register(id, name, genre, rules, mechanics, options = {}) {
  if (games[id]) throw Error(id)
  games[id] = { id, name, genre, rules, ...mechanics, ...options }
}
export function catalog() {
  return Object.values(games).map(({ id, name, genre, rules, solo, style, coop }) => ({
    id,
    name,
    genre,
    setting: setting(id),
    rules,
    solo,
    style,
    coop,
  }))
}
export function start(id, names = ['Ivory', 'Onyx']) {
  let s = {
    id,
    names,
    turn: 0,
    round: 1,
    score: names.map(() => 0),
    log: [],
    pending: names.map(() => null),
    rev: 0,
    over: false,
  }
  games[id].setup(s)
  return s
}
export function finish(s, winner = leader(s.score), text = '') {
  s.over = true
  s.winner = winner
  s.summary = text || s.score.join(' – ')
}
// Rules refer to seats. Only the live log substitutes player names, once.
// Keep the exact notice for this revision outside the saved state. Two
// consecutive resolutions may print the same text once the log is full.
const latest = new WeakMap()
export const seatLabel = (i) => 'Seat ' + (i + 1)
export function reviewNote(s, rev) {
  const line = latest.get(s)
  if (line && line.rev === rev) return line.text
}
export function note(s, text) {
  latest.set(s, { rev: s.rev, text })
  s.log.unshift(text.replace(/\bSeat (\d+)\b/g, (label, seat) => s.names[seat - 1] ?? label))
  s.log.length = Math.min(6, s.log.length)
}
export const active = (s, i) =>
  !s.over &&
  Number.isInteger(i) &&
  i >= 0 &&
  i < s.names.length &&
  (s.turn === -1 ? s.pending[i] === null : s.turn === i)
export const act = (id, label, kind) => ({ id: String(id), label: String(label), kind })
export function view(s, i) {
  let g = games[s.id],
    play = active(s, i),
    out = g.view(s, i)
  return {
    id: s.id,
    names: s.names,
    round: s.round,
    score: s.score,
    log: s.log,
    turn: s.turn,
    seat: i,
    rev: s.rev,
    over: s.over,
    winner: s.winner,
    summary: s.summary,
    play,
    ...out,
    ...(s.skill ? { skill: s.skill } : {}),
    ...(s.turn === -1 && s.pending[i] != null
      ? { sealed: s.pending[i], sealedLabel: out.actions?.find((a) => a.id === s.pending[i])?.label }
      : {}),
    actions: play ? out.actions || [] : [],
  }
}
function botChoice(s, v, skill, reportDraw) {
  if (!v.actions.length) return
  const plan = s.prepared?.[v.seat]
  const id =
    (plan && studyChoice(v, s.recalled || [], plan, reportDraw)) ??
    decide(v, skill, s.recalled, s.id === 'pact' ? s.history : undefined)
  return v.actions.find((a) => a.id === id) ?? pick(v.actions)
}
export function bot(s, i, skill = s.skill) {
  return botChoice(s, view(s, i), skill)?.id
}
export function play(s, i, id, capture) {
  return typeof id === 'string' && perform(s, i, id, capture)
}
// Synthetic comparisons can give report consultation its own stream.
// The live house supplies no override and keeps its normal random draws.
export function playBot(s, i, capture, reportDraw) {
  return perform(s, i, undefined, capture, reportDraw)
}
// Build one fresh seat projection for decision, legality and recording.
// Sealed choices can change between revisions, so never reuse a past view.
function perform(s, i, id, capture, reportDraw) {
  if (!active(s, i)) return false
  const g = games[s.id]
  const shown = capture || id === undefined ? view(s, i) : g.view(s, i)
  const choice =
    id === undefined
      ? botChoice(s, shown, s.skill, reportDraw)
      : shown.actions?.find((a) => a.id === id)
  if (!choice) return false
  id = choice.id
  capture?.(shown, choice)
  let moves
  if (s.turn === -1) {
    s.pending[i] = id
    if (s.pending.includes(null)) return true
    moves = s.pending
    s.pending = s.names.map(() => null)
    g.resolve(s, moves)
  } else g.move(s, i, id)
  recall(s, i, id, shown, moves)
  s.rev++
  return true
}
export const grid = (n, values, legal, decor = {}) => ({
  cols: n,
  cells: values.map((text, i) => ({ text: String(text ?? ''), id: String(i), ...decor[i] })),
  actions: legal.map((i) => act(i, i + 1, 'cell')),
})
export const matchPoint = (s, w, n = 1) => {
  if (w >= 0) s.score[w] += n
}
export const teams = (players) => [
  players.filter((_, i) => i % 2 === 0),
  players.filter((_, i) => i % 2),
]
export const clock = (seconds) => Date.now() + seconds * 1000
