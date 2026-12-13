// Unit of time throughout the lesson is a source frame, including long holds.
import { FPS } from './track.js'

export function curve(t) {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}

// The same cue selects the frame and controls the still-frame cache.
export function cue(shot, stage, t) {
  if (shot.type === 'roll')
    return stage === 0 ? 0 : stage === 1 ? Math.min(0.6, Math.max(t, 0.45)) : Math.min(t, 0.04)
  if (shot.type === 'harvest') return stage === 1 ? Math.min(t, 0.71) : 0
  if (shot.type !== 'board') {
    const end = shot.prize || shot.type === 'flag' ? 0.27 : 0.85
    return Math.min(t, end)
  }
  const a = shot.board,
    { stars, moves, fence } = a,
    b = moves.length
  const progress = stage === 0 ? 0 : stage === 2 ? 1 : curve((t - 0.16) / 0.65),
    span = stars ? a.sunStops : b
  let count =
    stage === 2 && stars ? span + Math.ceil(curve(t * 2) * (b - span)) : Math.round(progress * span)
  if (a.after && ['T★', 'G6'].includes(a.after[moves.at(-1)]) && stage === 1)
    count = Math.min(count, b - 1)
  if (a.off || fence || a.jump) count = count >= b / 2 ? b : 0
  return count
}

export function timeline(shots, times) {
  const length = Math.ceil(times.at(-1) * FPS)
  const frames = []
  const changes = []
  for (let i = 0; i < length; ++i) {
    const chapter = times.findIndex((t) => t > i / FPS) - 1
    const t = (i / FPS - times[chapter]) / (times[chapter + 1] - times[chapter])
    const step = cue(shots[chapter], chapter, t)
    const frame = { i, chapter, step }
    const prior = frames.at(-1)
    if (!prior || chapter !== prior.chapter || step !== prior.step) changes.push(frame)
    frames.push(frame)
  }
  // Only diagrams with short, discrete cue lists can skip repeated holds.
  // Keep the terminal tick explicit so the muxer writes the exact last duration.
  if (shots.every((shot) => shot.type === 'board' || shot.type === 'roll') && changes.length <= 32) {
    if (changes.at(-1).i !== length - 1) changes.push(frames.at(-1))
    return { frames, ticks: changes.map((f) => f.i), holds: true }
  }
  return { frames, ticks: frames.map((f) => f.i), holds: false }
}
