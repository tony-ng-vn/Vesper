// Private test launcher. No Vercel deployment and no access to an existing house.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
assert.ok(process.send && process.env.PORT === '0' && process.env.FIXTURE_HOUSE)
const { default: server } = await import(pathToFileURL(process.env.FIXTURE_HOUSE))
server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }))
process.once('disconnect', () => process.exit())
