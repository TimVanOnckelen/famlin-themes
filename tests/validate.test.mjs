import assert from 'node:assert/strict'
import { cpSync, mkdirSync, symlinkSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildRelease, sha256 } from '../scripts/lib/catalog.mjs'
import { bumpErrors } from '../scripts/lib/bump.mjs'
import { contrastFailures } from '../scripts/lib/contrast.mjs'
import { builtinIds, findFamlinDir, loadGenerator } from '../scripts/lib/famlin.mjs'
import { validateRepo } from '../scripts/lib/validate.mjs'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const builtins = builtinIds(findFamlinDir())
const sunset = join(repo, 'themes', 'sunset')
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'))

// Builds a throwaway repo containing the given theme dirs (copied from sunset, then mutated).
function fixture(mutate = () => {}, id = 'sunset') {
  const root = mkdtempSync(join(tmpdir(), 'themes-'))
  const dir = join(root, 'themes', id)
  mkdirSync(dir, { recursive: true })
  cpSync(sunset, dir, { recursive: true })
  const theme = readJson(join(dir, 'theme.json'))
  const meta = readJson(join(dir, 'meta.json'))
  theme.id = id
  const ctx = { root, dir, theme, meta }
  mutate(ctx)
  writeFileSync(join(dir, 'theme.json'), JSON.stringify(ctx.theme))
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(ctx.meta))
  return ctx
}
const run = (ctx) => {
  const r = validateRepo(ctx.root, { builtins })
  rmSync(ctx.root, { recursive: true, force: true })
  return r
}
const fails = (ctx, pattern) => {
  const { errors } = run(ctx)
  assert.ok(errors.some((e) => pattern.test(e)), `expected ${pattern} in:\n${errors.join('\n')}`)
}

const woff2 = (n = 100) => Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(n)])
const font = (over = {}) => ({ family: 'Test Sans', weight: 400, style: 'normal', asset: 'Test-Regular.woff2', license: 'OFL-1.1', ...over })
function addFont(ctx, { f = font(), bytes = woff2(), license = 'SIL OFL text' } = {}) {
  mkdirSync(join(ctx.dir, 'fonts'), { recursive: true })
  writeFileSync(join(ctx.dir, 'fonts', f.asset), bytes)
  if (license !== null) writeFileSync(join(ctx.dir, 'fonts', f.asset.replace(/\.woff2$/, '.license.txt')), license)
  ctx.theme.fonts = [...(ctx.theme.fonts ?? []), f]
  writeFileSync(join(ctx.dir, 'theme.json'), JSON.stringify(ctx.theme))
}

test('the example theme sunset is valid', () => {
  const { errors, themes } = validateRepo(repo, { builtins })
  assert.deepEqual(errors, [])
  assert.equal(themes.length, 1)
})

test('built-in ids include the five Famlin themes', () => {
  for (const id of ['famlin', 'social', 'classic95', 'glass', 'glossy07']) assert.ok(builtins.has(id), id)
})

test('valid theme with dark variant and a font passes', () => {
  const ctx = fixture((c) => {
    c.theme.dark = { color: { ...c.theme.light.color, bg: '#1c1410', textBody: '#f5e9e0', textTitle: '#fff7ed', textMuted: '#d6bfae', surface: 'rgba(40, 28, 22, 0.9)' } }
  })
  addFont(ctx)
  assert.deepEqual(run(ctx).errors, [])
})

for (const [name, mutate, pattern] of [
  ['bad id', (c) => (c.theme.id = 'Bad_Id'), /id/],
  ['unknown style', (c) => (c.theme.style = 'neon'), /style/],
  ['legacy gloss style', (c) => (c.theme.style = 'gloss'), /style/],
  ['bad semver', (c) => (c.meta.version = '1.0'), /version/],
  ['missing en name', (c) => (c.meta.name = { nl: 'x' }), /en/],
  ['unknown tag', (c) => (c.meta.tags = ['spooky']), /tags/],
  ['extra meta key (hasDark is derived)', (c) => (c.meta.hasDark = true), /hasDark|unrecognized/i],
  ['extra theme key (custom css)', (c) => (c.theme.css = 'body{}'), /unrecognized|css/i],
  ['bad colour', (c) => (c.theme.light.color.bg = 'red'), /bg/],
  ['css injection in colour', (c) => (c.theme.light.color.border = 'rgb(0,0,0);} body{display:none'), /border/],
  ['css injection in shadow', (c) => (c.theme.elevation.web.card = '0 0 1px red; } a { x: y'), /card/],
  ['css injection in font stack', (c) => (c.theme.type.web.body = "x}body{background:url(//e.com)"), /body/],
  ['rgb channel above 255 (contrast bypass)', (c) => (c.theme.light.color.surface = 'rgb(999, 999, 999)'), /surface/],
  ['rgba alpha above 1', (c) => (c.theme.light.color.border = 'rgba(0, 0, 0, 2)'), /border/],
  ['shadow with var()', (c) => (c.theme.elevation.web.card = '0 0 1px var(--x)'), /card/],
  ['shadow with url()', (c) => (c.theme.elevation.web.raised = '0 0 1px url(x) #000000'), /raised/],
  ['shadow without px units', (c) => (c.theme.elevation.web.card = '1 2 3 #000000'), /card/],
  ['shadow with bad colour', (c) => (c.theme.elevation.web.card = '0 0 4px rgb(999,0,0)'), /card/],
  ['font stack with url()', (c) => (c.theme.type.web.body = "url(//e.com/x)"), /body/],
  ['font stack with var()', (c) => (c.theme.type.web.body = 'var(--x), serif'), /body/],
  ['font stack with calc()', (c) => (c.theme.type.web.body = "calc(1px), serif"), /body/],
  ['missing required colour', (c) => delete c.theme.light.color.textBody, /textBody/],
]) {
  test(`rejects: ${name}`, () => fails(fixture(mutate), pattern))
}

test('rejects a Famlin built-in id', () => fails(fixture((c) => (c.theme.id = 'glass'), 'glass'), /built-in/))
test('rejects directory/id mismatch', () => fails(fixture((c) => (c.theme.id = 'other')), /does not match the directory/))
test('accepts layered, inset and none shadows and quoted font stacks', () => {
  const ctx = fixture((c) => {
    c.theme.elevation.web.card = '0 1px 2px rgba(0, 0, 0, 0.2), inset 0px -1px 0 #ffffff'
    c.theme.elevation.web.raised = 'none'
    c.theme.type.web.body = "'Open Sans', system-ui, sans-serif"
  })
  assert.deepEqual(run(ctx).errors, [])
})
test('rejects symlinks under themes/', () => {
  const ctx = fixture()
  symlinkSync('/etc/passwd', join(ctx.dir, 'link.json'))
  fails(ctx, /symlinks are not allowed/)
})
test('rejects a symlinked fonts directory', () => {
  const ctx = fixture()
  symlinkSync('/tmp', join(ctx.dir, 'fonts'))
  fails(ctx, /symlinks are not allowed/)
})
test('rejects font asset names that differ only by case across themes', () => {
  const a = fixture(() => {}, 'sunset')
  addFont(a)
  const dir = join(a.root, 'themes', 'moonrise')
  cpSync(a.dir, dir, { recursive: true })
  const t = readJson(join(dir, 'theme.json'))
  t.id = 'moonrise'
  t.fonts[0].asset = 'TEST-regular.woff2'
  writeFileSync(join(dir, 'theme.json'), JSON.stringify(t))
  cpSync(join(dir, 'fonts', 'Test-Regular.woff2'), join(dir, 'fonts', 'TEST-regular.woff2'))
  cpSync(join(dir, 'fonts', 'Test-Regular.license.txt'), join(dir, 'fonts', 'TEST-regular.license.txt'))
  rmSync(join(dir, 'fonts', 'Test-Regular.woff2'))
  rmSync(join(dir, 'fonts', 'Test-Regular.license.txt'))
  fails(a, /unique across themes/)
})
test('contrast parse clamps out-of-range channels', async () => {
  const { parse } = await import('../scripts/lib/contrast.mjs')
  assert.deepEqual(parse('rgb(999, -5, 300)'), { r: 255, g: 0, b: 255, a: 1 })
})

test('rejects unexpected files in a theme dir', () => {
  const ctx = fixture()
  writeFileSync(join(ctx.dir, 'extra.css'), 'body{}')
  fails(ctx, /unexpected entry "extra.css"/)
})

test('rejects light contrast failure', () => fails(fixture((c) => (c.theme.light.color.textMuted = '#c8b8a8')), /light: WCAG AA/))
test('rejects dark contrast failure', () =>
  fails(fixture((c) => (c.theme.dark = { color: { ...c.theme.light.color, bg: '#1c1410' } })), /dark: WCAG AA/))
test('rejects white on a pale primary', () => fails(fixture((c) => (c.theme.light.color.primary = '#fdba74')), /white on primary/))

test('contrastFailures matches the ported rules', () => {
  assert.deepEqual(contrastFailures(readJson(join(sunset, 'theme.json')).light.color), [])
  assert.ok(contrastFailures({ ...readJson(join(sunset, 'theme.json')).light.color, textBody: '#cccccc' }).length > 0)
})

test('rejects bad woff2 magic bytes', () => {
  const ctx = fixture()
  addFont(ctx, { bytes: Buffer.from('not a font at all') })
  fails(ctx, /magic bytes/)
})
test('rejects an oversized font', () => {
  const ctx = fixture()
  addFont(ctx, { bytes: woff2(512 * 1024) })
  fails(ctx, /max 524288/)
})
test('rejects a missing licence text file', () => {
  const ctx = fixture()
  addFont(ctx, { license: null })
  fails(ctx, /licence text/)
})
test('rejects a licence outside the allow-list', () => {
  const ctx = fixture()
  addFont(ctx, { f: font({ license: 'GPL-3.0' }) })
  fails(ctx, /license/)
})
test('rejects more than 4 fonts', () => {
  const ctx = fixture()
  for (let i = 0; i < 5; i++) addFont(ctx, { f: font({ asset: `F${i}.woff2`, weight: 100 + i * 100 }) })
  fails(ctx, /fonts/)
})
test('rejects a declared font that is missing, and an undeclared file', () => {
  const ctx = fixture((c) => (c.theme.fonts = [font()]))
  fails(ctx, /declared but missing/)
  const ctx2 = fixture()
  mkdirSync(join(ctx2.dir, 'fonts'))
  writeFileSync(join(ctx2.dir, 'fonts', 'stray.woff2'), woff2())
  fails(ctx2, /not declared/)
})
test('rejects a font asset path with directories', () => {
  const ctx = fixture((c) => (c.theme.fonts = [font({ asset: '../x.woff2' })]))
  fails(ctx, /plain file name/)
})
test('rejects an oversized package', () => {
  fails(fixture((c) => (c.theme.type.web.body = 'a'.repeat(70000))), /max 65536|body/)
})

test('rejects a font asset name shared by two themes', () => {
  const a = fixture(() => {}, 'sunset')
  addFont(a)
  const dir = join(a.root, 'themes', 'moonrise')
  cpSync(a.dir, dir, { recursive: true })
  const t = readJson(join(dir, 'theme.json'))
  t.id = 'moonrise'
  writeFileSync(join(dir, 'theme.json'), JSON.stringify(t))
  fails(a, /unique across themes/)
})

test('build output is deterministic and matches the contract', () => {
  const { themes } = validateRepo(repo, { builtins })
  const a = buildRelease(themes)
  const b = buildRelease([...themes].reverse())
  assert.deepEqual(a.files.map((f) => [f.name, String(f.data)]), b.files.map((f) => [f.name, String(f.data)]))
  const catalog = JSON.parse(a.catalog)
  assert.equal(catalog.schemaVersion, 1)
  const [entry] = catalog.themes
  assert.equal(entry.id, 'sunset')
  assert.equal(entry.hasDark, false)
  assert.equal(entry.fonts, undefined)
  assert.deepEqual(Object.keys(entry), ['id', 'version', 'name', 'description', 'tags', 'style', 'hasDark', 'package'])
  const pkg = a.files.find((f) => f.name === entry.package.asset)
  assert.equal(entry.package.sha256, sha256(pkg.data))
  assert.deepEqual(JSON.parse(pkg.data), readJson(join(sunset, 'theme.json')))
})

test('build lists fonts with sha256 and derives hasDark', () => {
  const ctx = fixture((c) => {
    c.theme.dark = { color: { ...c.theme.light.color, bg: '#1c1410', textBody: '#f5e9e0', textTitle: '#fff7ed', textMuted: '#d6bfae', surface: '#2a1d16' } }
  })
  addFont(ctx)
  const { themes, errors } = validateRepo(ctx.root, { builtins })
  assert.deepEqual(errors, [])
  const { files, catalog } = buildRelease(themes)
  const entry = JSON.parse(catalog).themes[0]
  assert.equal(entry.hasDark, true)
  assert.equal(entry.fonts[0].asset, 'Test-Regular.woff2')
  assert.equal(entry.fonts[0].sha256, sha256(files.find((f) => f.name === 'Test-Regular.woff2').data))
  rmSync(ctx.root, { recursive: true, force: true })
})

test("Famlin's own generator renders every valid theme", async () => {
  const gen = await loadGenerator(findFamlinDir())
  const css = gen.renderThemeCss(readJson(join(sunset, 'theme.json')))
  assert.match(css, /:root\[data-theme='sunset'\]/)
  assert.match(css, /--fam-primary: #c2410c;/)
})

test('version bump: required when package changed, not for new or meta-only changes', () => {
  const s = (o) => ({ id: 'x', existedAtBase: true, packageChanged: true, baseVersion: '1.0.0', headVersion: '1.0.0', ...o })
  assert.equal(bumpErrors([s({})]).length, 1)
  assert.equal(bumpErrors([s({ headVersion: '0.9.0' })]).length, 1)
  assert.deepEqual(bumpErrors([s({ headVersion: '1.0.1' })]), [])
  assert.deepEqual(bumpErrors([s({ headVersion: '1.10.0', baseVersion: '1.9.0' })]), [])
  assert.deepEqual(bumpErrors([s({ existedAtBase: false })]), [])
  assert.deepEqual(bumpErrors([s({ packageChanged: false })]), [])
})
