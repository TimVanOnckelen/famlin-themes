import { builtinIds, findFamlinDir, loadGenerator } from './famlin.mjs'
import { validateRepo } from './validate.mjs'

export async function validateAll(root) {
  const famlinDir = findFamlinDir()
  const result = validateRepo(root, { builtins: builtinIds(famlinDir) })
  // Smoke test with Famlin's own generator: what it renders is what members get.
  const gen = await loadGenerator(famlinDir)
  for (const t of result.themes) {
    if (!t.theme || t.errors.length) continue
    try {
      gen.renderThemeCss(t.theme)
      gen.renderThemeTs?.(t.theme)
    } catch (e) {
      result.errors.push(`themes/${t.id}: Famlin generator failed (${e.message})`)
    }
  }
  return { famlinDir, ...result }
}
