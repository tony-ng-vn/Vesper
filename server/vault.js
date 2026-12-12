// A browser receipt is solely for the no-database preview. Never apply it to
// an authoritative store. It cannot restore a second guest's secret hand.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { deflateRawSync, inflateRawSync } from 'node:zlib'

const maxLength = 60000
const maxOutputLength = 1024 * 1024
// Leave space for the 12-byte nonce, 16-byte tag and base64url encoding.
const maxCompressed = (maxLength / 4) * 3 - 28

// A blocked IndexedDB write must not discard the last personal review when
// the player leaves a table. Include only the newest unconfirmed pieces that
// fit, always prioritizing the live match and avoiding a second copy of it.
function pack(payload, pending, token, previous) {
  let unsaved = pending
    ? [...pending.values()].filter((r) => !payload.matches[r.id]?.reviews?.[payload.me.id])
    : []
  for (;;) {
    const raw = Buffer.from(JSON.stringify(unsaved.length ? { ...payload, unsaved } : payload))
    if (!unsaved.length || raw.length <= maxOutputLength) {
      // Short-lived gestures and private human moves do not change the
      // recovery payload. Reuse only a previously authenticated envelope
      // for the same token and identical serialized bytes. A changed save
      // always generates a fresh random nonce.
      const digest = createHash('sha256').update(token).update(raw).digest('base64url')
      if (previous?.digest === digest) return previous
      const bytes = deflateRawSync(raw)
      if (!unsaved.length || bytes.length <= maxCompressed) return { bytes, digest }
    }
    unsaved = unsaved.slice(Math.ceil(unsaved.length / 2))
  }
}

export function receipts(hex) {
  if (!/^[a-f0-9]{64}$/i.test(hex || ''))
    throw Error('Set VESPER_SAVE_KEY to 32 random bytes encoded as hex')
  const key = Buffer.from(hex, 'hex')
  // Bound retained ciphertext per preview instance. Never retain plaintext
  // keys, hands or unencrypted reviews in this cache.
  const recent = new Map()
  return {
    seal(db, p, pending) {
      const { token, invitations, lastInvite, ...me } = p
      const m = db.matches[p.match],
        t = db.seasons[p.season],
        l = db.lobbies[p.lobby]
      const alone = t && !t.members.some((a) => a.id !== me.id && db.users[a.id])
      const single = m && !m.human && (!m.season || alone)
      const waiting = l && l.ids.length === 1 && l.ids[0] === p.id
      if (!single) me.match = null
      if (!alone) me.season = null
      if (!waiting) me.lobby = null
      const keys = new Set([...(alone ? (t.matches ?? []) : []), ...(single ? [p.match] : [])])
      const payload = {
        me,
        matches: Object.fromEntries([...keys].map((k) => [k, db.matches[k]])),
        season: alone ? t : null,
        lobby: waiting ? l : null,
      }
      const packed = pack(payload, pending, token, recent.get(p.id))
      if (packed.receipt) return packed.receipt
      const iv = randomBytes(12),
        cipher = createCipheriv('aes-256-gcm', key, iv)
      cipher.setAAD(Buffer.from(token))
      const bytes = cipher.update(packed.bytes)
      const receipt = Buffer.concat([iv, bytes, cipher.final(), cipher.getAuthTag()]).toString(
        'base64url',
      )
      if (receipt.length <= maxLength) recent.set(p.id, { digest: packed.digest, receipt })
      if (recent.size > 128) recent.delete(recent.keys().next().value)
      return receipt
    },
    recover(db, token, receipt, onUnsaved) {
      if (!/^[a-f0-9]{48}$/.test(token) || typeof receipt !== 'string' || receipt.length > maxLength)
        return
      try {
        const bytes = Buffer.from(receipt, 'base64url')
        const dec = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12))
        dec.setAAD(Buffer.from(token))
        dec.setAuthTag(bytes.subarray(-16))
        const clear = Buffer.concat([dec.update(bytes.subarray(12, -16)), dec.final()])
        const { me, matches, season, lobby, unsaved } = JSON.parse(
          inflateRawSync(clear, { maxOutputLength }),
        )
        if (
          db.users[me.id] ||
          Object.keys(matches).some((k) => db.matches[k]) ||
          db.seasons[me.season] ||
          db.lobbies[me.lobby]
        )
          return
        Object.assign(db.matches, matches)
        if (season) db.seasons[me.season] = season
        if (lobby) db.lobbies[me.lobby] = lobby
        for (const review of unsaved || []) onUnsaved?.(me.id, review)
        return (db.users[me.id] = { ...me, token })
      } catch {
        return
      }
    },
  }
}
