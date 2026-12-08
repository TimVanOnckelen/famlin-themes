// WCAG AA rules, ported faithfully from the test "WCAG AA contrast" in
// packages/design-tokens/tests/themes.test.mjs of TimVanOnckelen/famlin
// (not importable there: it lives inside a test file). Keep in sync.

export const parse = (value) => {
  const m = value.match(/^rgba?\(([^)]+)\)$/)
  if (m) {
    const [r, g, b, a = '1'] = m[1].split(',').map((v) => parseFloat(v))
    // Clamp like a browser does, so out-of-range values can't skew the maths.
    const c = (v, max) => Math.min(max, Math.max(0, Number.isNaN(v) ? 0 : v))
    return { r: c(r, 255), g: c(g, 255), b: c(b, 255), a: c(a, 1) }
  }
  const n = parseInt(value.slice(1), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 }
}
// Composite a (possibly translucent) colour over an opaque backdrop.
export const over = (fg, backdrop) => {
  const f = parse(fg)
  const b = parse(backdrop)
  return { r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a) }
}
export const lum = ({ r, g, b }) => {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}
export const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Returns a list of human-readable failures for one colour set (light or dark).
export function contrastFailures(c) {
  const failures = []
  const surfaces = {
    bg: c.bg,
    ...Object.fromEntries(['glassFrom', 'glassTo'].filter((k) => c[k]).map((k) => [k, c[k]])),
  }
  const check = (ratio, label) => {
    if (!(ratio >= 4.5)) failures.push(`${label} (${ratio.toFixed(2)}:1, needs 4.5:1)`)
  }
  for (const text of ['textBody', 'textTitle', 'textMuted']) {
    const fg = parse(c[text])
    for (const [name, backdrop] of Object.entries(surfaces)) {
      check(contrast(fg, parse(backdrop)), `${text} on ${name}`)
      check(contrast(fg, over(c.surface, backdrop)), `${text} on surface over ${name}`)
    }
  }
  check(contrast(parse('#ffffff'), parse(c.primary)), 'white on primary')
  return failures
}
