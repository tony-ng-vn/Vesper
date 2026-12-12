// Only the optional private study calls these functions. A fair coin selects
// a fixed archived opponent. The ordinary engine still rolls every unseen
// die, validates the moves and determines when to reveal and score.
import { reply } from '../public/dice-books.js'

export function openStudy(m) {
  m.study = { book: Math.floor(2 * Math.random()) }
  m.s.names[1] = 'Masked rival'
  m.s.h[0] = [1, 1, 1]
  delete m.s.skill
  delete m.record.skill
}

export function studyMove(view, book) {
  const last = 36 - view.actions.filter((a) => a.id !== 'check').length
  return String(
    reply(
      book,
      view.strip.map((d) => d.text),
      last,
    ) || 'check',
  )
}

// A challenge is a public action just like a raise. No notebook, roll,
// hidden style or card from a live round is projected here.
export function studyView(m) {
  const calls =
    m.study.calls ?? m.record.events.filter((e) => e.type === 'move').map((e) => Number(e.id) || 0)
  return { calls, ...(m.s.over && !m.reason ? { book: m.study.book } : {}) }
}
