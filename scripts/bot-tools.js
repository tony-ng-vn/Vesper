// Offline measurements only. Keep the deal and every policy on independent
// streams, even when policy work changes the number of draws per turn.
import { createHash } from 'node:crypto'
export function options() {
  return Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split(/=(.*)/s)))
}
export const hash = (key) => createHash('sha256').update(JSON.stringify(key)).digest('hex')
export const keyed = (key) => stream(parseInt(hash(key).slice(0, 8), 16))
export function stream(seed) {
  let state = seed | 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}
export function cpu() {
  const { user, system } = process.threadCpuUsage()
  return user + system
}
