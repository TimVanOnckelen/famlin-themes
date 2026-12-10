import { createHash } from 'node:crypto'
import { LIMITS } from './schema.mjs'

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')
export const stringify = (value) => JSON.stringify(value, null, 2) + '\n'

// Pure and deterministic: same inputs, byte-identical outputs. Themes are
// sorted by id; key order comes from the source files. hasDark is derived
// from the package, never declared.
// Returns { catalog, files: [{ name, data: Buffer|string }] }.
export function buildRelease(validatedThemes) {
  const files = []
  const entries = []
  for (const t of [...validatedThemes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const pkgName = `${t.id}-${t.meta.version}.json`
    const pkg = stringify(t.theme)
    files.push({ name: pkgName, data: pkg })
    const entry = {
      id: t.id,
      version: t.meta.version,
      name: t.meta.name,
      description: t.meta.description,
      author: t.meta.author,
      tags: t.meta.tags,
      style: t.theme.style,
      hasDark: Boolean(t.theme.dark),
      package: { asset: pkgName, sha256: sha256(pkg) },
    }
    if (t.fonts.length) {
      entry.fonts = t.fonts.map((f) => {
        files.push({ name: f.asset, data: f.bytes })
        return { asset: f.asset, sha256: sha256(f.bytes) }
      })
    }
    // Release asset names carry the version, so a changed screenshot needs a bump.
    // device ('desktop' | 'mobile') and the size let a store group and lay out
    // the previews; Famlin versions that don't know these keys ignore them.
    entry.screenshots = t.screenshots.map((s) => {
      const asset = `${t.id}-${t.meta.version}-${s.name}.${s.ext}`
      files.push({ name: asset, data: s.bytes })
      return { asset, sha256: sha256(s.bytes), alt: s.alt, device: s.device, width: s.width, height: s.height }
    })
    entries.push(entry)
  }
  const catalog = stringify({ schemaVersion: 1, themes: entries })
  if (Buffer.byteLength(catalog) > LIMITS.catalog) throw new Error(`catalog.json exceeds ${LIMITS.catalog} bytes`)
  files.unshift({ name: 'catalog.json', data: catalog })
  return { catalog, files }
}
