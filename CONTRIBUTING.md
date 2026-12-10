# Contributing a theme

Thanks for adding to the Famlin theme catalog. Read [Creating themes](https://famlin.app/docs/creating-themes) first: it describes the theme format, colour tokens, contrast rules and fonts in full. This page covers the repository layout and the pull request flow.

## Setup

You need Node 20 or newer (see `.nvmrc`) and a checkout of the [Famlin](https://github.com/TimVanOnckelen/famlin) repository, because the tools reuse Famlin's own CSS generator and list of built-in theme ids. Note: `social`, `classic95`, `glass` and `glossy07` are the official themes that used to be built into Famlin; they now live in this catalog (MIT, like everything here), so only `famlin` is a reserved built-in id.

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
  theme.json                    the package: id, style, colours, shape, elevation, type, fonts, layout
  meta.json                     version, name, description, author, tags
  screenshots/                  2 or 3 files, required: at least one desktop and one mobile
    feed.png
    mobile.png
  fonts/                        optional
    SunsetSans-Regular.woff2
    SunsetSans-Regular.license.txt
```

- `theme.json` is strictly validated: unknown keys are errors. The `id` must equal the folder name. `hasDark` is **derived** from whether `theme.json` has a `dark` block; never write it anywhere.
- `meta.json` has exactly `version` (semver `x.y.z`), `name` and `description` (objects keyed by language code, `en` required, at most 40 and 200 characters), `author` (required: `{ "name": "...", "github": "login" }`; `name` is 1 to 60 characters of plain text without control characters or `<` `>`, `github` is optional and is a GitHub login such as `octocat`, not a URL; use your own name or handle) and `tags` (from `modern`, `retro`, `dark`, `colourful`, `minimal`), plus an optional `screenshots` list (see [Screenshots](#screenshots)). The catalog's `style` and digests also come from the build, not from you.
- Every file in `fonts/` must be declared in `theme.json`, and every declared font needs its `<Name>.license.txt` (not empty) next to it. Font file names must be unique across all themes (compared case-insensitively). Symlinks are not allowed anywhere under `themes/`.

### Menu layout

Where the menus sit comes from the `style` by default (`social` puts a top bar on the web and the tab row at the top of the app, `glass` a floating tab bar in the app, the others a left sidebar and a bottom tab bar). A theme can change that with an optional `layout` block in `theme.json`; every key is optional and what you leave out keeps the style's default:

```json
"layout": {
  "webNav": "topbar",
  "mobileTabBar": "floating",
  "webShortcutsColumn": false,
  "webComposerCard": true
}
```

| Key | Values | What it does |
| --- | --- | --- |
| `webNav` | `sidebar`, `topbar`, `dock`, `rail`, `header`, `drawer` | Web: a left sidebar, a top bar (narrow screens: tabs at the top), a floating dock of icons at the bottom, a slim icon rail, a centred header with a slide-out menu, or only a menu button with a slide-out menu. `dock`, `rail`, `header` and `drawer` need a Famlin release newer than 0.12.0: older servers refuse to install the theme |
| `mobileTabBar` | `bottom`, `top`, `floating` | App: the tab bar at the bottom (in the style's own look), as a row at the top, or as a floating pill |
| `webShortcutsColumn` | `true`, `false` | Web feed: a left column of shortcuts on wide screens |
| `webComposerCard` | `true`, `false` | Web feed: an inline "new post" card above the posts |

Older Famlin versions ignore `layout` and draw the style's default layout, except that a server older than the one that added a `webNav` value refuses to install a package that names it. Screenshots of every style and menu, and full details: [Creating themes](https://famlin.app/docs/creating-themes#layout).

## Screenshots

Every theme needs **2 or 3 screenshots** in `themes/<id>/screenshots/`: **at least one desktop and at least one mobile**. Famlin shows them when people browse themes, so they are the first thing people judge your theme by, and members use Famlin on their phones as much as on the web.

- A **landscape** image (wider than high, or square) is a **desktop** screenshot, a **portrait** image (higher than wide) is a **mobile** screenshot. The kind is read from the image size; `catalog.json` lists it as `device` (`desktop` or `mobile`) with the width and height.

- Files are `<name>.png` or `<name>.webp`; `<name>` is `a-z`, `0-9` and `-` (at most 41 characters), for example `feed.png`.
- At most **500 KB** each, **600-2400 px wide** and **400-2400 px high** (so take a phone screenshot at 2x, for example 780x1688, not at 1x or 3x). The format is checked from the file's real bytes, so a renamed JPEG is rejected. Symlinks are not allowed.
- Optional: list them in `meta.json` to choose the order and give alt text per language (`en` required, at most 200 characters):

  ```json
  "screenshots": [
    { "file": "feed.png", "alt": { "en": "The feed in Sunset", "nl": "De feed in Zonsondergang" } }
  ]
  ```

  If you list any, list every file. Without the list, files are taken in name order and the alt text is the theme name.
- Release assets are named `<id>-<version>-<name>.<ext>` and are listed in `catalog.json` with their SHA-256.

**Making a good screenshot.** Show the real Famlin app with your theme, not a mock-up: the feed at 1280x800 on desktop and the feed on a phone are the usual choice (add a dark one if your theme has a dark variant; with three screenshots at most, that is one desktop, one mobile and one dark). A screenshot of the Famlin phone app works too, as long as it fits the size limits. Use fictional people, places and photos only: no real names, faces, addresses or brands, and nothing that identifies you or your family. Do not add device frames, watermarks or edits.

The helper renders the actual built Famlin web app with your theme against a small fictional family, no server or real data needed:

```sh
# once: a built web app in your Famlin checkout, and Playwright
(cd ../famlin && npm ci && npm run build:web)
npm i --no-save playwright && npx playwright install chromium

npm run screenshot -- <id>                 # desktop: themes/<id>/screenshots/feed.png (1280x800)
npm run screenshot -- <id> --mobile        # mobile: themes/<id>/screenshots/mobile.png (390x844 phone at 2x)
npm run screenshot -- <id> --dark          # the dark variant: feed-dark.png (with --mobile: mobile-dark.png)
```

It writes a PNG, or a WebP when the PNG would be over 500 KB. Look at the result before committing it.

`--mobile` shows the **web app's phone layout**. The Famlin phone apps (iOS and Android) are built separately: they draw the same colours, corners and tab bar position, but details can differ, such as fonts (theme fonts are web only), shadows and some style decorations. If you can, check your theme in the phone app too; a screenshot of the real phone app is welcome as the mobile screenshot (portrait, 2x, within the size limits).

Never edit `dist/` or write `catalog.json` by hand: `npm run build` generates them.

## Step by step

1. **Fork** this repository and create a branch named after your theme, for example `theme/sunset`.
2. **Add** `themes/<id>/theme.json` and `meta.json` (and fonts, if any). Copy `themes/sunset/` as a starting point.
3. **Run** `npm test`, `npm run validate` and `npm run preview`, and look at the preview (it shows your screenshots). The validator prints every problem with its path (schema, contrast, fonts, licences).
4. **Open a pull request** against `main` using the template. CI runs the same checks and uploads the preview as the **`theme-preview`** artifact on the run's page; reviewers use it too.
5. **Respond to review.** Maintainers may ask for contrast or naming fixes.
6. **Merge.** When the pull request lands on `main`, a release is published automatically (tag `catalog-YYYYMMDD-HHMMSS`) with the rebuilt catalog. There is no maintainer publishing step, and servers see the update on their next daily check.

## Changing an existing theme

If you change a theme's `theme.json`, anything in its `fonts/` or anything in its `screenshots/`, you must **raise `version` in `meta.json`** (semver, strictly higher). CI runs `node scripts/check-version-bump.mjs origin/main` on pull requests and fails otherwise. Changing only `meta.json` (for example a description or a translation) does not require a bump. Screenshots count as part of the package because release asset names contain the version: a changed screenshot under an unchanged version would leave servers with a stale cached copy. Never rename a theme's `id`: members' choices are stored by id.

## Checklist

These are the rules CI enforces:

- [ ] `id` matches `^[a-z][a-z0-9-]{1,30}$`, equals the folder name, is not a built-in id (`famlin`) and is not used by another theme here
- [ ] `style` is one of `flat`, `social`, `bevel`, `glass`, `glossy`
- [ ] `theme.json` has only known keys; colours are `#rrggbb` or `rgb()`/`rgba()` (with `primary`, `bg`, the three text colours and `glassFrom`/`glassTo` opaque hex); shadows and font stacks use only the allowed characters; the file is at most 64 KB
- [ ] Contrast passes WCAG AA (4.5:1) for light and, if present, dark
- [ ] `meta.json` has `version`, `en` name and description, an `author` (`name`, optional `github` login) and valid `tags`; no `hasDark`
- [ ] `screenshots/` has 2 or 3 PNG/WebP files (`<name>.png|webp`, at most 500 KB, 600-2400 x 400-2400 px), at least one landscape (desktop) and one portrait (mobile); if `meta.json` lists `screenshots`, it lists every file with `en` alt text
- [ ] Fonts (if any) are `.woff2`, at most 512 KB each and at most 4, declared in `theme.json`, with an allowed licence (`OFL-1.1`, `Apache-2.0`, `MIT`, `CC0-1.0`) and a non-empty `<Name>.license.txt`
- [ ] If an existing theme's `theme.json`, fonts or screenshots changed, `version` is raised
- [ ] `npm test`, `npm run validate` and `npm run build` pass

Also reviewed by a maintainer (not enforced by CI):

- [ ] The theme looks reasonable without its font (phones always use the system font)
- [ ] I made this theme myself, or I have the right to contribute it under the MIT licence

## Naming rule

Theme names and descriptions must **not name companies or products** (no phone brands, operating systems, apps or social networks). Describe the look instead. "Warm evening colours" is good; naming the product it resembles is not. Pull requests that break this rule will be asked to rename.

## Review criteria

Maintainers look at:

- **Screenshots:** real Famlin with your theme, fictional content only, no personal data or brands.
- **Safety:** tokens only, valid fonts with proper licences, nothing that tries to smuggle in anything else.
- **Accessibility:** contrast passes for every appearance, and text is readable on cards, tinted chips and the login screen.
- **Quality:** the theme looks coherent on the web app and on a phone, and is distinct enough from the existing themes to be worth adding.
- **Naming and licensing:** the naming rule above, and a licence that allows redistribution.

## Maintainers

- **Protect `main`:** require a pull request and passing CI (the `validate` job) before merging, and do not allow direct pushes. Publishing is automatic on merge, so branch protection is what keeps unreviewed themes out of the catalog.
- **Bumping `FAMLIN_REF`:** both workflows pin the Famlin commit that supplies the CSS generator and the list of built-in theme ids (`FAMLIN_REF` in `.github/workflows/ci.yml` and `release.yml`). It is pinned so that a change in Famlin cannot silently alter what is validated or published. Bump it deliberately, in one pull request that changes both files, when Famlin changes the theme package schema, the generator or the built-in ids. The commit must contain `packages/design-tokens/scripts/themes.mjs`; check that `npm test` and `npm run validate` still pass against it (`FAMLIN_DIR=<checkout at that commit>`).

## Code of conduct

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
