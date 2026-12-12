// Run from a disposable dist/ with --experimental-vm-modules. Link the
// browser's ES modules without evaluating DOM code or fetching any URL.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { SourceTextModule } from 'node:vm'

const origin = 'https://vesper.test'
const modules = new Map()
function load(specifier, parent) {
  assert.match(specifier, /^(?:\.\.?\/|\/)/, 'Bare browser import in ' + parent.identifier)
  const url = new URL(specifier, parent.identifier)
  assert.equal(url.origin, origin, 'Expected a local module')
  if (!modules.has(url.href)) {
    const source = readFileSync('.' + url.pathname, 'utf8')
    modules.set(url.href, new SourceTextModule(source, { identifier: url.href }))
  }
  return modules.get(url.href)
}

for (const name of readdirSync('.').filter((file) => file.endsWith('.js'))) {
  const module = load('/' + name, { identifier: origin })
  if (module.status === 'unlinked') await module.link(load)
}
