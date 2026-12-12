// Access can succeed even when a write would exceed the quota. Keep tab and
// browser saves independent, and never fall back to a different guest's save.
export function guestStore(scope) {
  const tab = 'sessionStorage'
  const device = 'localStorage'
  const stores = [tab, device]
  function read(area, key) {
    try {
      return scope[area].getItem(key)
    } catch {
      return undefined
    }
  }
  function write(area, key, value) {
    try {
      if (value == null) scope[area].removeItem(key)
      else scope[area].setItem(key, value)
      return true
    } catch {
      return false
    }
  }
  const valid = (value) =>
    typeof value === 'string' &&
    value.length >= 38 &&
    value.length <= 60000 &&
    /^[A-Za-z0-9_-]+$/.test(value)
  // The browser record is private. Send only the original ciphertext in
  // auth.receipt. Older builds saved the raw owner-authenticated envelope.
  function snapshot(area, token) {
    if (!token || read(area, 'vesper') !== token) return
    const raw = read(area, 'vesperReceipt')
    if (!raw || raw.length > 60100) return
    if (valid(raw)) return { receipt: raw, version: 0 }
    try {
      const [owner, version, receipt] = JSON.parse(raw)
      if (
        owner === token &&
        Number.isSafeInteger(version) &&
        version > 0 &&
        (receipt === null || valid(receipt))
      )
        return { version, receipt: receipt ?? undefined }
    } catch {
      // Ignore partial or damaged data without discarding the guest token.
    }
  }
  const selected = read(tab, 'vesper') || read(device, 'vesper')
  let token = /^[a-f0-9]{48}$/.test(selected) ? selected : undefined
  // If only the second write succeeded, prefer it over the stale tab copy.
  const latest = () =>
    stores
      .map((a) => snapshot(a, token))
      .filter(Boolean)
      .sort((a, b) => b.version - a.version)[0]
  const best = latest()
  let version = best?.version || 0
  let saved = !!token
  return {
    initial: { token, receipt: best?.receipt },
    get saved() {
      return saved
    },
    welcome(next) {
      let claimed = false
      for (const area of stores) {
        const old = read(area, 'vesper')
        if (old === next) {
          claimed = true
          continue
        }
        // Another tab can take the shared local slot between renewals.
        if (old === undefined || (old && old !== token)) continue
        const prior = read(area, 'vesperReceipt')
        if (prior === undefined || (prior && !write(area, 'vesperReceipt', null))) continue
        if (write(area, 'vesper', next)) claimed = true
        else if (old && read(area, 'vesper') === old) write(area, 'vesper', null)
      }
      saved = claimed && (next !== token || saved)
      if (next !== token) version = 0
      token = next
    },
    checkpoint(owner, receipt) {
      if (!token || token !== owner) return false
      if (receipt != null && !valid(receipt)) return (saved = false)
      // Never let a delayed view from a superseded tab overwrite a newer
      // checkpoint or a newer switch to server storage.
      if ((latest()?.version || 0) > version) return (saved = false)
      // A null receipt marks a switch to durable server storage. Leave a
      // versioned marker so a failed cleanup cannot revive a stale preview.
      const value = JSON.stringify([token, version + 1, receipt ?? null])
      saved = false
      for (const area of stores) {
        if (read(area, 'vesper') !== token) continue
        if (write(area, 'vesperReceipt', value)) saved = true
      }
      if (saved) version++
      return saved
    },
  }
}
