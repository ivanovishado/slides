---
name: talk-seo
description: Apply traditional and agentic SEO whenever adding, importing, updating, or superseding a presentation under slides/<id>/ in talks.ivanovishado.dev. Covers talks.meta.json metadata and duplicate-deck policy, capturing a 1200x630 full-bleed Cover OG image, verifying SSR Markdown/speaker-notes extraction, JSON-LD, sitemap.xml, llms.txt, ARD, MCP, Cloudflare Worker negotiation, and optional cross-linking to ivanovishado.github.io. Use whenever a new deck is added or an existing deck's title, cover, event, notes, or flagship status changes.
---

# Talk SEO & Agentic Discovery Checklist

Every deck under `slides/<id>/index.tsx` is automatically turned into crawlable HTML, JSON-LD, a Markdown mirror (`/s/<id>.md`), `llms.txt` / `llms-full.txt`, ARD/MCP discovery metadata, and Cloudflare Worker content negotiation during `pnpm build`. Follow this workflow whenever you add, import, update, or supersede a deck.

## 1. Register the deck in `talks.meta.json`

`scripts/generate-seo-pages.mjs` fails fast if a folder in `slides/` has no matching entry in `talks.meta.json`. Add an entry under `decks.<id>`:

```json
"<id>": {
  "title": "Human-readable deck title",
  "seoTitle": "Distinct SEO <title> | Ivan Galaviz",
  "description": "Concise 140-160 char summary in the talk's primary language (used for meta description and OG).",
  "descriptionEn": "Concise English summary (used in llms.txt, ARD, and MCP).",
  "lang": "es",
  "event": "Event or community name",
  "date": "YYYY-MM-DD",
  "topics": ["Topic 1", "Topic 2"],
  "schemaType": "PresentationDigitalDocument",
  "indexable": true,
  "flagship": true,
  "ogImage": "/og/<id>.jpg",
  "representativeQueries": [
    "English query an agent or user would ask when looking for this talk",
    "Consulta en español para encontrar esta charla"
  ]
}
```

Field rules:
- `schemaType`: `"PresentationDigitalDocument"` for talks; `"LearningResource"` for hands-on workshops.
- `lang`: `"es"` or `"en"` (drives `<html lang>`, `og:locale`, and speaker-notes heading).
- `representativeQueries`: include at least 2 bilingual (EN + ES) queries for every `flagship: true` deck (validated by `scripts/check-seo.mjs` for ARD v0.91).

### Duplicate / multi-edition decks

When publishing a newer edition of a topic that already has an older deck:
1. Mark the newest, most complete edition `"indexable": true, "flagship": true`.
2. **Distinct event edition worth keeping indexed:** keep `"indexable": true, "flagship": false`, give it a distinct `seoTitle`, `description`, `event`, and `ogImage`, and set `"preferredEdition": "<new-flagship-id>"` so agents know which version to cite by default.
3. **Superseded draft:** set `"indexable": false, "flagship": false, "canonicalTo": "<flagship-id>"` and reuse the flagship's `ogImage`. This emits `<meta name="robots" content="noindex, follow">`, sets `<link rel="canonical">` to the flagship URL, and excludes the draft from `sitemap.xml` and `llms-full.txt`.
4. If the flagship deck for a topic explicitly referenced in `scripts/generate-seo-pages.mjs` (`buildLlmsTxt` / `llmsFullParts`) or `worker/index.ts` (`preferredCompoundEngineeringId` / `instructions`) changes, update those references too.

## 2. Capture a `1200x630` Cover OG image

For every indexable deck (and whenever a Cover slide changes visually), capture a full-bleed `1200x630` JPEG at `public/og/<id>.jpg` (skip for `indexable: false` drafts that reuse the flagship's `ogImage`).

1. Build the raw SPA first:
   ```bash
   pnpm exec open-slide build
   ```
2. Serve `dist/` locally and use Playwright (available in the sibling `../ivanovishado.github.io/node_modules/playwright` or system Chrome via `channel: 'chrome'` — do **not** add Playwright to `slides/package.json`):
   - Open `/s/<id>` at viewport `1200x675` (`deviceScaleFactor: 1`).
   - Click the **Present** button so the slide renders full-bleed without the left `PAGES` sidebar.
   - Wait for `document.fonts.ready` plus ~1–4 seconds if the cover has an animated canvas/embed.
   - Hide any floating buttons (`button, [data-site-github-link] { opacity: 0 !important; }`).
   - Save a JPEG (`quality: 90`) clipped to `1200x630` (`y: 0` if the slide has a top navbar, or `y: 22` to center-crop 16:9) at `public/og/<id>.jpg`.
3. Visually inspect `public/og/<id>.jpg` with your image-reading tool to confirm:
   - Exact `1200x630` dimensions
   - No `PAGES` sidebar, toolbar, or GitHub button visible
   - Webfonts loaded and cover layout/animations settled cleanly

`scripts/generate-seo-pages.mjs` automatically copies `public/og/*` into `dist/og/*` during `pnpm build`.

## 3. Ensure clean slide & speaker-note extraction

`scripts/extract-slides.mjs` renders every page component in `slides/<id>/index.tsx` via Vite SSR + `react-dom/server` `renderToStaticMarkup` and reads `export const notes`:
- Keep `export const notes` accurate and aligned with the slide order — it feeds crawlable HTML, `/s/<id>.md`, `llms-full.txt`, and the `/mcp` `get_talk` tool.
- Use real links (`<a href="https://...">`) and headings (`<h1>`/`<h2>`/`<h3>`) where natural so extracted Markdown preserves structure and outbound references.
- Mark decorative SVGs `aria-hidden="true"` (all `<svg>`, `<iframe>`, `<style>`, `<script>` are stripped automatically during extraction).

## 4. Build, validate, and spot-check

Run the full verification pipeline:

```bash
pnpm typecheck
pnpm lint
pnpm build
node scripts/check-seo.mjs
```

`pnpm build` runs `open-slide build && node scripts/inject-github-link.mjs && node scripts/generate-seo-pages.mjs`, producing:
- `dist/index.html`, `dist/s/<id>.html`, `dist/404.html` (head metadata, JSON-LD, OG/Twitter tags, crawlable `<main data-seo-shell>`)
- `dist/index.md`, `dist/s/<id>.md`, `dist/404.md` (YAML frontmatter + slide text + speaker notes)
- `dist/sitemap.xml` (git-backed `<lastmod>` dates, excludes `noindex` decks) and `dist/sitemap.md`
- `dist/robots.txt`, `dist/llms.txt`, `dist/llms-full.txt`
- `dist/.well-known/ard.json`, `dist/.well-known/ai-catalog.json`, `dist/.well-known/mcp/server-card.json`, `dist/.well-known/mcp.json`, `dist/mcp/server-card`

Spot-check `dist/s/<id>.md` after building to verify headings, lists, code blocks, links, and speaker notes extracted cleanly without boilerplate noise.

To test the Cloudflare Worker locally against `dist/`:

```bash
pnpm preview:worker
# In another shell:
curl -sI -H "Accept: text/markdown" http://localhost:4174/s/<id>
curl -s http://localhost:4174/s/<id>?mode=agent
```

## 5. Optional: cross-link on `www.ivanovishado.dev`

Ask the user whether the new flagship talk should also be featured on the portfolio homepage (`../ivanovishado.github.io`) — not every talk or workshop belongs on the homepage.

If the user wants it cross-linked in `ivanovishado/ivanovishado.github.io`:
1. `index.html`: add a row in `#record` ("Writing, talks and press"), update `data-filter-count="record"`, and add a JSON-LD node (`PresentationDigitalDocument` or `LearningResource`) linked to `https://www.ivanovishado.dev/#person`. Follow `AGENTS.md` in that repo: **sentence case, no em or en dashes in visible copy**.
2. `worker/mcp-data.ts`: add the talk to `FLAGSHIP_TALKS` (flows automatically into `tools/agent-files.ts` for `index.md`, `llms.txt`, `llms-full.txt`, `sitemap.md`) and update the `urn:air:www.ivanovishado.dev:catalog:talks` ARD description if needed.
3. `tools/check-seo.ts`: assert the new talk URL appears in `index.html`.
4. Verify with Bun (never pnpm/npm):
   ```bash
   bun run typecheck && bun run tools/check-tokens.ts && bun run build && bun run tools/check-seo.ts
   ```

## 6. Branch & PR workflow

- `main` is protected by a repository ruleset requiring the GitHub Actions `build` check (`typecheck` + `lint` + `build` + `check-seo.mjs` + Cloudflare Workers preview upload).
- Always commit on a feature branch and open a PR — never push directly to `main`.
- Keep `.claude/launch.json` out of commits.
- Merging to `main` automatically deploys to Cloudflare Workers at `https://talks.ivanovishado.dev`.
