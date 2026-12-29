# expo-pico documentation site

A Fumadocs site (Next.js, static export) for expo-pico, configured for GitHub Pages at `https://mikevocalz.github.io/expo-pico/`. The layout, theme and check scripts are ported from the [react-native-qnx docs site](https://github.com/mikevocalz/react-native-qnx/tree/main/docs-site).

The site has no content of its own. `scripts/sync-docs.mjs` builds every page from a Markdown file in the repository: `docs/*.md`, each `packages/*/README.md` and `CONTRIBUTING.md`. To change a page, edit that file. `docs.config.json` maps each source file to a section and a URL.

```bash
npm ci
npm run dev            # sync, then http://localhost:3000
npm run sync:check     # every doc is a page or excluded; every relative link and anchor resolves
npm run lint
npm run types:check
npm run build          # sync, then static export to out/
npm run check:content  # front matter, /docs links, build output, base path on every internal URL
npm run check:search   # the search trigger is the same control in both layouts
```

This is an npm project with its own `package-lock.json`. It is not a Yarn workspace, and the root `prettier`, `eslint` and `turbo` runs skip it.

## How a page is built

`npm run sync` reads each source file and writes `content/docs/<section>/<slug>.mdx`:

- The H1 becomes the page title. The paragraph under it becomes the description, so every source file starts with an H1 and a one-paragraph lead. A lead that has links or code stays in the body as well.
- A relative link to another page's source becomes a site link. A relative link to any other file in the repository becomes a `github.com` link. An image is copied to `public/synced/`.
- `{`, `}` and stray `<` are escaped, HTML comments are dropped, and GitHub alerts (`> [!NOTE]`) become callouts, so GitHub-flavoured Markdown compiles as MDX.
- The summary table in `docs/ACCEPTANCE-DASHBOARD.md` is written to `src/generated/acceptance.json` for the home page.

`content/docs/`, `public/synced/` and `src/generated/` are build output and are not committed. `npm run dev`, `npm run build` and `npm run types:check` run the sync first.

`npm run sync:check` writes nothing. It fails when a Markdown file under `docs/` or a package README is neither a page nor listed under `excluded` in `docs.config.json`, when a source has no H1 or lead, and when a relative link or `#anchor` in any source or in the root `README.md` does not resolve.

## Adding a page

1. Write `docs/YOUR-PAGE.md` with an H1 and a lead paragraph.
2. Add `{ "slug": "your-page", "source": "docs/YOUR-PAGE.md" }` to a section in `docs.config.json`.
3. Add it to the index in `docs/README.md`.
4. Run `npm run sync:check`.

## Deployment

`.github/workflows/docs-site.yml` runs the checks and the build on pull requests. `.github/workflows/docs-pages.yml` builds and deploys on pushes to `main`.

The build sets `DOCS_BASE_PATH=/expo-pico` (Project Pages serves the site under the repository name) and `DOCS_SITE_URL=https://mikevocalz.github.io` (the origin, for `sitemap.xml` and `robots.txt`). Both are empty in local development, which serves the site at the root.

The deploy needs GitHub Pages enabled with **Settings > Pages > Source: GitHub Actions**. Until then the first step of `docs-pages.yml` fails with that instruction and nothing is deployed.

## Styling

`src/app/global.css` holds the design tokens (`--ep-*`) and maps the Fumadocs colours to them. `src/app/home.css` styles the home page and `src/app/docs.css` the docs pages. Fonts are declared in `src/app/fonts.ts` and fetched from Google Fonts at build time, so a build needs network access to `fonts.googleapis.com` and `fonts.gstatic.com`.

The home page prints versions read at build time from `example/package.json`, the root `package.json` and `packages/expo-pico-spatial` (see `src/lib/site-data.ts`), so they cannot drift from the code.
