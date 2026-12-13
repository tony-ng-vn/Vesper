// An offline design scan. Public deals consist of two gold squares
// and two distinct orientations. All legal paths feed the live solver.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { courseMoves, dieCodes, rollGain, rollPlan } from '../public/rolling.js'

const close = (x, y) => Math.abs(x - y) < 1e-10
const substantial = ({ mixed, p, q }) => mixed && Math.min(p, q, 1 - p, 1 - q) >= 0.15 - 1e-10
export function outlook(course, lead = 0, plan = rollPlan(course, lead)) {
  let tie = 0,
    count = Number(substantial(plan))
  const { p, q } = plan
  for (const [i, a] of courseMoves(course).entries())
    for (const [j, b] of courseMoves(course, 1).entries()) {
      const mass = (i ? 1 - p : p) * (j ? 1 - q : q)
      if (!mass) continue
      const at = [a.at, b.at],
        gold = course.gold
      const [x, y] = rollGain(at, [a.top, b.top], gold)
      const gap = lead + x - y
      if (a.at === 24) tie += mass * Number(gap === 0)
      else {
        const tail = outlook({ at, dice: [a.code, b.code], gold }, gap)
        tie += mass * tail.tie
        count += mass * tail.count
      }
    }
  return { tie, count }
}

export function scan() {
  const deals = []
  const counts = { tested: 0, level: 0, opening: 0, play: 0, marks: 0 }
  for (let a = 1; a < 23; a++)
    for (let b = a + 1; b < 24; b++)
      for (const x of dieCodes)
        for (const y of dieCodes) {
          if (x >= y) continue
          counts.tested++
          const course = { at: [0, 0], dice: [x, y], gold: [a, b] }
          const initial = rollPlan(course, 0)
          if (!close(initial.value, 0)) continue
          counts.level++
          if (!substantial(initial)) continue
          counts.opening++
          const { tie, count } = outlook(course, 0, initial)
          if (tie >= 0.25 - 1e-10 || count <= 1.5 + 1e-10) continue
          counts.play++
          // Removing either double must change the value or a first-roll mix.
          if (
            [a, b].some((k) => {
              const single = rollPlan({ ...course, gold: [k] }, 0)
              return close(single.value, 0) && close(single.p, initial.p) && close(single.q, initial.q)
            })
          )
            continue
          counts.marks++
          deals.push([a, b, x, y])
        }
  return { counts, deals }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { counts, deals } = scan()
  assert.equal(counts.tested, 69828)
  console.log(counts)
  const text =
    '// Two double squares, then two dice in top / north / east order.\n// Rebuild with node scripts/rolling-die.js --write.\nexport const cubeDeals = [\n' +
    deals.map((row) => '  [' + row.join(', ') + '],\n').join('') +
    ']\n'
  const path = new URL('../server/cube-deals.js', import.meta.url)
  if (process.argv.includes('--write')) writeFileSync(path, text)
  else assert.equal(readFileSync(path, 'utf8'), text)
}
