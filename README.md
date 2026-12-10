# Famlin themes

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/TimVanOnckelen/famlin-themes)](https://github.com/TimVanOnckelen/famlin-themes/releases/latest)
[![Last commit](https://img.shields.io/github/last-commit/TimVanOnckelen/famlin-themes)](https://github.com/TimVanOnckelen/famlin-themes/commits/main)
[![GitHub stars](https://img.shields.io/github/stars/TimVanOnckelen/famlin-themes?style=flat)](https://github.com/TimVanOnckelen/famlin-themes/stargazers)

**The community theme catalog for [Famlin](https://github.com/TimVanOnckelen/famlin), the private, self-hosted family updates app.**

A Famlin theme changes how the web and phone apps look: colours, rounded or square corners, shadows and (on the web) fonts. This repository collects themes made by the community, so a server admin can add them to their own Famlin with one setting.

Themes are **data only**: a small JSON file of colours, shapes, elevation and type, plus one of Famlin's built-in styles. There is no custom CSS, script or markup, so a theme can never read family content or break the app.

## Table of contents

- [Use the catalog as an admin](#use-the-catalog-as-an-admin)
- [Themes](#themes)
- [Make a theme](#make-a-theme)
- [Contribute a theme](#contribute-a-theme)
- [Repository layout](#repository-layout)
- [License](#license)

## Use the catalog as an admin

You need a Famlin server version that supports theme catalogs and an admin account.

1. Open your server's admin UI at `/admin` and go to **Themes**.
2. In the **Catalogs** section, add a catalog with owner `TimVanOnckelen` and repository `famlin-themes` (written `TimVanOnckelen/famlin-themes`). No token is needed, because this repository is public.
3. Install the themes you like from the list.
4. Tick the installed themes under **Available themes** (installing does not offer a theme automatically), optionally choose a default, and press **Save**.

Members then pick a theme in **Profile → Appearance**. The server checks for new versions daily and shows "update available"; an admin presses **Update**. Nothing is installed or changed automatically.

Full instructions: [Themes in the admin configuration](https://famlin.app/docs/admin-configuration#themes).

## Themes

Every theme ships 2 or 3 screenshots of the real Famlin app (`themes/<id>/screenshots/`): at least one on desktop and at least one on a phone. The catalog marks each one as `desktop` or `mobile`, so Famlin can show both when people browse themes.

The first four are the **official themes that used to be built into Famlin** (`social`, `classic95`, `glass`, `glossy07`). They now live here, are installed like any other catalog theme and are MIT licensed like the rest of the repository.

| Theme | Style | Dark appearance | Author | Description |
| --- | --- | --- | --- | --- |
| [Social](themes/social) | social | no | [Famlin](https://github.com/TimVanOnckelen) | A familiar social-network look: cool grey background, crisp white cards, square corners. |
| [Classic 95](themes/classic95) | bevel | no | [Famlin](https://github.com/TimVanOnckelen) | A retro desktop look: grey bevelled panels, square corners, navy accents. |
| [Glass](themes/glass) | glass | yes | [Famlin](https://github.com/TimVanOnckelen) | Frosted translucent panels over a soft gradient, with a dark variant. |
| [Glossy '07](themes/glossy07) | glossy | no | [Famlin](https://github.com/TimVanOnckelen) | Shiny buttons, pinstripes and a black tab bar from the first smartphones. |
| [Sunset](themes/sunset) | flat | no | [Famlin](https://github.com/TimVanOnckelen) | Warm evening colours: soft orange accents on a creamy background. |
| [Mono](themes/mono) | flat | no | [Famlin](https://github.com/TimVanOnckelen) | Minimal and focused: all white, black text and icons, a floating dock menu. Needs Famlin newer than 0.12.0. |
| [Snapshot](themes/snapshot) | flat | no | [Famlin](https://github.com/TimVanOnckelen) | Monochrome and photo-first: a pure white page, hairline borders, ink-black buttons, sharp corners and Inter. |

## Make a theme

Everything you need is in the Famlin docs: [Creating themes](https://famlin.app/docs/creating-themes). It covers the JSON format, the colour tokens, the contrast rules (WCAG AA), fonts, the menu layout, previewing locally and the release layout.

## Contribute a theme

Pull requests with new themes (and fixes to existing ones) are welcome. The short version:

1. Fork this repository and run `npm ci`.
2. Add `themes/<id>/theme.json`, `themes/<id>/meta.json` and 2 or 3 screenshots (at least one desktop and one mobile) following [CONTRIBUTING.md](CONTRIBUTING.md), and check them with `npm run validate`.
3. Open a pull request using the template. CI validates it and attaches a `theme-preview` artifact; once it is merged, a release is published automatically.

Please also read the [Code of Conduct](CODE_OF_CONDUCT.md). Theme ideas without a design? [Open a theme request](https://github.com/TimVanOnckelen/famlin-themes/issues/new?template=theme_request.yml).

## Repository layout

```text
themes/<id>/
  theme.json     the theme package (colours, shape, elevation, type)
  meta.json      version, names, descriptions, tags, optional screenshot alt text
  screenshots/   2 or 3 PNG or WebP screenshots: at least one desktop, one mobile (required)
  fonts/         optional: <Name>.woff2 and <Name>.license.txt
scripts/         validation, release build, preview and version-bump check
tests/           tests of the tooling
.github/         CI and the release workflow
```

Commands (Node 20 or newer; the tools also need a checkout of [Famlin](https://github.com/TimVanOnckelen/famlin), found at `../famlin` or `./.famlin`, or set `FAMLIN_DIR`):

| Command | What it does |
| --- | --- |
| `npm ci` | Install dependencies. |
| `npm test` | Run the tooling's tests. |
| `npm run validate` | Validate every theme. |
| `npm run build` | Validate, then write the release assets (`catalog.json`, packages, fonts, screenshots) to `dist/`. |
| `npm run preview` | Write a static preview page (colours and screenshots) to `dist/preview/index.html`. |
| `npm run screenshot -- <id> [--mobile]` | Render the real Famlin web app with your theme and save `themes/<id>/screenshots/feed.png`, or with `--mobile` a phone-sized `mobile.png` (needs Playwright, see CONTRIBUTING). |

The latest GitHub Release of this repository is the catalog that Famlin servers read. It is built from `themes/` and published automatically on every merge to `main` that touches `themes/`, tagged `catalog-YYYYMMDD-HHMMSS`. Nobody needs to publish it by hand.

## License

The themes in this repository are released under the [MIT License](LICENSE) unless a theme states otherwise. Fonts shipped with a theme keep their own licences (only `OFL-1.1`, `Apache-2.0`, `MIT` and `CC0-1.0` are accepted); the licence is declared in the font's entry in `theme.json` and its text lives next to the font as `<Name>.license.txt`.
