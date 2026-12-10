import { z } from 'zod'
import { ALLOWED_STYLES } from './famlin.mjs'

export const ID_RE = /^[a-z][a-z0-9-]{1,30}$/
export const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
export const TAGS = ['modern', 'retro', 'dark', 'colourful', 'minimal']
export const LICENSES = ['OFL-1.1', 'Apache-2.0', 'MIT', 'CC0-1.0']
export const LIMITS = { catalog: 256 * 1024, package: 64 * 1024, font: 512 * 1024, fonts: 4 }
// At most 3: Famlin drops a catalog entry's whole screenshot list when it has more.
export const SCREENSHOT_LIMITS = { min: 2, max: 3, bytes: 500 * 1024, minWidth: 600, maxWidth: 2400, minHeight: 400, maxHeight: 2400 }
// A portrait screenshot (taller than wide) is a phone screenshot, a landscape
// one is desktop. Every theme needs at least one of each.
export const SCREENSHOT_DEVICES = ['desktop', 'mobile']
export const screenshotDevice = ({ width, height }) => (height > width ? 'mobile' : 'desktop')
export const SCREENSHOT_FILE_RE = /^([a-z0-9][a-z0-9-]{0,40})\.(png|webp)$/

// Values are interpolated into generated CSS, so every string is matched
// against a strict allow-list shape: no url(), no braces, no semicolons.
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'must be #rrggbb')
const CH = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)'
const ALPHA = '(?:0|1|0?\\.\\d+|1\\.0+)'
const RGBA_SRC = `rgba?\\(\\s*${CH}\\s*,\\s*${CH}\\s*,\\s*${CH}\\s*(?:,\\s*${ALPHA}\\s*)?\\)`
const COLOR_SRC = `(?:#[0-9a-fA-F]{6}|${RGBA_SRC})`
const rgba = z.string().regex(new RegExp(`^${RGBA_SRC}$`), 'channels must be 0-255, alpha 0-1')
const color = z.union([hex, rgba], { error: 'must be #rrggbb or rgb()/rgba() (channels 0-255, alpha 0-1)' })
// Text, primary and backdrops are read by the contrast check; keep them opaque hex.
const opaque = hex
const px = z.number().int().min(0).max(64)

const colorSet = z
  .object({
    primary: opaque,
    primaryDark: color,
    primaryLight: color,
    primaryTint: color,
    primaryBorder: color,
    bg: opaque,
    loginBgFrom: color,
    loginBgTo: color,
    surface: color,
    border: color,
    textMuted: opaque,
    textBody: opaque,
    textTitle: opaque,
    feedGap: color.optional(),
    iconButtonBg: color.optional(),
    bevelLight: color.optional(),
    bevelShadow: color.optional(),
    bevelDark: color.optional(),
    glassFrom: opaque.optional(),
    glassTo: opaque.optional(),
    glassBorder: color.optional(),
  })
  .strict()

// One CSS shadow layer: (inset )?<len> <len>( <len>( <len>)?)? <colour>; or `none`.
const LEN = '(?:0|-?\\d{1,3}(?:\\.\\d{1,2})?px)'
const LAYER = `(?:inset )?${LEN} ${LEN}(?: ${LEN}(?: ${LEN})?)? ${COLOR_SRC}`
export const SHADOW_RE = new RegExp(`^(?:none|${LAYER}(?:, ${LAYER})*)$`)
const shadow = z.string().max(300).regex(SHADOW_RE, 'invalid shadow (use: <x>px <y>px [<blur>px [<spread>px]] <colour>, or none)')
const shadowMobile = z
  .object({
    y: z.number().min(-64).max(64),
    opacity: z.number().min(0).max(1),
    radius: z.number().min(0).max(64),
    elevation: z.number().int().min(0).max(24),
  })
  .strict()

// Comma list of 'Quoted Name' (letters, digits, spaces, hyphens) or bare identifier words.
const FONT_ITEM = `(?:'[A-Za-z0-9][A-Za-z0-9 \\-]*'|-?[A-Za-z][A-Za-z0-9\\-]*)`
export const FONT_STACK_RE = new RegExp(`^${FONT_ITEM}(?:, ${FONT_ITEM})*$`)
const fontFamily = z.string().max(300).regex(FONT_STACK_RE, "comma list of 'Quoted Name' or bare words; no url(), var(), calc() or parentheses")
const familyName = z.string().min(1).max(60).regex(/^[A-Za-z0-9 \-]+$/, 'letters, digits, spaces and - only')
export const FONT_ASSET_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.woff2$/

const font = z
  .object({
    family: familyName,
    weight: z.number().int().min(100).max(900),
    style: z.enum(['normal', 'italic']),
    asset: z.string().regex(FONT_ASSET_RE, 'must be a plain file name ending in .woff2'),
    license: z.enum(LICENSES),
  })
  .strict()

export const themeSchema = z
  .object({
    id: z.string().regex(ID_RE, 'must match ^[a-z][a-z0-9-]{1,30}$'),
    style: z.enum(ALLOWED_STYLES),
    light: z.object({ color: colorSet }).strict(),
    dark: z.object({ color: colorSet }).strict().optional(),
    shape: z
      .object({
        web: z.object({ sm: px, input: px, md: px, lg: px, pill: px.optional() }).strict(),
        mobile: z
          .object({
            s: px, sm: px, input: px, md: px, card: px, lg: px, feedBlock: px, xl: px, xxl: px, xxxl: px, pill: px.optional(),
          })
          .strict(),
      })
      .strict(),
    elevation: z
      .object({
        web: z.object({ card: shadow, raised: shadow }).strict(),
        mobile: z
          .object({
            card: shadowMobile, cardSubtle: shadowMobile, feature: shadowMobile, section: shadowMobile,
            raised: shadowMobile.optional(), panel: shadowMobile.optional(), sticky: shadowMobile.optional(), row: shadowMobile.optional(),
          })
          .strict(),
      })
      .strict(),
    type: z.object({ web: z.object({ body: fontFamily }).strict() }).strict(),
    fonts: z.array(font).max(LIMITS.fonts).optional(),
    // Where the menus go, independent of the style's look. Every key is
    // optional; what a theme leaves out comes from its style. Keep in step
    // with Famlin's ThemeLayout (packages/api-client/src/themes.ts).
    layout: z
      .object({
        // dock, rail, header and drawer need a Famlin that knows them: older
        // servers refuse to install a package that names one (themeInvalid).
        webNav: z.enum(['sidebar', 'topbar', 'dock', 'rail', 'header', 'drawer']).optional(),
        mobileTabBar: z.enum(['bottom', 'top', 'floating']).optional(),
        webShortcutsColumn: z.boolean().optional(),
        webComposerCard: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()

const localized = (what) =>
  z
    .record(z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, 'language code'), z.string().min(1).max(what.max))
    .refine((o) => typeof o.en === 'string', { error: 'needs an "en" entry' })

const screenshotEntry = z
  .object({
    file: z.string().regex(SCREENSHOT_FILE_RE, 'must be <name>.png or <name>.webp (name: a-z, 0-9, -, at most 41 characters)'),
    alt: localized({ max: 200 }),
  })
  .strict()

const authorSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(60)
      .refine((v) => !/[\u0000-\u001f\u007f<>]/.test(v) && v.trim() === v, { error: 'plain text only: no control characters or < >, no surrounding spaces' }),
    github: z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, 'must be a GitHub login (not a URL)').optional(),
  })
  .strict()

export const metaSchema = z
  .object({
    version: z.string().regex(SEMVER_RE, 'must be semver x.y.z'),
    name: localized({ max: 40 }),
    description: localized({ max: 200 }),
    author: authorSchema,
    tags: z.array(z.enum(TAGS)).max(TAGS.length).refine((t) => new Set(t).size === t.length, { error: 'duplicate tag' }),
    screenshots: z
      .array(screenshotEntry)
      .min(1) // every file must be listed: the file count is checked on screenshots/
      .max(SCREENSHOT_LIMITS.max)
      .refine((a) => new Set(a.map((e) => e.file)).size === a.length, { error: 'duplicate screenshot file' })
      .optional(),
  })
  .strict()
