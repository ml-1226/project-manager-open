// Cross-version test runner: `node --test tests/` breaks on Node 22 and shell globs differ per OS.
import { readdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'tests')
const files = readdirSync(dir).filter(f => f.endsWith('.test.js')).sort().map(f => join(dir, f))
if (!files.length) { console.error('No tests found in', dir); process.exit(1) }
process.exit(spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' }).status ?? 1)
