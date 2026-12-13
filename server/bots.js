// Deliberate boundary: a table policy accepts a seat view and remembered
// public play. No policy receives the engine state, a hidden answer key,
// a pending rival move, an opponent's private cards, or the shuffle.
import { crownPair } from '../public/crown-pair.js'
import { seals } from '../public/seals.js'
import { seenTiles } from '../public/patterns.js'
import { choose, numbers, movementMemory } from './bots-common.js'
import { memoryRead } from './bots-memory.js'
import { duel } from './bots-duels.js'
import { board } from './bots-boards.js'
import { puzzle } from './bots-puzzles.js'

const published = new Set([
  'crown',
  'stairs',
  'weights',
  'veil',
  'gems',
  'bound',
  'bid',
  'bells',
  'bingo',
  'small',
])

// Capture only events that a player could remember from the table. For
// simultaneous commitments this is called only after the whole round resolves.
export function recall(s, i, id, shown, reveal) {
  if (reveal && published.has(s.id)) {
    // Over / Under publishes the used card, not the guest's prediction.
    const row = reveal.map((k) => (s.id === 'small' ? +k >> 1 : +k))
    if (s.id === 'veil') {
      // The claim and true seal are both public after the two locks.
      // The engine may already have dealt the next round.
      row.push(shown.declaration ?? -1, seals.indexOf(s.log[0].split('  ·  ')[1]))
    }
    if (s.id === 'bingo') row.push(shown.cells.findIndex((c) => c.lit))
    ;(s.recalled ??= []).push(row)
  } else if (reveal && s.id === 'memory' && shown.overlapLow) {
    ;(s.recalled ??= []).push(memoryRead(shown, reveal))
  } else if (s.id === 'doubt') {
    // Keep one earlier public rank. The latest is still in the view.
    // Zero means this bid opened the round. A challenge starts fresh.
    const previous = shown.actions[0].id === 'check' ? 37 - shown.actions.length : 0
    s.recalled = id === 'check' ? [] : [previous]
  } else if ((s.id === 'mill' || s.id === 'goats') && id !== 'back') {
    // A movement is public only after choosing its destination. Cancelling,
    // placing a piece, or choosing an enemy for removal records nothing.
    const move = movementMemory(shown, i, id)
    if (move) {
      const prior = (s.recalled ??= [])
      prior.push(move)
      if (prior.length > 12) prior.shift()
    }
  } else if (s.id === 'pairs' && shown.cells.some((c) => c.lit)) {
    // A maximum of sixteen public coordinates. Never inspect the face-down board.
    s.recalled = [...seenTiles(s.log, s.recalled)]
  } else if (s.id === 'blind' || s.id === 'orbit') {
    ;(s.recalled ??= []).push([+id, s.id === 'blind' ? i : +shown.cells[+id].text])
  } else if (s.id === 'claim' && (id === 'check' || id === 'trust')) {
    const claim = numbers(shown.hint)[0]
    const actual = numbers(s.log[0])[0]
    // An honest eight awards eight either way. The witness cannot tell
    // which button the challenger pressed from the score or reveal.
    const checked = claim === 8 && actual === 8 ? null : id === 'check'
    ;(s.recalled ??= []).push([1 - i, claim, actual, checked])
  }
}

// Residents have slight preferences for bluffing and banking. These
// affect risk, not access to information or the rules of the table.
const profile = new Map([
  ['Silas', 0.65],
  ['Sable', 0.95],
  ['Mercer', -0.55],
  ['Mara', 0.15],
  ['Rook', 0.35],
  ['Noor', -0.35],
  ['Iris', -0.85],
  ['Sol', 0],
  ['Perrin', 0.8],
  ['Edda', -0.6],
  ['Juno', 0.55],
  ['Iona', -0.4],
  ['The Keeper', 0.12],
])
const partners = new Set([
  'relay',
  'constellation',
  'cipher',
  'lock',
  'tour',
  'seven',
  'order',
  'route',
  'maze',
  'eclipse',
])
// A forgiving opponent can miss a plan without throwing away an obvious
// result. Use the normal House assessment for these visible decisions.
function mayImprovise(v) {
  switch (v.id) {
    case 'twenty':
      return v.seat === 0
    case 'draw':
      return v.seat !== 1 || v.round !== 4
    case 'risk':
      return v.seat !== 1 || v.round !== 3
    case 'race':
      return (
        (v.seat !== 1 || v.round !== 12) &&
        v.score[v.seat] + v.strip.reduce((n, c) => n + Number(c.text), 0) < 30
      )
    case 'bound':
      return !v.splitLots || v.round !== 6
    case 'claim':
      return v.round !== 6
    case 'hunt':
    case 'oracle':
    case 'pairs':
    case 'stock':
    case 'doubt':
      return false
    case 'dice':
      return !v.actions.some((a) => v.actions.filter((b) => a.label === b.label).length >= 3)
    default:
      return true
  }
}

export function decide(v, skill, prior = [], pact) {
  if (!v.play || !v.actions.length) return
  if (v.actions.length === 1) return v.actions[0].id
  if (v.id === 'crown' && v.round === 6) {
    const pair = crownPair(
      v.score,
      v.seat,
      v.actions.map((a) => a.id),
      v.strip,
      prior,
    )
    if (pair && pair.preferred >= 0) return String(pair.options[pair.preferred].rank)
  }
  const expert = skill === 'expert' || partners.has(v.id)
  const relaxed = !expert && skill === 'relaxed'
  const ctx = { prior, pact, expert, relaxed, nerve: profile.get(v.names[v.seat]) ?? 0 }
  if (relaxed && !(v.of === 5 && v.cells) && Math.random() < 0.4) {
    const moves = v.actions.filter((a) => a.id !== 'back')
    if (moves.length && mayImprovise(v)) {
      const casual = choose(moves).id
      if (!['five', 'blind', 'stack'].includes(v.id)) return casual
      ctx.casual = casual
    }
  }
  const choice = duel(v, ctx) ?? board(v, ctx) ?? puzzle(v, ctx)
  return choice == null ? undefined : String(choice)
}
