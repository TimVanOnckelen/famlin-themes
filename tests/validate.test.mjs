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
import { readImageInfo } from '../scripts/lib/image.mjs'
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

test('the catalog themes in this repo are valid', () => {
  const { errors, themes } = validateRepo(repo, { builtins })
  assert.deepEqual(errors, [])
  assert.deepEqual(themes.map((t) => t.id).sort(), ['classic95', 'glass', 'glossy07', 'mono', 'snapshot', 'social', 'sunset'])
})

test('built-in ids include famlin, not the official catalog themes', () => {
  assert.ok(builtins.has('famlin'))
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
  ['missing author', (c) => delete c.meta.author, /author/],
  ['empty author name', (c) => (c.meta.author = { name: '' }), /author/],
  ['author name too long', (c) => (c.meta.author = { name: 'x'.repeat(61) }), /author/],
  ['author name with markup', (c) => (c.meta.author = { name: '<b>x</b>' }), /author/],
  ['author name with control char', (c) => (c.meta.author = { name: 'a\nb' }), /author/],
  ['author github as URL', (c) => (c.meta.author = { name: 'x', github: 'https://github.com/x' }), /author/],
  ['author github with leading dash', (c) => (c.meta.author = { name: 'x', github: '-x' }), /author/],
  ['author extra key', (c) => (c.meta.author = { name: 'x', email: 'a@b.c' }), /author|unrecognized/i],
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
  ['unknown layout key', (c) => (c.theme.layout = { sidebarSide: 'right' }), /layout/],
  ['unknown webNav value', (c) => (c.theme.layout = { webNav: 'left' }), /webNav/],
  ['unknown mobileTabBar value', (c) => (c.theme.layout = { mobileTabBar: 'side' }), /mobileTabBar/],
  ['non-boolean webComposerCard', (c) => (c.theme.layout = { webComposerCard: 'yes' }), /webComposerCard/],
]) {
  test(`rejects: ${name}`, () => fails(fixture(mutate), pattern))
}

test('rejects a Famlin built-in id', () => fails(fixture((c) => (c.theme.id = 'famlin'), 'famlin'), /built-in/))

test('accepts a partial and a full layout', () => {
  for (const layout of [
    { webNav: 'topbar' },
    { webNav: 'dock' },
    { webNav: 'rail' },
    { webNav: 'header' },
    { webNav: 'drawer' },
    { webNav: 'sidebar', mobileTabBar: 'floating', webShortcutsColumn: true, webComposerCard: false },
  ])
    assert.deepEqual(run(fixture((c) => (c.theme.layout = layout))).errors, [])
})

test('accepts author with and without github', () => {
  for (const author of [{ name: 'Ann' }, { name: 'Ann', github: 'ann-1' }]) assert.deepEqual(run(fixture((c) => (c.meta.author = author))).errors, [])
})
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
  const entry = catalog.themes.find((t) => t.id === 'sunset')
  assert.deepEqual(entry.author, { name: 'Famlin', github: 'TimVanOnckelen' })
  assert.equal(entry.hasDark, false)
  assert.equal(entry.fonts, undefined)
  assert.deepEqual(Object.keys(entry), ['id', 'version', 'name', 'description', 'author', 'tags', 'style', 'hasDark', 'package', 'screenshots'])
  const pkg = a.files.find((f) => f.name === entry.package.asset)
  assert.equal(entry.package.sha256, sha256(pkg.data))
  assert.deepEqual(JSON.parse(pkg.data), readJson(join(sunset, 'theme.json')))
  const [shot] = entry.screenshots
  assert.equal(shot.asset, `sunset-${entry.version}-feed.png`)
  assert.equal(shot.sha256, sha256(a.files.find((f) => f.name === shot.asset).data))
  assert.equal(shot.alt.en, readJson(join(sunset, 'meta.json')).screenshots[0].alt.en)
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

// ---- screenshots ----------------------------------------------------------
const crc = (buf) => {
  let c = ~0
  for (const b of buf) {
    c ^= b
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const sum = Buffer.alloc(4)
  sum.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, sum])
}
// A real, tiny PNG of a given size (all pixels black); only the header matters to the validator.
function png(w, h, pad = 0) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8
  ihdr[9] = 0
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', Buffer.alloc(pad)), chunk('IEND', Buffer.alloc(0))])
}
const riff = (type, payload) => {
  const size = Buffer.alloc(4)
  size.writeUInt32LE(payload.length + 4 + 4 + 4)
  const csize = Buffer.alloc(4)
  csize.writeUInt32LE(payload.length)
  return Buffer.concat([Buffer.from('RIFF'), size, Buffer.from('WEBP'), Buffer.from(type, 'latin1'), csize, payload])
}
function webpLossy(w, h) {
  const p = Buffer.alloc(10)
  p.set([0x10, 0x00, 0x00, 0x9d, 0x01, 0x2a], 0)
  p.writeUInt16LE(w | (1 << 14), 6) // scale bits must be masked off
  p.writeUInt16LE(h, 8)
  return riff('VP8 ', p)
}
function webpLossless(w, h) {
  const p = Buffer.alloc(10)
  p[0] = 0x2f
  p.writeUInt32LE(((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), 1)
  return riff('VP8L', p)
}
function webpExtended(w, h) {
  const p = Buffer.alloc(10)
  p.writeUIntLE(w - 1, 4, 3)
  p.writeUIntLE(h - 1, 7, 3)
  return riff('VP8X', p)
}

test('image header parser reads PNG and every WebP flavour', () => {
  assert.deepEqual(readImageInfo(png(1280, 800)), { format: 'png', width: 1280, height: 800 })
  assert.deepEqual(readImageInfo(webpLossy(1280, 800)), { format: 'webp', width: 1280, height: 800 })
  assert.deepEqual(readImageInfo(webpLossless(2400, 401)), { format: 'webp', width: 2400, height: 401 })
  assert.deepEqual(readImageInfo(webpExtended(600, 2400)), { format: 'webp', width: 600, height: 2400 })
  assert.deepEqual(readImageInfo(readFileSync(join(sunset, 'screenshots', 'feed.png'))).format, 'png')
})
test('image header parser rejects junk', () => {
  assert.throws(() => readImageInfo(Buffer.from('GIF89a......................')), /magic bytes/)
  assert.throws(() => readImageInfo(Buffer.alloc(3)), /magic bytes/)
  assert.throws(() => readImageInfo(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(30)])), /IHDR/)
  assert.throws(() => readImageInfo(riff('VP8 ', Buffer.alloc(10))), /start code/)
  assert.throws(() => readImageInfo(riff('ANIM', Buffer.alloc(10))), /unsupported/)
  assert.throws(() => readImageInfo(Buffer.from('RIFF\0\0\0\0WEBPVP8L')), /truncated/)
})

const shots = (ctx) => join(ctx.dir, 'screenshots')
const setShots = (ctx, files) => {
  rmSync(shots(ctx), { recursive: true, force: true })
  mkdirSync(shots(ctx), { recursive: true })
  for (const [n, data] of Object.entries(files)) writeFileSync(join(shots(ctx), n), data)
  delete ctx.meta.screenshots
}

test('accepts up to three screenshots (png and webp) in name order with default alt and device', () => {
  const ctx = fixture((c) => setShots(c, { 'b.webp': webpLossy(1280, 800), 'a.png': png(1280, 800), 'c.webp': webpLossless(780, 1688) }))
  const { errors, themes } = validateRepo(ctx.root, { builtins })
  assert.deepEqual(errors, [])
  assert.deepEqual(themes[0].screenshots.map((s) => s.file), ['a.png', 'b.webp', 'c.webp'])
  assert.deepEqual(themes[0].screenshots[0].alt, { en: 'Sunset' })
  const entry = JSON.parse(buildRelease(themes).catalog).themes[0]
  assert.deepEqual(entry.screenshots.map((s) => s.asset), ['sunset-1.1.1-a.png', 'sunset-1.1.1-b.webp', 'sunset-1.1.1-c.webp'])
  assert.deepEqual(entry.screenshots[0].alt, { en: 'Sunset' })
  assert.deepEqual(entry.screenshots.map((s) => [s.device, s.width, s.height]), [['desktop', 1280, 800], ['desktop', 1280, 800], ['mobile', 780, 1688]])
  rmSync(ctx.root, { recursive: true, force: true })
})
test('meta.json screenshots set order and alt text', () => {
  const ctx = fixture((c) => {
    setShots(c, { 'a.png': png(1280, 800), 'b.png': png(780, 1688) })
    c.meta.screenshots = [{ file: 'b.png', alt: { en: 'B', nl: 'Bee' } }, { file: 'a.png', alt: { en: 'A' } }]
  })
  const { errors, themes } = validateRepo(ctx.root, { builtins })
  assert.deepEqual(errors, [])
  const entry = JSON.parse(buildRelease(themes).catalog).themes[0]
  assert.deepEqual(entry.screenshots.map((s) => [s.asset, s.alt.en]), [['sunset-1.1.1-b.png', 'B'], ['sunset-1.1.1-a.png', 'A']])
  rmSync(ctx.root, { recursive: true, force: true })
})
test('build is deterministic with screenshots', () => {
  const { themes } = validateRepo(repo, { builtins })
  const a = buildRelease(themes)
  const b = buildRelease(validateRepo(repo, { builtins }).themes)
  assert.deepEqual(a.files.map((f) => [f.name, sha256(f.data)]), b.files.map((f) => [f.name, sha256(f.data)]))
  assert.ok(a.files.some((f) => f.name === 'sunset-1.1.1-feed.png') && a.files.some((f) => f.name === 'sunset-1.1.1-mobile.png'))
})

for (const [name, files, pattern] of [
  ['no screenshots dir', null, /screenshots\/ is required/],
  ['empty screenshots dir', {}, /0 file\(s\): 2 to 3 required/],
  ['only a desktop screenshot', { 'a.png': png(1280, 800) }, /needs a mobile screenshot/],
  ['two desktop screenshots', { 'a.png': png(1280, 800), 'b.png': png(1280, 800) }, /needs a mobile screenshot/],
  ['only mobile screenshots', { 'a.png': png(780, 1688), 'b.png': png(780, 1688) }, /needs a desktop screenshot/],
  ['a square screenshot is not mobile', { 'a.png': png(1280, 800), 'b.png': png(1000, 1000) }, /needs a mobile screenshot/],
  ['four screenshots', { 'a.png': png(1280, 800), 'b.png': png(1280, 800), 'c.png': png(780, 1688), 'd.png': png(780, 1688) }, /4 file\(s\)/],
  ['bad file name', { 'Feed.png': png(1280, 800) }, /file name must be/],
  ['bad extension', { 'feed.jpg': png(1280, 800) }, /file name must be/],
  ['same name, two extensions', { 'a.png': png(1280, 800), 'a.webp': webpLossy(1280, 800) }, /same name/],
  ['png extension but webp content', { 'a.png': webpLossy(1280, 800) }, /content is WEBP, not \.png/],
  ['bad magic bytes', { 'a.png': Buffer.from('definitely not an image, just text') }, /magic bytes/],
  ['too narrow', { 'a.png': png(599, 800) }, /width 599px/],
  ['too wide', { 'a.webp': webpLossy(2401, 800) }, /width 2401px/],
  ['too short', { 'a.png': png(1280, 399) }, /height 399px/],
  ['too tall', { 'a.webp': webpExtended(1280, 2401) }, /height 2401px/],
  ['over 500 KB', { 'a.png': png(1280, 800, 500 * 1024) }, /max 512000/],
  ['a directory', { 'a.png': null }, /regular file/],
]) {
  test(`rejects screenshots: ${name}`, () => {
    const ctx = fixture((c) => {
      if (files === null) {
        rmSync(shots(c), { recursive: true, force: true })
        delete c.meta.screenshots
        return
      }
      setShots(c, Object.fromEntries(Object.entries(files).filter(([, v]) => v)))
      for (const [n, v] of Object.entries(files)) if (v === null) mkdirSync(join(shots(c), n))
    })
    fails(ctx, pattern)
  })
}
test('rejects a symlinked screenshot', () => {
  const ctx = fixture((c) => setShots(c, { 'a.png': png(1280, 800), 'm.png': png(780, 1688) }))
  symlinkSync(join(shots(ctx), 'a.png'), join(shots(ctx), 'b.png'))
  fails(ctx, /symlinks are not allowed/)
})
test('rejects a symlinked screenshots directory', () => {
  const ctx = fixture((c) => {
    rmSync(shots(c), { recursive: true, force: true })
    delete c.meta.screenshots
  })
  symlinkSync(join(sunset, 'screenshots'), shots(ctx))
  fails(ctx, /symlinks are not allowed/)
})
for (const [name, shotsMeta, pattern] of [
  ['listed file that does not exist', [{ file: 'feed.png', alt: { en: 'x' } }, { file: 'nope.png', alt: { en: 'x' } }], /"nope.png" does not exist/],
  ['file present but not listed', [{ file: 'other.png', alt: { en: 'x' } }], /not listed in meta.json/],
  ['alt without en', [{ file: 'feed.png', alt: { nl: 'x' } }], /en/],
  ['extra key', [{ file: 'feed.png', alt: { en: 'x' }, sort: 1 }], /unrecognized|sort/i],
  ['duplicate file', [{ file: 'feed.png', alt: { en: 'x' } }, { file: 'feed.png', alt: { en: 'y' } }], /duplicate screenshot/],
  ['empty array', [], /screenshots/],
  ['too many', [1, 2, 3, 4].map((i) => ({ file: `s${i}.png`, alt: { en: 'x' } })), /screenshots/],
  ['alt too long', [{ file: 'feed.png', alt: { en: 'x'.repeat(201) } }], /alt|en/],
]) {
  test(`rejects meta screenshots: ${name}`, () => {
    const ctx = fixture((c) => {
      setShots(c, { 'feed.png': png(1280, 800), 'other.png': png(780, 1688) })
      c.meta.screenshots = shotsMeta
    })
    fails(ctx, pattern)
  })
}

test('version bump: screenshot changes count as package changes', () => {
  const s = { id: 'x', existedAtBase: true, packageChanged: true, baseVersion: '1.0.0', headVersion: '1.0.0' }
  assert.match(bumpErrors([s])[0], /screenshots/)
})
