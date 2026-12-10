import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { contrastFailures } from './contrast.mjs'
import { readImageInfo } from './image.mjs'
import { LIMITS, SCREENSHOT_FILE_RE, SCREENSHOT_LIMITS as SL, metaSchema, screenshotDevice, themeSchema } from './schema.mjs'

const fmt = (issues) => issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)

function readJson(file, errors, label) {
  if (!existsSync(file)) {
    errors.push(`${label}: file missing`)
    return null
  }
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    errors.push(`${label}: invalid JSON (${e.message})`)
    return null
  }
}

// Every entry under themes/ must be a regular file or directory.
function findSymlinks(dir, rel, errors) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (lstatSync(full).isSymbolicLink()) errors.push(`${rel}/${name}: symlinks are not allowed`)
    else if (lstatSync(full).isDirectory()) findSymlinks(full, `${rel}/${name}`, errors)
  }
}

// Validates one themes/<id>/ directory. Returns { id, theme, meta, fonts, errors }.
export function validateThemeDir(themesDir, id, { builtins }) {
  const dir = join(themesDir, id)
  const errors = []
  const err = (m) => errors.push(`themes/${id}: ${m}`)
  const out = { id, dir, theme: null, meta: null, fonts: [], screenshots: [], errors }

  const entries = readdirSync(dir)
  findSymlinks(dir, `themes/${id}`, errors)
  if (errors.length) return out
  for (const name of entries) {
    if (!['theme.json', 'meta.json', 'fonts', 'screenshots'].includes(name)) err(`unexpected entry "${name}" (only theme.json, meta.json, fonts/, screenshots/ allowed)`)
  }

  const themeRaw = readJson(join(dir, 'theme.json'), errors, `themes/${id}/theme.json`)
  const metaRaw = readJson(join(dir, 'meta.json'), errors, `themes/${id}/meta.json`)

  if (builtins.has(id)) err(`"${id}" is a Famlin built-in theme id`)

  if (themeRaw !== null) {
    const parsed = themeSchema.safeParse(themeRaw)
    if (!parsed.success) fmt(parsed.error.issues).forEach((m) => err(`theme.json ${m}`))
    else {
      out.theme = themeRaw
      if (parsed.data.id !== id) err(`theme.json id "${parsed.data.id}" does not match the directory name`)
      const size = Buffer.byteLength(JSON.stringify(themeRaw, null, 2) + '\n')
      if (size > LIMITS.package) err(`theme.json is ${size} bytes (max ${LIMITS.package})`)
      for (const scheme of ['light', 'dark']) {
        const c = parsed.data[scheme]?.color
        if (c) contrastFailures(c).forEach((m) => err(`${scheme}: WCAG AA contrast failed: ${m}`))
      }
    }
  }
  if (metaRaw !== null) {
    const parsed = metaSchema.safeParse(metaRaw)
    if (!parsed.success) fmt(parsed.error.issues).forEach((m) => err(`meta.json ${m}`))
    else out.meta = metaRaw
  }

  // Fonts: declared in theme.json, present on disk, with a licence text file.
  const declared = out.theme?.fonts ?? []
  const fontsDir = join(dir, 'fonts')
  const onDisk = existsSync(fontsDir) ? readdirSync(fontsDir) : []
  const seen = new Set()
  for (const f of declared) {
    if ([...seen].some((a) => a.toLowerCase() === f.asset.toLowerCase())) err(`font "${f.asset}" declared twice (case-insensitive)`)
    seen.add(f.asset)
    const path = join(fontsDir, f.asset)
    const licenseName = f.asset.replace(/\.woff2$/, '.license.txt')
    if (!existsSync(path)) {
      err(`fonts/${f.asset} is declared but missing`)
      continue
    }
    const bytes = readFileSync(path)
    if (bytes.length > LIMITS.font) err(`fonts/${f.asset} is ${bytes.length} bytes (max ${LIMITS.font})`)
    if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') err(`fonts/${f.asset} is not a woff2 file (bad magic bytes)`)
    const licensePath = join(fontsDir, licenseName)
    if (!existsSync(licensePath) || !readFileSync(licensePath, 'utf8').trim()) {
      err(`fonts/${licenseName} (licence text for ${f.asset}) is missing or empty`)
    }
    out.fonts.push({ ...f, path, bytes })
  }
  for (const name of onDisk) {
    const isLicense = name.endsWith('.license.txt') && seen.has(name.replace(/\.license\.txt$/, '.woff2'))
    if (!seen.has(name) && !isLicense) err(`fonts/${name} is not declared in theme.json fonts (or is not a matching .license.txt)`)
  }
  if (!declared.length && onDisk.length) err('fonts/ has files but theme.json declares no fonts')

  out.screenshots = validateScreenshots(dir, out.meta, err)
  return out
}

// themes/<id>/screenshots/: 2-3 PNG/WebP files, checked from the real bytes,
// at least one landscape (desktop) and one portrait (mobile).
// Returns [{ name, ext, file, bytes, alt, width, height, device }] in release order:
// the order of meta.json "screenshots" when present, else by file name.
function validateScreenshots(dir, meta, err) {
  const shotsDir = join(dir, 'screenshots')
  if (!existsSync(shotsDir)) {
    err(`screenshots/ is required: add ${SL.min} to ${SL.max} PNG or WebP screenshots, at least one desktop (landscape) and one mobile (portrait)`)
    return []
  }
  const names = readdirSync(shotsDir).sort()
  const shots = []
  for (const file of names) {
    const m = SCREENSHOT_FILE_RE.exec(file)
    if (!m) {
      err(`screenshots/${file}: file name must be <name>.png or <name>.webp (name: a-z, 0-9, -, at most 41 characters)`)
      continue
    }
    const path = join(shotsDir, file)
    if (!lstatSync(path).isFile()) {
      err(`screenshots/${file}: must be a regular file`)
      continue
    }
    const bytes = readFileSync(path)
    if (bytes.length > SL.bytes) err(`screenshots/${file} is ${bytes.length} bytes (max ${SL.bytes})`)
    let info
    try {
      info = readImageInfo(bytes)
    } catch (e) {
      err(`screenshots/${file}: ${e.message}`)
      continue
    }
    if (info.format !== m[2]) err(`screenshots/${file}: content is ${info.format.toUpperCase()}, not .${m[2]}`)
    if (info.width < SL.minWidth || info.width > SL.maxWidth) err(`screenshots/${file}: width ${info.width}px (allowed ${SL.minWidth}-${SL.maxWidth})`)
    if (info.height < SL.minHeight || info.height > SL.maxHeight) err(`screenshots/${file}: height ${info.height}px (allowed ${SL.minHeight}-${SL.maxHeight})`)
    shots.push({ name: m[1], ext: m[2], file, bytes, width: info.width, height: info.height, device: screenshotDevice(info) })
  }
  if (new Set(shots.map((s) => s.name)).size !== shots.length) err('screenshots/ has two files with the same name (different extension)')
  if (names.length < SL.min || names.length > SL.max) err(`screenshots/ has ${names.length} file(s): ${SL.min} to ${SL.max} required`)
  if (names.length && !shots.some((s) => s.device === 'desktop')) err('screenshots/ needs a desktop screenshot: a landscape image of the web app (npm run screenshot -- <id>)')
  if (names.length && !shots.some((s) => s.device === 'mobile')) err('screenshots/ needs a mobile screenshot: a portrait image of the app on a phone (npm run screenshot -- <id> --mobile)')

  const listed = meta?.screenshots
  if (listed) {
    const byFile = new Map(shots.map((s) => [s.file, s]))
    const ordered = []
    for (const e of listed) {
      const s = byFile.get(e.file)
      if (!s) err(`meta.json screenshots: "${e.file}" does not exist in screenshots/`)
      else ordered.push({ ...s, alt: e.alt })
    }
    for (const s of shots) if (!listed.some((e) => e.file === s.file)) err(`screenshots/${s.file} is not listed in meta.json "screenshots" (list every file or none)`)
    return ordered
  }
  const nameOf = meta?.name ?? { en: '' }
  return shots.map((s) => ({ ...s, alt: { en: nameOf.en } }))
}

// Validates the whole repo. Returns { errors, themes }.
export function validateRepo(root, { builtins }) {
  const themesDir = join(root, 'themes')
  const errors = []
  const themes = []
  if (!existsSync(themesDir)) return { errors: ['themes/ directory missing'], themes }
  const top = readdirSync(themesDir)
  for (const n of top) if (lstatSync(join(themesDir, n)).isSymbolicLink()) errors.push(`themes/${n}: symlinks are not allowed`)
  const ids = top.filter((n) => !lstatSync(join(themesDir, n)).isSymbolicLink() && statSync(join(themesDir, n)).isDirectory()).sort()
  for (const n of top) if (!ids.includes(n) && !lstatSync(join(themesDir, n)).isSymbolicLink()) errors.push(`themes/${n}: only theme directories are allowed in themes/`)
  for (const id of ids) {
    const t = validateThemeDir(themesDir, id, { builtins })
    errors.push(...t.errors)
    themes.push(t)
  }
  // Release asset names share one namespace across all themes.
  const owners = new Map()
  for (const t of themes) {
    for (const f of t.fonts) {
      const key = f.asset.toLowerCase()
      const other = owners.get(key)
      if (other && other !== t.id) errors.push(`font asset "${f.asset}" is used by both "${other}" and "${t.id}": asset names must be unique across themes (case-insensitive)`)
      owners.set(key, t.id)
    }
  }
  return { errors, themes }
}
