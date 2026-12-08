// Usage: node scripts/check-version-bump.mjs <base-ref>   (CI on PRs: origin/main)
// A change to a theme's theme.json, fonts/ or screenshots/ requires a higher meta.json version.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bumpErrors, gitStates } from './lib/bump.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.argv[2]
if (!base) {
  console.error('usage: check-version-bump.mjs <base-ref>')
  process.exit(2)
}
const ids = readdirSync(join(root, 'themes'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
const readHead = (id) => {
  try {
    return JSON.parse(readFileSync(join(root, 'themes', id, 'meta.json'), 'utf8')).version
  } catch {
    return undefined
  }
}
const errors = bumpErrors(gitStates(root, base, ids, readHead))
if (errors.length) {
  console.error(errors.map((e) => `error: ${e}`).join('\n'))
  process.exit(1)
}
console.log(`ok: no version bump missing vs ${base}`)
