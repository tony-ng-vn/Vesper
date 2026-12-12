import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bot, catalog, play, start, view } from '../server/games.js'
import { decide } from '../server/bots.js'
import { solveQuestion } from '../server/bots-puzzles.js'
import { mixture } from '../server/bots-mix.js'
import { openings, reply, training as crownTraining } from '../server/bots-crown.js'
import { bellPolicy, training as bellsTraining } from '../server/bots-bells.js'
const levels = ['relaxed', 'house', 'expert']
function seeded(seed, fn) {
  const original = Math.random
  let state = seed
  Math.random = () => {
    state = (Math.imul(1664525, state) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
  try {
    return fn()
  } finally {
    Math.random = original
  }
}
test('Every policy chooses legal actions directly in all 61 games, even during multi-step turns', () => {
  for (const level of levels)
    seeded(20261212, () => {
      for (const { id } of catalog()) {
        const s = start(id)
        s.skill = level
        for (let j = 0; j < 650 && !s.over; j++) {
          const i = active(s, 0) ? 0 : 1,
            v = view(s, i),
            snapshot = JSON.stringify(s)
          const choice = decide(v, level, s.recalled, s.id === 'pact' ? s.history : undefined)
          assert.equal(JSON.stringify(s), snapshot, id)
          assert.equal(v.skill, level)
          assert.ok(
            v.actions.some((a) => a.id === choice),
            JSON.stringify([level, id, i, choice, v]),
          )
          assert.ok(play(s, i, choice), id)
        }
        assert.ok(s.over, id)
        if (
          [
            'cube',
            'relay',
            'eclipse',
            'maze',
            'order',
            'cipher',
            'lock',
            'tour',
            'seven',
            'route',
            'constellation',
          ].includes(id)
        ) {
          if (id === 'cube' && level === 'expert') assert.equal(s.score[0], s.score[1])
          if (id !== 'cube') assert.equal(s.winner, 0, id)
        }
      }
    })
})
test('A sealed action and its label survive a save privately, with no effect on a rival policy', () => {
  seeded(2001, () => {
    for (const { id } of catalog()) {
      const s = start(id)
      if (s.turn !== -1) continue
      const before = JSON.stringify(view(s, 1)),
        expected = seeded(42, () => bot(s, 1, 'expert'))
      const action = view(s, 0).actions.at(-1)
      assert.ok(play(s, 0, action.id))
      const save = JSON.parse(JSON.stringify(s))
      assert.equal(view(save, 0).sealed, action.id)
      assert.equal(view(save, 0).sealedLabel, action.label)
      assert.equal(JSON.stringify(view(save, 1)), before, id)
      assert.equal(save.recalled, undefined, id)
      assert.equal(
        seeded(42, () => bot(save, 1, 'expert')),
        expected,
        id,
      )
    }
  })
})
test('Quiz solvers derive all answers from the visible question and choices', () => {
  seeded(31, () => {
    let topics = 0
    for (const { id } of catalog()) {
      if (!start(id).q) continue
      topics++
      for (let run = 0; run < 100; run++) {
        const s = start(id),
          v = view(s, 1)
        assert.equal(String(solveQuestion(v)), s.answer, id)
        const answer = seeded(run, () => bot(s, 1, 'expert'))
        s.answer = 'not an answer'
        assert.equal(
          seeded(run, () => bot(s, 1, 'expert')),
          answer,
          id,
        )
      }
    }
    assert.equal(topics, 12)
  })
})
test('Changing a hidden hand, secret or future lot order cannot alter a fixed public observation or action', () => {
  for (const [id, seat, alter] of [
    [
      'claim',
      1,
      (s) => {
        s.h[0] = [1]
      },
    ],
    [
      'doubt',
      0,
      (s) => {
        s.h[1] = [6, 6, 6]
      },
    ],
    [
      'river',
      0,
      (s) => {
        s.deck.splice(6, 3, 40, 41, 42)
      },
    ],
    [
      'formula',
      0,
      (s) => {
        s.h[1] = [2, 3, 4, 5, 6]
      },
    ],
    [
      'stock',
      0,
      (s) => {
        s.prices = s.prices.map((a) => a.slice().reverse())
      },
    ],
    [
      'veil',
      1,
      (s) => {
        s.seal = (s.seal + 1) % 3
      },
    ],
    [
      'bingo',
      0,
      (s) => {
        s.lots = [s.lots[0], ...s.lots.slice(1).reverse()]
      },
    ],
    [
      'hunt',
      0,
      (s) => {
        s.target = (s.target + 11) % 36
      },
    ],
    [
      'pairs',
      0,
      (s) => {
        s.b = s.b.slice().reverse()
      },
    ],
    [
      'relay',
      0,
      (s) => {
        s.solution = []
      },
    ],
    [
      'order',
      0,
      (s) => {
        s.seq = s.seq.slice().reverse()
      },
    ],
    [
      'lock',
      0,
      (s) => {
        s.secret = s.secret.slice().reverse()
      },
    ],
    [
      'oracle',
      0,
      (s) => {
        s.secret[1] = (s.secret[1] % 24) + 1
      },
    ],
    [
      'draw',
      0,
      (s) => {
        s.deck = s.deck.slice().reverse()
      },
    ],
  ]) {
    const s = start(id)
    if (id === 'claim') play(s, 0, '9')
    const v0 = JSON.stringify(view(s, seat))
    const before = seeded(110, () => levels.map((level) => bot(s, seat, level)))
    alter(s)
    assert.equal(JSON.stringify(view(s, seat)), v0, id)
    assert.deepEqual(
      seeded(110, () => levels.map((level) => bot(s, seat, level))),
      before,
      id,
    )
  }
})
test('Keeper signals belong only to a genuine bot, stay fixed during a round and can be false', () => {
  const kinds = new Set()
  seeded(17, () => {
    for (let k = 0; k < 40; k++) {
      const s = start('veil')
      s.botSeats = [false, true]
      assert.equal(view(s, 1).declaration, undefined)
      assert.equal(view(s, 0).declaration, undefined)
      play(s, 0, '0')
      play(s, 1, '1')
      const spy = view(s, 0),
        keeper = view(s, 1)
      assert.equal(spy.declaration, keeper.declaration)
      assert.equal(spy.prompt, keeper.prompt)
      assert.match(spy.prompt, /Keeper claims (Sun|Moon|Star)/)
      assert.doesNotMatch(spy.hint, /True seal/)
      kinds.add(spy.declaration === s.seal)
      play(s, 1, '2')
      assert.equal(view(s, 0).declaration, spy.declaration)
    }
  })
  assert.equal(kinds.size, 2)
})
test('Model weights cover all openings and second turns and stay within each budget', () => {
  assert.equal(Object.keys(openings).length, 720)
  let second = 0
  for (const [key, weights] of Object.entries(openings)) {
    assert.deepEqual(
      key
        .split(',')
        .map(Number)
        .sort((a, b) => a - b),
      [-4, -2, 1, 2, 3, 4, 5],
    )
    assert.equal(weights.length, 7)
    assert.ok(weights.some((w) => w > 0))
    for (let own = 1; own <= 7; own++)
      for (let rival = 1; rival <= 7; rival++) {
        const row = reply(key.slice(2), own, rival)
        assert.equal(row.length, 6)
        assert.ok(row.some((w) => w > 0))
        second++
      }
  }
  assert.equal(second, crownTraining.secondStates)
  let count = 0
  for (let n = 1; n <= 7; n++)
    for (let margin = -7; margin <= 7; margin++) {
      if (Math.abs(margin) > Math.min(n, 7 - n)) continue
      for (let a = 0; a <= 20; a++)
        for (let b = 0; b <= 20; b++) {
          const policy = bellPolicy(n, margin, a, b)
          assert.equal(policy.length, a + 1)
          assert.ok(policy.some((w) => w > 0))
          assert.ok(policy.every((w, j) => j <= b + 1 || w === 0))
          count++
        }
    }
  assert.equal(count, bellsTraining.states)
  assert.ok(bellsTraining.averageGap < 0.002)
  assert.equal(bellPolicy(7, 2, 20, 20), undefined)
  assert.ok(crownTraining.averageGap < 0.01)
})
test('Simultaneous search mixes on equal counterplay and detects a winning move', () => {
  const fair = mixture([
    [1, -1],
    [-1, 1],
  ])
  assert.ok(Math.abs(fair.value) < 1e-8 && Math.abs(fair.policy[0] - 0.5) < 1e-8)
  const winning = mixture([
    [-4, -1],
    [1, 3],
  ])
  assert.ok(winning.policy[1] > 0.99)
  const s = start('bells')
  s.round = 7
  s.money = [15, 3]
  assert.equal(bot(s, 0, 'expert'), '4')
})
test('Group Crown avoids deterministic lockstep and keeps every simultaneous choice private', () => {
  seeded(1709, () => {
    let awarded = 0
    for (let match = 0; match < 12; match++) {
      const s = start(
        'crown',
        Array.from({ length: 8 }, (_, i) => 'Member ' + i),
      )
      for (let r = 0; r < 7; r++) {
        const before = JSON.stringify(view(s, 7))
        for (let i = 0; i < 8; i++) {
          if (i === 7) assert.equal(JSON.stringify(view(s, 7)), before)
          assert.ok(play(s, i, bot(s, i)))
        }
        if (s.reveal.winner !== -1) awarded++
      }
      assert.ok(s.over)
    }
    assert.ok(awarded >= 20, awarded)
  })
})
test('Tactical replies finish a line, jump a goat and reset the quiet-turn clock after a capture', () => {
  const s = start('five')
  for (const k of [0, 11, 1, 12, 2, 13, 3, 14]) play(s, s.turn, String(k))
  assert.equal(bot(s, 0, 'expert'), '4')
  const t = start('goats')
  play(t, 0, '1')
  t.quiet = 59
  assert.equal(bot(t, 1, 'expert'), '0')
  play(t, 1, '0')
  assert.equal(bot(t, 1, 'expert'), '2')
  play(t, 1, '2')
  assert.equal(t.quiet, 0)
  assert.equal(t.over, false)
  assert.deepEqual(t.score, [0, 1])
})
test('Rolling Die keeps the visible face upright and reaches an independently enumerated best sum', () => {
  function visit(x, y, up, north, east) {
    if (!x && !y) return 0
    return Math.max(
      x ? 7 - east + visit(x - 1, y, 7 - east, north, up) : 0,
      y ? north + visit(x, y - 1, north, 7 - up, east) : 0,
    )
  }
  const expected = visit(4, 4, 1, 2, 3)
  const s = start('cube')
  while (!s.over) {
    const v = view(s, s.turn)
    assert.deepEqual(v.faces, s.faces)
    assert.equal(v.cells[s.pos].text, '⚀⚁⚂⚃⚄⚅'[s.faces[0] - 1])
    assert.ok(v.cells[s.pos].lit)
    assert.ok(play(s, s.turn, bot(s, s.turn, 'expert')))
  }
  assert.deepEqual(s.score, [expected, expected])
})
test('High Ground can finish by covering and recognises a permanent opposing anchor', () => {
  const s = start('stack')
  for (const k of [0, 3, 1, 9, 2, 14]) assert.ok(play(s, s.turn, String(k)))
  assert.equal(bot(s, 0, 'expert'), '3')
  s.stack[3] = [1, 0, 1]
  assert.notEqual(bot(s, 0, 'expert'), '3')
  // The other three visible positions are complete except for one exposed
  // stack. Filling the fourth cell would simply let the rival cover it.
  s.stack = s.stack.map(() => [])
  s.b = s.b.map(() => -1)
  for (let j = 0; j < 3; j++) {
    s.stack[j] = j === 1 ? [1] : [1, 0, 1]
    s.b[j] = 1
  }
  assert.equal(bot(s, 0, 'expert'), '1')
})
test('Late rank play takes account of the rival’s remaining cards', () => {
  const s = start('stairs')
  for (const k of [1, 2, 3, 4, 5, 6]) {
    assert.ok(play(s, 0, String(k)))
    assert.ok(play(s, 1, String(k)))
  }
  // Both seats have 7 and 8. Playing either card gives a draw against
  // mirror play or an exchanged pair of three-point scores.
  for (const i of [0, 1]) assert.ok(['7', '8'].includes(bot(s, i, 'expert')))
  const w = start('weights')
  for (const [a, b] of [
    [2, 1],
    [3, 2],
    [5, 3],
    [6, 4],
    [7, 5],
  ]) {
    play(w, 0, String(a))
    play(w, 1, String(b))
  }
  w.score = [10, 10]
  w.limit = 6
  // A 1 scores now. Saving 4 wins on at least four of the six public
  // limits against either 6 or 7. Saving 1 wins on at most two.
  seeded(17, () => {
    for (let j = 0; j < 12; j++) assert.equal(bot(w, 0, 'expert'), '1')
  })
})
test('The stopping tables agree with final-turn counterplay over every safe hand', () => {
  for (const id of ['draw', 'risk', 'race']) {
    const s = start(id)
    s.turn = 1
    s.round = id === 'draw' ? 4 : id === 'risk' ? 3 : 12
    function expect(hand, won, loss) {
      s.rolls = hand
      s.pot = hand.reduce((a, b) => a + b, 0)
      s.score = [s.pot - 1, 0]
      assert.equal(bot(s, 1, 'expert'), 'bank')
      s.score[0]++
      assert.equal(bot(s, 1, 'expert'), won > loss ? 'roll' : 'bank')
      s.score[0]++
      // When the pot is already doomed, both actions can be equally poor.
      if (won && s.score[0] < 30) assert.equal(bot(s, 1, 'expert'), 'roll')
    }
    if (id === 'draw') {
      for (let n = 1; n < 256; n++) {
        const h = Array.from({ length: 8 }, (_, k) => k + 1).filter((x) => n & (1 << (x - 1)))
        expect(h, 8 - h.length, 3)
      }
    } else if (id === 'risk') {
      for (let draws = 1; draws <= 7; draws++)
        for (let points = draws; points <= 5 * draws; points++) {
          const hand = Array.from(
            { length: draws },
            (_, j) => 1 + Math.max(0, Math.min(4, points - draws - 4 * j)),
          )
          expect(hand, 7 - draws, 1 + draws)
        }
    } else
      for (let pot = 2; pot < 30; pot++) {
        const hand = Array(Math.floor(pot / 2)).fill(2)
        hand[0] += pot % 2
        expect(hand, 5, 1)
      }
  }
})
