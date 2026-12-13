import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, play } from '../server/games.js'
import { beginRecord, recordMove, completeRecord, playerRecord } from '../server/records.js'
import { coach } from '../public/coach.js'
import { lesson } from '../public/patterns.js'
import { poker, trio } from '../public/scoring.js'
function record(id, setup, moves) {
  const users = { one: {}, two: {} }
  const m = { s: start(id), ids: ['one', 'two'], human: true }
  setup(m.s)
  m.record = beginRecord(m, users)
  for (const [i, move] of moves) assert.ok(recordMove(m, i, String(move), 'human'))
  const row = completeRecord('private', m, users)
  return m.ids.map((u) => playerRecord(row, u))
}
function note(r, i = 0) {
  return coach(r, r.events[i], i)
}
test('Coach uses only the participant’s event, never a missing or sealed outcome', () => {
  const [a, b] = record('bells', () => {}, [
    [0, 3],
    [1, 1],
    [0, 7],
  ])
  assert.match(note(a, 0), /17 seconds/)
  assert.equal(note(a, 1), '')
  assert.equal(coach(a, b.events[0], 0), '')
  assert.equal(coach(a, undefined, 3), '')
  const earlier = note(a, 0)
  a.events[1].id = '19'
  assert.equal(note(a, 0), earlier)
})
test('Ticker coaching distinguishes quoted prices from shared earnings and unchosen firms', () => {
  const [a] = record(
    'stock',
    (s) => {
      delete s.warrants
      s.prices = [
        [5, 9, 2],
        [9, 2, 5],
        [2, 5, 9],
      ]
    },
    [
      [0, 1],
      [1, 1],
      [0, 1],
      [1, 2],
    ],
  )
  assert.deepEqual(a.events[0].after.score, [4, 4])
  assert.match(note(a), /Salt was quoted at nine.*four each when shared.*day 4/)
  assert.deepEqual(a.events[1].after.score, [6, 9])
  assert.match(note(a, 1), /Silk was quoted at nine.*day 5/)
})
test('Board tips respect turn order, masked ownership, board edges and stack heights', () => {
  const [a] = record(
    'five',
    (s) => {
      for (let i = 0; i < 4; i++) s.b[11 + i] = 1
    },
    [[0, 0]],
  )
  assert.match(note(a), /E2.*blocked/)
  const [fork] = record('five', (s) => s.b.fill(0, 1, 4), [[0, 13]])
  assert.match(note(fork), /^E1 would have opened winning lines at A1 and F1/)
  const [orbit] = record(
    'orbit',
    (s) => {
      s.b[0] = 1
      s.value[1] = 5
    },
    [[0, 1]],
  )
  assert.match(note(orbit), /flank this tile from C1.*5 points/)

  const [b] = record(
    'five',
    (s) => {
      for (let i = 0; i < 4; i++) s.b[7 + i] = 0
    },
    [[0, 11]],
  )
  assert.match(note(b), /^G1 would have/)
  const [, masked] = record('blind', () => {}, [
    [0, 4],
    [1, 9],
    [0, 5],
    [1, 10],
    [0, 6],
    [1, 11],
    [0, 7],
    [1, 12],
  ])
  assert.match(note(masked, 3), /two winning squares/)
  assert.doesNotMatch(note(masked, 3), /completed a line/)
  masked.partial = true
  assert.equal(note(masked, 3), '')
  const [, stack] = record('stack', () => {}, [
    [0, 2],
    [1, 2],
  ])
  assert.match(note(stack), /stack to 2/)
})
test('Morris distinguishes two stones in placement, the right to fly and a winning removal', () => {
  // Black moves between D1 and D2, closing a different mill each time.
  const path = [
    31, 0, 45, 6, 22, 3, 31, 36, 8, 18, 12, 32, 42, 38, 21, 36, 23, 48, 17, 27, 18, 22, 36, 3, 10, 32,
    36, 22, 10, 3, 17, 22, 36, 3, 10, 38, 45, 38, 10, 3, 23,
  ]
  function removal(at, limit = false) {
    const [, r] = record(
      'mill',
      (s) => {
        for (const k of path.slice(0, at)) assert(play(s, s.turn, String(k)))
        if (limit) s.round = 180
      },
      [[1, path[at]]],
    )
    return r
  }
  const early = removal(6)
  assert.equal(early.score[0], 2)
  assert.doesNotMatch(note(early), /won|fly/)
  const flight = removal(35)
  assert.equal(flight.score[0], 3)
  assert.match(note(flight), /D6.*three.*fly/)
  const draw = removal(35, true)
  assert.equal(draw.winner, -1)
  assert.match(note(draw), /turn limit/)
  const last = removal(path.length - 1)
  assert.equal(last.winner, 1)
  assert.match(note(last), /C4.*two.*won/)
  assert.doesNotMatch(note(last), /would have/)
})
test('Bagh-Chal reviews a fifth capture only when the tiger commits to a destination', () => {
  const moves = []
  for (const from of [0, 2, 0, 2]) moves.push([0, 1], [1, from], [1, 2 - from])
  moves.push([0, 1], [1, 4], [1, 'back'])
  for (const [tiger, to, tip] of [
    [4, 9, /tiger on A1.*jumping to C1.*won.*fifth/],
    [0, 5, /jump to C1.*won.*fifth/],
    [0, 2, /goat at B1.*fifth capture won/],
  ]) {
    const [goats, tigers] = record('goats', () => {}, [...moves, [1, tiger], [1, to]])
    const last = tigers.events.length - 1
    for (const i of [last - 3, last - 2, last - 1]) assert.equal(note(tigers, i), '')
    assert.match(note(tigers, last), tip)
    assert.equal(coach(goats, tigers.events[last], last), '')
    if (tiger === 4) {
      const before = tigers.events[last].before
      before.legal = before.legal.filter((k) => k !== 'back')
      assert.equal(note(tigers, last), '')
    }
  }
})
test('An unconnected diagonal cannot win Bagh-Chal', () => {
  const [, tigers] = record(
    'goats',
    (s) => {
      s.turn = 1
      s.b[0] = -1
      s.b[1] = 1
      s.b[7] = 0
      s.score = [1, 4]
      s.reserve[0] = 15
    },
    [
      [1, 4],
      [1, 9],
    ],
  )
  // B1, C2 and D3 line up, but B1 has no diagonal route.
  assert.equal(note(tigers, 1), '')
})
test('Nonterminal maze endpoints, taking a goat, and full-set arithmetic use the actual phase', () => {
  const [tour] = record('tour', () => {}, [[0, 24]])
  assert.doesNotMatch(note(tour), /reached the goal/)
  const [, goat] = record('goats', () => {}, [
    [0, 1],
    [1, 0],
    [1, 2],
  ])
  assert.equal(note(goat), '')
  assert.match(note(goat, 1), /captured the goat at B1/)
  const [gems] = record(
    'gems',
    (s) => {
      s.lots = [1, 1, 2, 0, 2, 0, 0, 1]
    },
    [
      [0, 3],
      [1, 1],
      [0, 2],
      [1, 1],
    ],
  )
  assert.match(note(gems, 1), /1 matching jewel.*3 points/)
  const [ledger] = record(
    'ledger',
    (s) => {
      s.score = [19, 13]
      s.b[0] = 8
    },
    [[0, 0]],
  )
  assert.match(note(ledger), /27.*25/)
  const [last] = record(
    'ledger',
    (s) => {
      s.b = Array.from({ length: 25 }, (_, j) => 1 + (j % 9))
    },
    [8, 7, 17, 15, 5, 0, 1].map((k, i) => [i % 2, k]),
  )
  assert.match(note(last, 2), /A1 would force.*A5/)
  assert.match(note(last, 3), /smallest legal pick reached 26/)
  const [lock] = record(
    'lock',
    (s) => {
      s.secret = [4, 5, 6]
    },
    [1, 2, 3, 1, 2, 3].map((n) => [0, n]),
  )
  assert.match(note(lock, 2), /216 possible codes to 27.*at most/)
  assert.match(note(lock, 5), /27 codes still fit.*no new information/)
})
test('The coach evaluates the shown dice and cards without the unshown hand', () => {
  const [dice] = record(
    'dice',
    (s) => {
      s.d[0] = [3, 3, 3, 6]
    },
    [
      [0, 0],
      [1, 0],
    ],
  )
  assert.match(note(dice), /Discarding 6.*three of a kind/)
  const [river] = record(
    'river',
    (s) => {
      s.deck = [0, 1, 2, 3, 4, 25, 7, 10, 12]
    },
    [
      [0, 0],
      [1, 0],
    ],
  )
  assert.match(note(river), /Discarding K♥.*straight flush/)
  const [claim] = record(
    'doubt',
    (s) => {
      s.h[0] = [2, 2, 2]
    },
    [[0, 8]],
  )
  assert.match(note(claim), /your own dice/i)
  const [keeper, spy] = record(
    'veil',
    (s) => {
      s.seal = 0
    },
    [
      [0, 1],
      [1, 1],
    ],
  )
  assert.match(note(keeper), /Spy missed.*one more/)
  assert.match(note(spy), /miss.*predicted your guess/)
})
test('Shared ranks order ace-low straights, kickers and triples consistently', () => {
  const hand = (cards) =>
    poker(
      cards.split(' ').map((pair) => 'A23456789TJQK'.indexOf(pair[0]) + 13 * 'shcd'.indexOf(pair[1])),
    )
  const ranked = [
    '2s 3s 4s 5s As',
    'Kh Ks Kd Kc 2d',
    'Ah As Ad 2c 2d',
    '2d 4d 8d Td Qd',
    'Th Jh Qh Kh Ad',
    '2h 3h 4h 5h 6d',
    'Ah 2h 3h 4h 5d',
    'As Ac Ad Kh Qd',
    'As Ac Kd Kh Qd',
    'As Ac 4d Kh Qd',
    'As Ad 4s Kd Jd',
    'As 2s 5h 8d Kh',
  ].map(hand)
  for (let i = 1; i < ranked.length; i++) assert.ok(ranked[i - 1] > ranked[i])
  assert.equal(hand('As 2s 5h 8d Kh'), hand('Kd 5d 8c Ah 2h'))
  assert.ok(trio([1, 1, 1]) > trio([4, 5, 6]))
  assert.ok(trio([1, 2, 3]) > trio([6, 6, 5]))
  assert.ok(trio([1, 1, 2]) > trio([6, 5, 3]))
  assert.equal(trio([1, 1, 4]), trio([1, 2, 2]) + 1)
})

test('An incomplete archived hand or board cannot invent advice or block the next review', () => {
  for (const [id, moves, fields] of [
    [
      'dice',
      [
        [0, 0],
        [1, 0],
      ],
      ['labels'],
    ],
    [
      'memory',
      [
        [0, 1],
        [1, 1],
      ],
      ['strip', 'memorize'],
    ],
    [
      'bound',
      [
        [0, 1],
        [1, 0],
      ],
      ['strip', 'score'],
    ],
    [
      'weights',
      [
        [0, 1],
        [1, 2],
      ],
      ['hint'],
    ],
    [
      'mill',
      [
        [0, 0],
        [1, 48],
        [0, 3],
      ],
      ['cells', 'cols', 'lit', 'lines'],
    ],
  ]) {
    const [r] = record(id, () => {}, moves)
    const e = r.events.at(-1)
    assert.ok(coach(r, e), id)
    for (const key of fields) {
      const before = { ...e.before }
      delete before[key]
      assert.equal(coach(r, { ...e, before }), '', id + ' ' + key)
    }
    assert.ok(coach(r, e), id)
  }
  const after = { answer: '3' }
  assert.equal(lesson('tower', { before: { hint: 'Evaluate' }, after }), '')
  assert.equal(lesson('sum', { before: { cells: [] }, after }), '')
})
