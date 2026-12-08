// One source of truth with Famlin: the CSS generator is Famlin's own code.
//
// The scripts import `packages/design-tokens/scripts/themes.mjs` from a
// checkout of https://github.com/TimVanOnckelen/famlin:
//   - locally: set FAMLIN_DIR to a checkout (default: ../famlin next to this repo,
//     then ./.famlin, which is where CI puts a sparse checkout);
//   - CI: a sparse checkout of packages/design-tokens and the theme registry at
//     the ref pinned in .github/workflows (FAMLIN_REF).
// The contrast rules are NOT importable there (they only exist inside
// packages/design-tokens/tests/themes.test.mjs), so they are ported in contrast.mjs.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

// Fallback if the checkout has no readable registry (the check below unions
// this with BUILTIN_THEMES in backend/src/services/themes.ts). The other
// official themes (social, classic95, glass, glossy07) live in this catalog.
export const KNOWN_BUILTIN_IDS = ['famlin']
// The built-in styles a catalog theme may pick (contract; Famlin's THEME_STYLES
// also lists a legacy 'gloss' that catalog themes must not use).
export const ALLOWED_STYLES = ['flat', 'social', 'bevel', 'glass', 'glossy']

export function findFamlinDir(env = process.env) {
  const candidates = [env.FAMLIN_DIR, resolve(root, '..', 'famlin'), resolve(root, '.famlin')].filter(Boolean)
  for (const dir of candidates) {
    if (existsSync(resolve(dir, 'packages/design-tokens/scripts/themes.mjs'))) return resolve(dir)
  }
  throw new Error(
    'Famlin checkout not found. Set FAMLIN_DIR to a checkout of TimVanOnckelen/famlin ' +
      '(needs packages/design-tokens), or sparse-checkout it into ./.famlin (see CONTRIBUTING).'
  )
}

// Built-in ids: the hardcoded list plus whatever the checkout's registry declares.
export function builtinIds(famlinDir) {
  const ids = new Set(KNOWN_BUILTIN_IDS)
  const file = resolve(famlinDir, 'backend/src/services/themes.ts')
  if (existsSync(file)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/^ {4}id: '([a-z][a-z0-9-]*)',/gm)) ids.add(m[1])
  }
  return ids
}

export async function loadGenerator(famlinDir) {
  const mod = await import(pathToFileURL(resolve(famlinDir, 'packages/design-tokens/scripts/themes.mjs')).href)
  if (typeof mod.renderThemeCss !== 'function') throw new Error('Famlin design-tokens has no renderThemeCss export')
  return mod
}
