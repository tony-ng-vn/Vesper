// Only remove directories created by this test. Register server shutdown first
// when a child process may still have a file open during teardown.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export function testDirectory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'vesper-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
