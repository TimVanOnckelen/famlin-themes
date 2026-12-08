import { execFileSync } from 'node:child_process'
import { SEMVER_RE } from './schema.mjs'

export function cmpSemver(a, b) {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1
  return 0
}

// Pure: given each theme's base/head state, which themes need a version bump?
// state: { id, existedAtBase, packageChanged, baseVersion, headVersion }
export function bumpErrors(states) {
  const errors = []
  for (const s of states) {
    if (!s.existedAtBase || !s.packageChanged) continue
    if (!SEMVER_RE.test(s.baseVersion ?? '') || !SEMVER_RE.test(s.headVersion ?? '')) continue
    if (cmpSemver(s.headVersion, s.baseVersion) <= 0) {
      errors.push(`themes/${s.id}: theme.json, fonts or screenshots changed but version is still ${s.headVersion} (was ${s.baseVersion}); bump meta.json "version"`)
    }
  }
  return errors
}

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

export function gitStates(root, base, ids, readHeadVersion) {
  const states = []
  for (const id of ids) {
    let baseMeta = null
    try {
      baseMeta = JSON.parse(git(['show', `${base}:themes/${id}/meta.json`], root))
    } catch {
      /* new theme at head */
    }
    const changed = baseMeta
      ? git(['diff', '--name-only', base, '--', `themes/${id}/theme.json`, `themes/${id}/fonts`, `themes/${id}/screenshots`], root).trim() !== ''
      : false
    states.push({
      id,
      existedAtBase: baseMeta !== null,
      packageChanged: changed,
      baseVersion: baseMeta?.version,
      headVersion: readHeadVersion(id),
    })
  }
  return states
}
