// Solve three finite-horizon stopping games by backward induction.
// A victory is worth +1, a loss −1, a tie 0. All future draws integrate
// over public probabilities. No random stream or private deck is used.
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync } from 'node:fs'
import { deflateRawSync } from 'node:zlib'
import { start, play } from '../server/games.js'

const path = new URL('../server/bots-stopping.js', import.meta.url)
const range = (n) => Array.from({ length: n }, (_, i) => i)
const paths = {}
const summary = {}
function create(id, turns, width, stride) {
  const choices = new Uint8Array(Math.ceil((width * turns * stride) / 8))
  const states = new Float64Array(width)
  paths[id] = choices
  let decisions = 0
  return {
    run(fn) {
      const tmp = new Float64Array(stride)
      for (let left = 1; left <= turns; left++) {
        const next = states.slice()
        for (let index = 0; index < width; index++) {
          function choice(key, roll, bank) {
            assert.ok(Number.isFinite(roll) && Math.abs(roll) <= 1.00001)
            if (!key) return (tmp[key] = roll)
            assert.ok(Number.isFinite(bank) && Math.abs(bank) <= 1.00001)
            decisions++
            const position = ((left - 1) * width + index) * stride + key
            if (roll > bank + 1e-12) choices[position >> 3] |= 1 << (position & 7)
            return (tmp[key] = Math.max(roll, bank))
          }
          next[index] = fn(index, left, states, tmp, choice)
        }
        states.set(next)
      }
      const initial = states[id === 'race' ? 0 : Math.floor(width / 2)]
      summary[id] = { turns, decisions, initialValue: +initial.toFixed(6), bytes: choices.length }
    },
  }
}

// Confirm handover, limits, bust and victory conditions against live rules.
for (const [id, rounds] of [
  ['draw', 4],
  ['risk', 3],
  ['race', 12],
]) {
  const s = start(id)
  if (id === 'draw')
    assert.deepEqual(
      s.deck.sort((x, y) => x - y),
      [0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8],
    )
  for (let t = 0; t < 2 * rounds; t++) {
    assert.equal(s.round, 1 + Math.floor(t / 2))
    assert.equal(s.turn, t % 2)
    assert.equal(s.over, false)
    s.pot = 2
    assert.ok(play(s, t % 2, 'bank'))
  }
  assert.equal(s.over, true)
  assert.equal(s.winner, -1)
}
const race = start('race')
race.score[0] = 26
race.pot = 4
assert.ok(play(race, 0, 'bank'))
assert.equal(race.winner, 0)

// Crosswind can end immediately at 30, so both totals are necessary.
create('race', 24, 900, 30).run((index, left, previous, value, pick) => {
  const mine = Math.floor(index / 30),
    other = index % 30
  function bank(pot) {
    const score = mine + pot
    if (score >= 30) return 1
    return left === 1 ? Math.sign(score - other) : -previous[30 * other + score]
  }
  for (let pot = 29 - mine; pot >= 0; pot--) {
    let roll = bank(0)
    for (let die = 2; die <= 6; die++) roll += mine + pot + die >= 30 ? 1 : value[pot + die]
    pick(pot, roll / 6, bank(pot))
  }
  return value[0]
})

// The Well and The Last Draw only need the score margin. The maximum
// possible recovery by either side limits the stored range.
function bankValue(previous, left, margin, limit) {
  return (pot) => {
    const next = margin + pot
    return left === 1 || Math.abs(next) > limit ? Math.sign(next) : -previous[limit - next]
  }
}

// Seven safe draws of five each, three turns per participant.
create('risk', 6, 211, 288).run((index, left, previous, value, pick) => {
  const bank = bankValue(previous, left, index - 105, 105)
  for (let draws = 7; draws >= 0; draws--) {
    for (let pot = draws; pot <= 5 * draws; pot++) {
      const key = draws * 36 + pot
      let safe = 0
      if (draws < 7) for (let die = 1; die <= 5; die++) safe += value[key + 36 + die]
      pick(key, (bank(0) * (draws + 1) + ((7 - draws) * safe) / 5) / 8, bank(pot))
    }
  }
  return value[0]
})

// Every revealed point card leaves the bag. There are always three
// voids while deciding. The visible set, not the draw order, is sufficient.
const hands = range(256).map((mask) => {
  const remaining = range(8).filter((j) => !(mask & (1 << j)))
  const pot = 36 - remaining.reduce((total, j) => total + j + 1, 0)
  return { pot, children: remaining.map((j) => mask | (1 << j)) }
})
create('draw', 8, 289, 256).run((index, left, previous, value, pick) => {
  const bank = bankValue(previous, left, index - 144, 144)
  for (let key = 255; key >= 0; key--) {
    const { pot, children } = hands[key]
    let roll = 3 * bank(0)
    for (const next of children) roll += value[next]
    pick(key, roll / (3 + children.length), bank(pot))
  }
  return value[0]
})
console.log(summary)
const tables = Object.entries(paths)
  .map(([id, data]) => {
    const encoded = deflateRawSync(data, { level: 9 }).toString('base64')
    return (
      'const ' +
      id +
      '=inflateRawSync(Buffer.from([\n' +
      encoded
        .match(/.{1,92}/g)
        .map((x) => "  '" + x + "',")
        .join('\n') +
      "\n].join(''),'base64'))"
    )
  })
  .join('\n')
const file = `// Generated by node scripts/bots-stopping.js from the public game rules.
// One bit per indexed decision. Ties favour banking.
import { inflateRawSync } from 'node:zlib'
export const stoppingStats=${JSON.stringify(summary)}
${tables}
function move(data,k) { return (data[k>>3] & (1<<(k&7)))?'roll':'bank' }
export function stopping(id,i,round,mine,other,hand) {
  if(!hand.length)return 'roll'
  const pot=hand.reduce((a,b)=>a+b,0)
  const turns=2*(stoppingStats[id].turns/2-round+1)-i
  if(id==='race')return mine+pot>=30?'bank':move(race,((turns-1)*900+mine*30+other)*30+pot)
  if(id==='risk')return move(risk,((turns-1)*211+105+mine-other)*288+hand.length*36+pot)
  const mask=hand.reduce((m,k)=>m|(1<<(k-1)),0)
  return move(draw,((turns-1)*289+144+mine-other)*256+mask)
}
`
if (process.argv.includes('--verify')) {
  assert.equal(file, readFileSync(path, 'utf8'))
  console.log('Exact stopping tables reproduction verified')
} else writeFileSync(path, file)
