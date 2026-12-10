// Usage: npm run screenshot -- <theme-id> [--mobile] [--dark] [--name feed] [--out file]
//
// Renders the REAL Famlin web app with your theme and saves the feed as a
// screenshot (PNG; re-encoded as WebP if the PNG is over the size limit) into
// themes/<id>/screenshots/<name>.<ext>:
//   - desktop (default): 1280x800, name "feed";
//   - --mobile: a 390x844 phone at 2x (780x1688, portrait), name "mobile".
// --dark draws the dark variant and adds "-dark" to the default name.
//
// How: the built Famlin web app (backend/dist/web in a Famlin checkout) is
// served by a tiny static server, its /api calls are answered with a small
// fictional family (no network, no real data), and your theme is installed the
// way a server would install it: the stylesheet comes from Famlin's own
// renderThemeCss and is linked from /themes/<id>/<version>/theme.css.
//
// Needs (none of these are dependencies of this repo):
//   - FAMLIN_DIR (or ../famlin) with a built web app: `npm run build:web` there
//   - Playwright with Chromium: `npm i --no-save playwright && npx playwright install chromium`
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findFamlinDir, loadGenerator } from './lib/famlin.mjs'
import { SCREENSHOT_LIMITS } from './lib/schema.mjs'
import { validateAll } from './lib/run.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (n) => args.includes(`--${n}`)
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d)
const id = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--name', '--out'].includes(args[i - 1])))
if (!id) {
  console.error('usage: npm run screenshot -- <theme-id> [--mobile] [--dark] [--name feed] [--out file]')
  process.exit(2)
}
const mobile = flag('mobile')
const name = opt('name', `${mobile ? 'mobile' : 'feed'}${flag('dark') ? '-dark' : ''}`)
if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(name)) {
  console.error('error: --name must match ^[a-z0-9][a-z0-9-]{0,40}$')
  process.exit(2)
}

let chromium
try {
  ;({ chromium } = await import('playwright'))
} catch {
  // A global install is found through NODE_PATH by require(), not by import.
  try {
    ;({ chromium } = createRequire(import.meta.url)('playwright'))
  } catch {
    /* handled below */
  }
}
if (!chromium) {
  console.error('error: Playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium')
  process.exit(1)
}

const famlinDir = findFamlinDir()
const webDir = join(famlinDir, 'backend/dist/web')
if (!existsSync(join(webDir, 'index.html'))) {
  console.error(`error: ${webDir} has no built web app. Run "npm run build:web" in ${famlinDir} first.`)
  process.exit(1)
}
const { themes, errors } = await validateAll(root)
const t = themes.find((x) => x.id === id)
if (!t) {
  console.error(`error: no theme "${id}" in themes/`)
  process.exit(1)
}
// Screenshots may not exist yet (that is what we are making), here or in another
// theme, so ignore screenshot errors.
const real = errors.filter((e) => !/screenshots/.test(e))
if (real.length || !t.theme || !t.meta) {
  console.error(real.map((e) => `error: ${e}`).join('\n'))
  process.exit(1)
}
if (flag('dark') && !t.theme.dark) {
  console.error('error: this theme has no dark variant')
  process.exit(1)
}

const { renderThemeCss } = await loadGenerator(famlinDir)
let css = renderThemeCss(t.theme)
for (const f of t.fonts) {
  css = `@font-face{font-family:'${f.family}';font-weight:${f.weight};font-style:${f.style};src:url(data:font/woff2;base64,${f.bytes.toString('base64')}) format('woff2');}\n${css}`
}
const version = t.meta.version
const cssUrl = `/themes/${id}/${version}/theme.css`

// ---- fictional family -------------------------------------------------------
const now = Date.now()
const hoursAgo = (h) => new Date(now - h * 3600e3).toISOString()
const people = [
  { id: 'u0', name: 'Maya Lindqvist' },
  { id: 'u1', name: 'Oskar Lindqvist' },
  { id: 'u2', name: 'Grandma Ines' },
  { id: 'u3', name: 'Theo Brandt' },
].map((p) => ({ ...p, avatarUrl: null }))
const scene = (a, b, c) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="840" cy="300" r="110" fill="#fff6" /><path d="M0 560 Q300 400 600 540 T1200 500 V800 H0Z" fill="${c}"/><path d="M0 660 Q400 560 800 650 T1200 620 V800 H0Z" fill="#0003"/></svg>`
const scenes = { '/uploads/lake.jpg': scene('#fcd9a8', '#f4a6a0', '#3b6e5b'), '/uploads/hills.jpg': scene('#bfe0f5', '#f6eac8', '#6a9a48') }
const post = (i, o) => ({
  id: 'p' + i, groupId: 'g1', group: { id: 'g1', name: 'The Lindqvists' }, type: 'UPDATE', uploadedAssetUrls: [], people: [],
  likeCount: 0, likedByMe: false, myReaction: null, reactions: {}, recentReactors: [], favoritedByMe: false, commentCount: 0,
  ...o, authorId: o.author.id,
})
const posts = [
  post(2, { author: people[1], createdAt: hoursAgo(9), type: 'MILESTONE', milestoneTag: 'First day of school', content: 'Backpack packed, shoes tied, and not a single tear (from her, at least).', likeCount: 6, reactions: { LOVE: 6 }, recentReactors: [people[0], people[2]], commentCount: 8 }),
  post(1, { author: people[2], createdAt: hoursAgo(3), content: 'Sunday walk by the lake. The whole family came along, and Theo insisted on carrying the picnic basket the entire way.', uploadedAssetUrls: ['/uploads/lake.jpg'], likeCount: 5, likedByMe: true, myReaction: 'LOVE', reactions: { LOVE: 4, LIKE: 1 }, recentReactors: [people[1], people[3]], commentCount: 3 }),
  post(3, { author: people[0], createdAt: hoursAgo(26), content: 'The tomatoes finally turned red. Dinner is sorted for the whole week.', uploadedAssetUrls: ['/uploads/hills.jpg'], likeCount: 3, reactions: { LIKE: 3 }, recentReactors: [people[1]], commentCount: 2 }),
  post(4, { author: people[3], createdAt: hoursAgo(50), content: 'Who is bringing the dessert on Saturday?', likeCount: 1, reactions: { LIKE: 1 }, commentCount: 4 }),
]
const me = { ...people[0], email: 'maya@example.com', isAdmin: false, hasPassword: true, emailOnNewPost: true, emailOnNewComment: true, emailOnNewLike: true, pushOnNewPost: true, pushOnNewComment: true, pushOnNewLike: true, uiTheme: id }
const groups = [
  { id: 'g1', name: 'The Lindqvists', createdAt: '2020-01-01', chitchatEnabled: true, storiesEnabled: true, allowedPostTypes: ['UPDATE', 'MILESTONE', 'POLL'], myRole: 'MEMBER' },
  { id: 'g2', name: 'Cousins', createdAt: '2020-01-01', chitchatEnabled: false, storiesEnabled: true, allowedPostTypes: ['UPDATE'], myRole: 'MEMBER' },
]
const offered = [
  { id: 'famlin', style: 'flat', minClient: { web: 1, mobile: 1 }, hasDark: false, version: 1, name: 'Famlin', description: '', tags: [] },
  { id: t.id, style: t.theme.style, minClient: { web: 4, mobile: 4 }, hasDark: Boolean(t.theme.dark), source: 'catalog', ...(t.theme.layout ? { layout: t.theme.layout } : {}), version: 1, packageVersion: version, cssUrl, name: t.meta.name.en, description: '', tags: [] },
]
function api(p) {
  if (p === '/api/auth/me') return me
  if (p === '/api/auth/server-info')
    return { version: '1.0.0', minAppVersion: '0.0.0', features: ['directMessages', 'paginatedComments', 'uiThemes', 'themeCatalogs', 'stories'], limits: {}, branding: null, themes: { default: 'famlin', offered }, readOnly: false }
  if (p === '/api/groups') return groups
  if (p === '/api/posts') return { items: posts, nextCursor: null }
  if (p === '/api/uploads/media-token') return { token: 'x' }
  if (p === '/api/notifications/unread-count') return 2
  if (/^\/api\/groups\/[^/]+\/members$/.test(p)) return people.map((x, i) => ({ ...x, isAdmin: false, role: i ? 'MEMBER' : 'ADMIN' }))
  if (p === '/api/chat/conversations/unread') return { total: 0, conversations: {} }
  if (p === '/api/stories' || p === '/api/posts/on-this-day' || p === '/api/circles') return []
  return { items: [], nextCursor: null }
}

const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const send = (type, body) => (res.writeHead(200, { 'content-type': type }), res.end(body))
  if (url.pathname === cssUrl) return send('text/css', css)
  if (scenes[url.pathname]) return send('image/svg+xml', scenes[url.pathname])
  if (url.pathname.startsWith('/api/')) return send('application/json', JSON.stringify(api(url.pathname)))
  let f = join(webDir, decodeURIComponent(url.pathname))
  if (!f.startsWith(webDir) || !existsSync(f) || statSync(f).isDirectory()) f = join(webDir, 'index.html')
  send(mime[extname(f)] ?? 'application/octet-stream', readFileSync(f))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch()
try {
  const device = mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }
  const ctx = await browser.newContext({
    ...device, locale: 'en-US', reducedMotion: 'reduce',
    colorScheme: flag('dark') ? 'dark' : 'light',
  })
  await ctx.addInitScript(() => localStorage.setItem('famlin_token', 'x'))
  const page = await ctx.newPage()
  await page.goto(origin + '/')
  await page.waitForSelector('[role="article"]', { timeout: 15000 })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(800)
  let ext = 'png'
  let data = await page.screenshot({ type: 'png' })
  if (data.length > SCREENSHOT_LIMITS.bytes) {
    // Too big for the limit: re-encode as WebP with Chromium's own encoder.
    const b64 = await page.evaluate(async (png) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob())
      const c = new OffscreenCanvas(img.width, img.height)
      c.getContext('2d').drawImage(img, 0, 0)
      const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.9 })
      return btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())))
    }, data.toString('base64'))
    data = Buffer.from(b64, 'base64')
    ext = 'webp'
  }
  const out = opt('out', join(root, 'themes', id, 'screenshots', `${name}.${ext}`))
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, data)
  console.log(`wrote ${out} (${Math.round(data.length / 1024)} KB)`)
  if (data.length > SCREENSHOT_LIMITS.bytes) console.error('warning: still over the size limit')
} finally {
  await browser.close()
  server.close()
}
