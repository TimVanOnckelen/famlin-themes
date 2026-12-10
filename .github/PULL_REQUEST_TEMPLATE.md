## Theme

<!-- Name, id and version of the theme this pull request adds or changes. -->

## What does it look like?

<!-- Screenshots (for example of the `theme-preview` artifact from CI), and of the web app or a phone if you tried it, in light (and dark) appearance. -->

## Checklist

- [ ] `themes/<id>/` contains only `theme.json`, `meta.json`, `screenshots/` and optionally `fonts/`; `id` matches `^[a-z][a-z0-9-]{1,30}$`, equals the folder name, is not a built-in id and is unique here
- [ ] `style` is one of `flat`, `social`, `bevel`, `glass`, `glossy`
- [ ] `theme.json` passes the strict schema (known keys only, allowed colour formats, opaque `primary`/`bg`/text colours) and contrast passes WCAG AA (4.5:1) for light and dark
- [ ] `meta.json` has `version`, `en` name and description, an `author` (`name`, optional `github` login: use your own) and valid `tags`, and no `hasDark`
- [ ] `screenshots/` has 2 or 3 PNG/WebP files (at most 500 KB, 600-2400 x 400-2400 px), at least one desktop (`npm run screenshot -- <id>`) and one mobile (`npm run screenshot -- <id> --mobile`), made with real Famlin, with fictional content only: no real people, faces, addresses or brands
- [ ] Fonts (if any) are `.woff2`, at most 512 KB each, at most 4, declared in `theme.json`, with an allowed licence and a non-empty `<Name>.license.txt`
- [ ] If I changed an existing theme's `theme.json`, fonts or screenshots, I raised `version` in `meta.json`
- [ ] `npm test`, `npm run validate` and `npm run build` pass locally
- [ ] Name and description do not mention companies or products
- [ ] I have the right to contribute this theme under the MIT licence

## Notes

<!-- Anything reviewers should know: design intent, fonts, the Famlin version you looked at. -->
