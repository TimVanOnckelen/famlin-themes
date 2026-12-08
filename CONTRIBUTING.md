# Contributing a theme

Thanks for adding to the Famlin theme catalog. Read [Creating themes](https://famlin.app/docs/creating-themes) first: it describes the theme format, colour tokens, contrast rules and fonts in full. This page covers the repository layout and the pull request flow.

## Setup

You need Node 20 or newer (see `.nvmrc`) and a checkout of the [Famlin](https://github.com/TimVanOnckelen/famlin) repository, because the tools reuse Famlin's own CSS generator and list of built-in theme ids.

```bash
git clone https://github.com/TimVanOnckelen/famlin.git
git clone https://github.com/<you>/famlin-themes.git
cd famlin-themes
npm ci
```

The tools look for Famlin in `../famlin`, then `./.famlin`. If yours is elsewhere, set `FAMLIN_DIR`, for example `FAMLIN_DIR=~/src/famlin npm run validate`.

| Command | What it does |
| --- | --- |
| `npm test` | Run the tooling's own tests. |
| `npm run validate` | Validate every theme under `themes/`. |
| `npm run build` | Validate, then write the release assets to `dist/`. |
| `npm run preview` | Write a static preview to `dist/preview/index.html`; open it in a browser. |

## Layout

Each theme is one folder, `themes/<id>/`, and nothing else is allowed in it:

```text
themes/sunset/
  theme.json                    the package: id, style, colours, shape, elevation, type, fonts
  meta.json                     version, name, description, tags
  fonts/                        optional
    SunsetSans-Regular.woff2
    SunsetSans-Regular.license.txt
```

- `theme.json` is strictly validated: unknown keys are errors. The `id` must equal the folder name. `hasDark` is **derived** from whether `theme.json` has a `dark` block; never write it anywhere.
- `meta.json` has exactly `version` (semver `x.y.z`), `name` and `description` (objects keyed by language code, `en` required, at most 40 and 200 characters) and `tags` (from `modern`, `retro`, `dark`, `colourful`, `minimal`). The catalog's `style` and digests also come from the build, not from you.
- Every file in `fonts/` must be declared in `theme.json`, and every declared font needs its `<Name>.license.txt` (not empty) next to it. Font file names must be unique across all themes (compared case-insensitively). Symlinks are not allowed anywhere under `themes/`.

Never edit `dist/` or write `catalog.json` by hand: `npm run build` generates them.

## Step by step

1. **Fork** this repository and create a branch named after your theme, for example `theme/sunset`.
2. **Add** `themes/<id>/theme.json` and `meta.json` (and fonts, if any). Copy `themes/sunset/` as a starting point.
3. **Run** `npm test`, `npm run validate` and `npm run preview`, and look at the preview. The validator prints every problem with its path (schema, contrast, fonts, licences).
4. **Open a pull request** against `main` using the template. CI runs the same checks and uploads the preview as the **`theme-preview`** artifact on the run's page; reviewers use it too.
5. **Respond to review.** Maintainers may ask for contrast or naming fixes.
6. **Merge.** When the pull request lands on `main`, a release is published automatically (tag `catalog-YYYYMMDD-HHMMSS`) with the rebuilt catalog. There is no maintainer publishing step, and servers see the update on their next daily check.

## Changing an existing theme

If you change a theme's `theme.json` or anything in its `fonts/`, you must **raise `version` in `meta.json`** (semver, strictly higher). CI runs `node scripts/check-version-bump.mjs origin/main` on pull requests and fails otherwise. Changing only `meta.json` (for example a description or a translation) does not require a bump. Never rename a theme's `id`: members' choices are stored by id.

## Checklist

These are the rules CI enforces:

- [ ] `id` matches `^[a-z][a-z0-9-]{1,30}$`, equals the folder name, is not a built-in id (`famlin`, `social`, `classic95`, `glass`, `glossy07`) and is not used by another theme here
- [ ] `style` is one of `flat`, `social`, `bevel`, `glass`, `glossy`
- [ ] `theme.json` has only known keys; colours are `#rrggbb` or `rgb()`/`rgba()` (with `primary`, `bg`, the three text colours and `glassFrom`/`glassTo` opaque hex); shadows and font stacks use only the allowed characters; the file is at most 64 KB
- [ ] Contrast passes WCAG AA (4.5:1) for light and, if present, dark
- [ ] `meta.json` has `version`, `en` name and description, and valid `tags`; no `hasDark`
- [ ] Fonts (if any) are `.woff2`, at most 512 KB each and at most 4, declared in `theme.json`, with an allowed licence (`OFL-1.1`, `Apache-2.0`, `MIT`, `CC0-1.0`) and a non-empty `<Name>.license.txt`
- [ ] If an existing theme's `theme.json` or fonts changed, `version` is raised
- [ ] `npm test`, `npm run validate` and `npm run build` pass

Also reviewed by a maintainer (not enforced by CI):

- [ ] The theme looks reasonable without its font (phones always use the system font)
- [ ] I made this theme myself, or I have the right to contribute it under the MIT licence

## Naming rule

Theme names and descriptions must **not name companies or products** (no phone brands, operating systems, apps or social networks). Describe the look instead. "Warm evening colours" is good; naming the product it resembles is not. Pull requests that break this rule will be asked to rename.

## Review criteria

Maintainers look at:

- **Safety:** tokens only, valid fonts with proper licences, nothing that tries to smuggle in anything else.
- **Accessibility:** contrast passes for every appearance, and text is readable on cards, tinted chips and the login screen.
- **Quality:** the theme looks coherent on the web app and on a phone, and is distinct enough from the existing themes to be worth adding.
- **Naming and licensing:** the naming rule above, and a licence that allows redistribution.

## Maintainers

- **Protect `main`:** require a pull request and passing CI (the `validate` job) before merging, and do not allow direct pushes. Publishing is automatic on merge, so branch protection is what keeps unreviewed themes out of the catalog.
- **Bumping `FAMLIN_REF`:** both workflows pin the Famlin commit that supplies the CSS generator and the list of built-in theme ids (`FAMLIN_REF` in `.github/workflows/ci.yml` and `release.yml`). It is pinned so that a change in Famlin cannot silently alter what is validated or published. Bump it deliberately, in one pull request that changes both files, when Famlin changes the theme package schema, the generator or the built-in ids. The commit must contain `packages/design-tokens/scripts/themes.mjs`; check that `npm test` and `npm run validate` still pass against it (`FAMLIN_DIR=<checkout at that commit>`).

## Code of conduct

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
