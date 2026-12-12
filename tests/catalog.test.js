import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../server/games.js'
import { emptyHouse, house } from '../server/network.js'
import { catalogDelivery } from '../server/catalog.js'
import { bookFormat, installCatalog } from '../public/stream.js'

const wireCopy = (value) => JSON.parse(JSON.stringify(value))
const bytes = (value) => Buffer.byteLength(JSON.stringify(value))

test('public rule descriptions, settings and false flags survive compact and legacy welcomes exactly', () => {
  const list = catalog()
  const welcome = catalogDelivery(list)
  const compact = wireCopy(welcome(bookFormat))
  const games = {}
  const auth = { book: bookFormat }
  assert.ok(bytes(compact) < bytes(welcome()) * 0.75)
  installCatalog(games, auth, compact)
  assert.deepEqual(Object.values(games), wireCopy(list))
  const reference = games.crown
  const same = catalogDelivery(catalog())(auth.book)
  assert.deepEqual(same, {})
  installCatalog(games, auth, same)
  assert.equal(games.crown, reference)
  for (const hint of [undefined, null, 'future-version:', false, { book: compact.edition }]) {
    const legacy = wireCopy(welcome(hint))
    assert.deepEqual(legacy, { catalog: wireCopy(list) })
    installCatalog(games, auth, legacy)
    assert.equal(auth.book, bookFormat)
    assert.deepEqual(Object.values(games), wireCopy(list))
  }
})

test('a deployment refreshes stale pages and a new tab never inherits an in-page digest', () => {
  const games = {}
  const auth = { book: bookFormat }
  const original = catalog()
  installCatalog(games, auth, wireCopy(catalogDelivery(original)(bookFormat)))
  const old = auth.book
  const changed = original.filter((g) => g.id !== 'crown')
  changed[0].rules = 'Score 1.25.  Turn? Yes! 同点。\nEnds here.'
  changed[1].rules = changed[0].rules
  const update = catalogDelivery(changed)
  assert.notEqual(update(old).edition, old)
  installCatalog(games, auth, wireCopy(update(old)))
  assert.equal(games.crown, undefined)
  assert.deepEqual(Object.values(games), wireCopy(changed))
  assert.ok(update(bookFormat).book)
  assert.ok(update(old + 'x').book)
})

test('only the public catalogue is conditional, owner authentication and room feed still arrive', () => {
  const db = emptyHouse()
  const h = house(db, new Map())
  function greet(auth) {
    const peer = {
      emit(name, message) {
        if (name === 'welcome') this.welcome = wireCopy(message)
        if (name === 'state') this.owner = message.me.id
      },
    }
    h.connect(peer, auth)
    h.disconnect(peer)
    return peer
  }
  const first = greet({ book: bookFormat })
  assert.ok(first.welcome.book)
  const { token, edition } = first.welcome
  db.feed.push({ id: 'greeting', text: 'Welcome' })
  const resumed = greet({ token, book: edition })
  assert.equal(resumed.owner, first.owner)
  assert.ok(resumed.welcome.token === token)
  assert.deepEqual(resumed.welcome.feed, db.feed)
  assert.deepEqual(Object.keys(resumed.welcome).sort(), ['feed', 'token'])
  const other = greet({ book: edition })
  assert.notEqual(other.owner, first.owner)
  assert.ok(other.welcome.token !== token)
  assert.deepEqual(greet({ token }).welcome.catalog, wireCopy(catalog()))
})
