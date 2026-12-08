import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildRelease } from './lib/catalog.mjs'
import { validateAll } from './lib/run.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { errors, themes } = await validateAll(root)
if (errors.length) {
  console.error(errors.map((e) => `error: ${e}`).join('\n'))
  process.exit(1)
}
const { files } = buildRelease(themes)
const dist = join(root, 'dist')
mkdirSync(dist, { recursive: true })
// Replace previous release assets (top-level files only; dist/preview/ is left alone).
for (const n of readdirSync(dist)) if (statSync(join(dist, n)).isFile()) rmSync(join(dist, n))
for (const f of files) writeFileSync(join(dist, f.name), f.data)
console.log(`wrote ${files.length} release asset(s) to dist/:\n  ${files.map((f) => f.name).join('\n  ')}`)
