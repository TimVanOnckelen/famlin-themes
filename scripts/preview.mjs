// Static HTML preview in dist/preview/: light + dark swatches and a sample
// card/button, styled by Famlin's own CSS generator (renderThemeCss).
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFamlinDir, loadGenerator } from './lib/famlin.mjs'
import { validateAll } from './lib/run.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { errors, themes } = await validateAll(root)
if (errors.length) {
  console.error(errors.map((e) => `error: ${e}`).join('\n'))
  process.exit(1)
}
const { renderThemeCss } = await loadGenerator(findFamlinDir())

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const out = join(root, 'dist', 'preview')
rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'fonts'), { recursive: true })
mkdirSync(join(out, 'screenshots'), { recursive: true })

const SWATCHES = ['primary', 'primaryDark', 'primaryLight', 'primaryTint', 'bg', 'surface', 'border', 'textMuted', 'textBody', 'textTitle']

function panel(t, scheme) {
  const c = t.theme[scheme].color
  const attrs = `data-theme="${esc(t.id)}"${scheme === 'dark' ? ' data-scheme="dark"' : ''}`
  const swatches = SWATCHES.map(
    (k) => `<div class="sw"><span style="background:${esc(c[k])}"></span><code>${k}</code><small>${esc(c[k])}</small></div>`
  ).join('')
  return `<section class="panel" ${attrs}>
  <h3>${scheme}</h3>
  <div class="swatches">${swatches}</div>
  <article class="sample">
    <h4>Grandma's garden</h4>
    <p>A sample post with some body text and <span class="muted">muted details</span>.</p>
    <button type="button">Share</button>
  </article>
</section>`
}

const fontFaces = themes
  .flatMap((t) => t.fonts)
  .map((f) => {
    copyFileSync(f.path, join(out, 'fonts', f.asset))
    return `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.style};src:url('fonts/${f.asset}') format('woff2');}`
  })
  .join('\n')

const generated = themes.map((t) => renderThemeCss(t.theme)).join('\n')
const body = themes
  .map((t) => {
    const dark = t.theme.dark ? panel(t, 'dark') : '<p class="muted">No dark variant.</p>'
    const shots = t.screenshots
      .map((s) => {
        const file = `${t.id}-${s.name}.${s.ext}`
        writeFileSync(join(out, 'screenshots', file), s.bytes)
        return `<figure class="${esc(s.device)}"><img src="screenshots/${esc(file)}" alt="${esc(s.alt.en)}" width="${s.width}" height="${s.height}"><figcaption>${esc(s.device)} · ${esc(s.name)}.${s.ext} · ${s.width}×${s.height} · ${Math.round(s.bytes.length / 1024)} KB</figcaption></figure>`
      })
      .join('')
    return `<div class="theme"><h2>${esc(t.meta.name.en)} <small>${esc(t.id)} ${esc(t.meta.version)} · style ${esc(t.theme.style)}</small></h2>
<p>${esc(t.meta.description.en)}</p>
<div class="shots">${shots}</div>
<div class="row">${panel(t, 'light')}${dark}</div></div>`
  })
  .join('\n')

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Famlin themes preview</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${fontFaces}
${generated}
body{font-family:system-ui,sans-serif;margin:2rem;background:#fff;color:#111}
.shots{display:flex;gap:1rem;flex-wrap:wrap;margin-bottom:1rem}.shots figure{margin:0;flex:1 1 360px;max-width:720px}.shots figure.mobile{flex:0 1 200px}.shots img{width:100%;height:auto;border:1px solid #8884;border-radius:8px}.shots figcaption{font-size:.75rem;color:#555}
.row{display:flex;gap:1rem;flex-wrap:wrap}
.panel{flex:1 1 360px;padding:1rem;background:var(--fam-bg);color:var(--fam-text-body);border:1px solid var(--fam-border);border-radius:var(--r-md,8px);font-family:var(--fam-font-body)}
.panel h3{margin:0 0 .5rem;color:var(--fam-text-title)}
.swatches{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:.5rem;margin-bottom:1rem}
.sw{display:flex;flex-direction:column;font-size:.75rem}.sw span{height:2rem;border:1px solid #8884;border-radius:4px}
.sample{background:var(--fam-surface);border:1px solid var(--fam-border);border-radius:var(--r-lg,12px);box-shadow:var(--shadow-card);padding:1rem}
.sample h4{margin:0 0 .5rem;color:var(--fam-text-title)}
.muted{color:var(--fam-text-muted)}
button{background:var(--fam-grad);color:#fff;border:0;border-radius:var(--r-input,8px);padding:.5rem 1rem;font:inherit}
</style></head><body>
<h1>Famlin themes preview</h1>
<p>Colours, shapes, shadows and fonts from each package; the built-in style (bevel, glass, ...) is not drawn here.</p>
${body}
</body></html>
`
writeFileSync(join(out, 'index.html'), html)
console.log(`wrote dist/preview/index.html (${themes.length} theme(s))`)
