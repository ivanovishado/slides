import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../worker/index.ts';
import {
  ALL_TALKS,
  AUTHOR,
  FLAGSHIP_TALKS,
  INDEXABLE_TALKS,
  SITE_ORIGIN,
} from '../worker/talks-data.ts';
import { createDistAssets } from './serve-worker.mjs';

const rootDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const distDir = resolve(rootDir, 'dist');
const readDist = (rel) => readFileSync(resolve(distDir, rel), 'utf8');

function extractJsonLd(html, label) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert(match?.[1], `Missing JSON-LD script in ${label}`);
  return JSON.parse(match[1]);
}

function assertOgAndSocial(html, expectedCanonical, label) {
  assert(html.includes(`rel="canonical" href="${expectedCanonical}"`), `Missing/wrong canonical in ${label}`);
  assert(/<meta\s+name="description"\s+content="[^"]+"/.test(html), `Missing meta description in ${label}`);
  assert(html.includes(`<meta name="author" content="${AUTHOR.name}" />`), `Missing author meta in ${label}`);
  assert(html.includes('rel="alternate" type="text/markdown"'), `Missing Markdown alternate link in ${label}`);
  assert(html.includes(`rel="ard" href="${SITE_ORIGIN}/.well-known/ard.json"`), `Missing rel="ard" in ${label}`);
  assert(html.includes('property="og:title"'), `Missing og:title in ${label}`);
  assert(html.includes('property="og:description"'), `Missing og:description in ${label}`);
  assert(html.includes('property="og:type"'), `Missing og:type in ${label}`);
  assert(html.includes(`property="og:url" content="${expectedCanonical}"`), `Missing/wrong og:url in ${label}`);
  assert(html.includes('property="og:locale"'), `Missing og:locale in ${label}`);
  assert(html.includes('name="twitter:card" content="summary_large_image"'), `Missing twitter:card in ${label}`);
  assert(html.includes('data-site-github-link'), `Missing injected GitHub link in ${label}`);

  const ogImg = html.match(/property="og:image" content="([^"]+)"/)?.[1];
  assert(ogImg?.startsWith(`${SITE_ORIGIN}/og/`), `Missing/invalid og:image in ${label}: ${ogImg}`);
  const ogFile = resolve(distDir, new URL(ogImg).pathname.slice(1));
  assert(existsSync(ogFile), `OG image file missing on disk for ${label}: ${ogFile}`);
  const twImg = html.match(/name="twitter:image" content="([^"]+)"/)?.[1];
  assert.equal(twImg, ogImg, `twitter:image mismatch in ${label}`);
}

// 1. Validate index.html.
const homeHtml = readDist('index.html');
assert(homeHtml.includes('<html lang="en">'), 'Home missing <html lang="en">');
assert(homeHtml.includes('content="index, follow, max-image-preview:large"'), 'Home missing robots index meta');
assertOgAndSocial(homeHtml, `${SITE_ORIGIN}/`, 'index.html');
const homeGraph = extractJsonLd(homeHtml, 'index.html')['@graph'];
assert(homeGraph.some((n) => n['@type'] === 'CollectionPage'), 'Home JSON-LD missing CollectionPage');
const homePerson = homeGraph.find((n) => n['@type'] === 'Person' && n['@id'] === 'https://www.ivanovishado.dev/#person');
assert(homePerson, 'Home JSON-LD missing Person @id link to www.ivanovishado.dev/#person');
assert(typeof homePerson.description === 'string' && homePerson.description.length >= 40, 'Home JSON-LD Person missing description');
const collection = homeGraph.find((n) => n['@type'] === 'CollectionPage');
assert.equal(collection.mainEntity['@type'], 'ItemList', 'Home CollectionPage missing ItemList');
assert.equal(collection.mainEntity.numberOfItems, INDEXABLE_TALKS.length, 'Home ItemList count mismatch');
for (const talk of INDEXABLE_TALKS) {
  assert(homeHtml.includes(`href="/s/${talk.id}"`), `Home crawlable shell missing link to /s/${talk.id}`);
}

// 2. Validate 404.html & 404.md.
const html404 = readDist('404.html');
assert(html404.includes('content="noindex, follow"'), '404.html must have noindex, follow');
const md404 = readDist('404.md');
assert(md404.includes('/llms.txt') && md404.includes('/sitemap.md'), '404.md missing recovery links');

// 3. Validate sitemap.xml (git-backed lastmod + excludes noindex decks).
const sitemap = readDist('sitemap.xml');
assert(sitemap.includes(`<loc>${SITE_ORIGIN}/</loc>`), 'sitemap.xml missing home URL');
for (const talk of ALL_TALKS) {
  if (talk.indexable) {
    assert(sitemap.includes(`<loc>${talk.url}</loc>`), `sitemap.xml missing indexable talk ${talk.id}`);
    const block = sitemap.match(new RegExp(`<loc>${talk.url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>\\s*<lastmod>(\\d{4}-\\d{2}-\\d{2})</lastmod>`));
    assert(block?.[1], `sitemap.xml missing YYYY-MM-DD lastmod for ${talk.id}`);
    const lastChange = execFileSync('git', ['log', '-1', '--format=%cI', '--', `slides/${talk.id}`], { encoding: 'utf8' }).slice(0, 10);
    assert(block[1] >= lastChange && block[1] <= new Date().toISOString().slice(0, 10), `Invalid sitemap date for ${talk.id}`);
  } else {
    assert(!sitemap.includes(`<loc>${talk.url}</loc>`), `sitemap.xml must exclude noindex talk ${talk.id}`);
  }
}

const pages = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));
const titles = new Set();
const descriptions = new Set();
for (const url of pages) {
  const path = new URL(url).pathname;
  const html = readDist(path === '/' ? 'index.html' : `${path.slice(1)}.html`);
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert(title && !titles.has(title), `Missing or duplicate title on ${path}`);
  assert(description && !descriptions.has(description), `Missing or duplicate description on ${path}`);
  titles.add(title);
  descriptions.add(description);
  assert.equal(html.match(/<h1\b/g)?.length, 1, path);
  assert(html.includes(`rel="canonical" href="${url}"`), path);
  for (const [, href] of html.matchAll(/<a\b[^>]* href="([^"]+)"/g)) {
    const link = new URL(href, url);
    if (link.origin !== SITE_ORIGIN) continue;
    assert(pages.has(link.origin + link.pathname) || existsSync(resolve(distDir, link.pathname.slice(1))), `${path} → ${href}`);
  }
}

// 4. Validate every deck HTML + Markdown mirror + JSON-LD + crawlable content.
for (const talk of ALL_TALKS) {
  const deckHtml = readDist(`s/${talk.id}.html`);
  assert(deckHtml.includes(`<html lang="${talk.lang}">`), `Wrong <html lang> in s/${talk.id}.html`);
  assertOgAndSocial(deckHtml, talk.canonicalUrl, `s/${talk.id}.html`);

  if (talk.indexable) {
    assert(deckHtml.includes('content="index, follow, max-image-preview:large"'), `Indexable deck missing index robots: ${talk.id}`);
  } else {
    assert(deckHtml.includes('content="noindex, follow"'), `Non-indexable deck missing noindex, follow: ${talk.id}`);
  }

  const graph = extractJsonLd(deckHtml, `s/${talk.id}.html`)['@graph'];
  const docNode = graph.find((n) => n['@type'] === talk.schemaType);
  assert(docNode, `Deck ${talk.id} missing JSON-LD @type=${talk.schemaType}`);
  assert.equal(docNode.author?.['@id'], 'https://www.ivanovishado.dev/#person', `Deck ${talk.id} author must link to #person`);

  assert(talk.summary && deckHtml.includes(talk.summary), `Missing summary for ${talk.id}`);
  assert(INDEXABLE_TALKS.some((other) => other.id === talk.related && other.id !== talk.id));
  assert(deckHtml.includes(`href="/s/${talk.related}"`));
  assert(deckHtml.includes(`href="${talk.resource.url}"`));
  assert(!deckHtml.includes('Streamlit Workshop01 / 01'));
  assert(!deckHtml.includes('<p>Compound Engineering</p>\n<p>/ '));

  // Ensure crawlable slide content exists in static shell.
  assert(deckHtml.includes('<main data-seo-shell'), `Deck ${talk.id} missing crawlable <main> shell`);
  assert(!deckHtml.includes('<script type="module"'), 'Reader must not mount the SPA');
  assert(deckHtml.includes('id="slide-1"') && deckHtml.includes('href="?p=1"'), `Deck ${talk.id} missing extracted Slide 1 content`);

  // Validate Markdown mirror frontmatter + body.
  const md = readDist(`s/${talk.id}.md`);
  assert(md.startsWith('---\n'), `s/${talk.id}.md missing YAML frontmatter`);
  for (const key of ['title:', 'description:', 'canonical_url:', 'language:', 'event:', 'date:', 'author:']) {
    assert(md.includes(key), `s/${talk.id}.md missing frontmatter key ${key}`);
  }
  assert(md.includes('## Slide 1:'), `s/${talk.id}.md missing slide content`);
}

// Verify speaker notes were extracted on decks that have notes.
assert(readDist('s/compound-engineering-posadev.md').includes('Notas del ponente'), 'Posadev .md missing speaker notes');
assert(readDist('s/compound-engineering-posadev.html').includes('Notas del ponente'), 'Posadev .html missing speaker notes');
assert(readDist('s/antigravity-tips-tricks.md').includes('Notas del ponente'), 'Antigravity .md missing speaker notes');
assert(readDist('s/compound-engineering-claude.md').includes('Notas del ponente'), 'Claude Community .md missing speaker notes');

// 5. Validate index.md, llms.txt, llms-full.txt, sitemap.md, robots.txt.
const indexMd = readDist('index.md');
assert(indexMd.startsWith('---\n'), 'index.md missing frontmatter');
assert(indexMd.includes(`${SITE_ORIGIN}/s/compound-engineering-posadev`), 'index.md missing Posadev flagship link');

const llms = readDist('llms.txt');
assert(llms.startsWith('# '), 'llms.txt must start with H1');
assert(/\n> .+/.test(llms), 'llms.txt must include blockquote summary');
assert(/when to use this/i.test(llms), 'llms.txt missing explicit "When to use this" guidance');
assert(/guía en español/i.test(llms), 'llms.txt missing ES citation guidance');
assert(llms.includes(`${SITE_ORIGIN}/s/compound-engineering-posadev.md`), 'llms.txt missing Posadev .md link');
assert(llms.includes(`${SITE_ORIGIN}/.well-known/ard.json`), 'llms.txt missing ARD link');

// Validate trust anchor pages (/about, /contact, /privacy) with >=500 chars visible text, Markdown mirrors, and sitemap entries.
for (const slug of ['about', 'contact', 'privacy']) {
  const html = readDist(`${slug}.html`);
  assert(html.includes(`rel="canonical" href="${SITE_ORIGIN}/${slug}"`), `${slug}.html missing canonical`);
  assert(html.includes(`rel="alternate" type="text/markdown" href="${SITE_ORIGIN}/${slug}.md"`), `${slug}.html missing Markdown alternate`);
  const mainText = html.match(/<main[\s\S]*?<\/main>/)?.[0]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? '';
  assert(mainText.length >= 500, `${slug}.html visible content too short (${mainText.length} chars)`);
  const md = readDist(`${slug}.md`);
  assert(md.startsWith('---\n'), `${slug}.md missing frontmatter`);
  assert(sitemap.includes(`<loc>${SITE_ORIGIN}/${slug}</loc>`), `sitemap.xml missing /${slug}`);
}

const llmsFull = readDist('llms-full.txt');
assert(llmsFull.includes('Posadev 2026'), 'llms-full.txt missing Posadev transcript');
assert(llmsFull.includes('Google Antigravity'), 'llms-full.txt missing Antigravity transcript');
assert(llmsFull.includes('Streamlit'), 'llms-full.txt missing Streamlit transcript');
assert(!llmsFull.includes('borrador julio 2026'), 'llms-full.txt must exclude non-indexable draft');

const sitemapMd = readDist('sitemap.md');
for (const talk of INDEXABLE_TALKS) {
  assert(sitemapMd.includes(talk.url) && sitemapMd.includes(talk.markdownUrl), `sitemap.md missing ${talk.id}`);
}

const robots = readDist('robots.txt');
for (const bot of [
  'OAI-SearchBot',
  'GPTBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'Applebot-Extended',
]) {
  assert(robots.includes(`User-agent: ${bot}\nAllow: /`), `robots.txt missing Allow rule for ${bot}`);
}
assert(robots.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`), 'robots.txt missing Sitemap');
assert(robots.includes(`Agentmap: ${SITE_ORIGIN}/.well-known/ard.json`), 'robots.txt missing Agentmap');

// 6. Validate ARD & MCP discovery manifests.
for (const file of [
  '.well-known/ard.json',
  '.well-known/ai-catalog.json',
  '.well-known/mcp/server-card.json',
  '.well-known/mcp.json',
  'mcp/server-card',
]) {
  assert(JSON.parse(readDist(file)), `Invalid JSON in ${file}`);
}
const ard = JSON.parse(readDist('.well-known/ard.json'));
assert.equal(ard.specVersion, '0.91');
assert(ard.entries.length >= FLAGSHIP_TALKS.length + 1, 'ARD must include MCP server + all flagship talks');
for (const entry of ard.entries) {
  assert(entry.identifier?.startsWith('urn:air:talks.ivanovishado.dev:'), `Invalid ARD identifier: ${entry.identifier}`);
  assert((entry.representativeQueries?.length ?? 0) >= 2, `ARD entry missing representativeQueries: ${entry.identifier}`);
}

const serverCard = JSON.parse(readDist('.well-known/mcp/server-card.json'));
assert.equal(serverCard.$schema, 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
assert.equal(serverCard.remotes?.[0]?.url, `${SITE_ORIGIN}/mcp`);
assert(serverCard.description.length <= 100, `MCP server card description exceeds 100 chars (${serverCard.description.length})`);
assert.equal(serverCard.tools, undefined, 'v1 server card must omit static tools[]');

// 7. Validate Cloudflare Worker behavior in-process against dist/.
const env = { ASSETS: createDistAssets(distDir) };

for (const path of ['/?view=library', '/s/compound-engineering-posadev?p=2', '/s/compound-engineering-posadev/presenter']) {
  const viewer = await worker.fetch(new Request(SITE_ORIGIN + path), env);
  const html = await viewer.text();
  assert(html.includes('<script type="module"') && html.includes('noindex, follow'), path);
}
assert(!homeHtml.includes('<script type="module"'));

// Content negotiation on / and /s/<id>.
const mdHome = await worker.fetch(new Request(`${SITE_ORIGIN}/`, { headers: { Accept: 'text/markdown' } }), env);
assert.equal(mdHome.status, 200);
assert(mdHome.headers.get('Content-Type')?.startsWith('text/markdown'));
assert(mdHome.headers.get('Vary')?.toLowerCase().includes('accept'));
assert((await mdHome.text()).includes('Compound Engineering — Posadev 2026'));

const htmlHomeRes = await worker.fetch(new Request(`${SITE_ORIGIN}/`, { headers: { Accept: 'text/html' } }), env);
assert.equal(htmlHomeRes.status, 200);
assert(htmlHomeRes.headers.get('Content-Type')?.startsWith('text/html'));
assert(htmlHomeRes.headers.get('Vary')?.toLowerCase().includes('accept'));

const mdDeck = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/compound-engineering-posadev`, { headers: { Accept: 'text/markdown' } }),
  env,
);
assert.equal(mdDeck.status, 200);
assert(mdDeck.headers.get('Content-Type')?.startsWith('text/markdown'));
assert(mdDeck.headers.get('Vary')?.toLowerCase().includes('accept'));
assert((await mdDeck.text()).includes('Notas del ponente'));

const htmlDeck = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/compound-engineering-posadev`, { headers: { Accept: 'text/html' } }),
  env,
);
assert.equal(htmlDeck.status, 200);
assert(htmlDeck.headers.get('Content-Type')?.startsWith('text/html'));

// Trust anchor pages negotiate HTML vs Markdown cleanly.
for (const slug of ['about', 'contact', 'privacy']) {
  const htmlRes = await worker.fetch(new Request(`${SITE_ORIGIN}/${slug}`, { headers: { Accept: 'text/html' } }), env);
  assert.equal(htmlRes.status, 200);
  assert(htmlRes.headers.get('Content-Type')?.startsWith('text/html'));
  const mdRes = await worker.fetch(new Request(`${SITE_ORIGIN}/${slug}`, { headers: { Accept: 'text/markdown' } }), env);
  assert.equal(mdRes.status, 200);
  assert(mdRes.headers.get('Content-Type')?.startsWith('text/markdown'));
}

// Presenter route must serve SPA HTML (200).
const presenterRes = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/compound-engineering-posadev/presenter`, { headers: { Accept: 'text/html' } }),
  env,
);
assert.equal(presenterRes.status, 200);
assert(presenterRes.headers.get('Content-Type')?.startsWith('text/html'));

// AI bot UAs get Markdown even with Accept: text/html; audit UA with Accept: text/html gets HTML.
for (const ua of ['ClaudeBot/1.0', 'ChatGPT-User/1.0', 'Perplexity-User/1.0', 'OAI-SearchBot/1.0']) {
  const res = await worker.fetch(
    new Request(`${SITE_ORIGIN}/s/antigravity-tips-tricks`, { headers: { 'User-Agent': ua, Accept: 'text/html' } }),
    env,
  );
  assert.equal(res.status, 200);
  assert(res.headers.get('Content-Type')?.startsWith('text/markdown'), `${ua} must receive Markdown`);
}
const auditRes = await worker.fetch(
  new Request(`${SITE_ORIGIN}/`, { headers: { 'User-Agent': 'ora-agent/1.0', Accept: 'text/html' } }),
  env,
);
assert.equal(auditRes.status, 200);
assert(auditRes.headers.get('Content-Type')?.startsWith('text/html'), 'Audit UA requesting HTML must receive HTML');

// ?mode=agent Markdown and JSON.
const agentMd = await worker.fetch(new Request(`${SITE_ORIGIN}/?mode=agent`, { headers: { Accept: 'text/html' } }), env);
assert.equal(agentMd.status, 200);
assert(agentMd.headers.get('Content-Type')?.startsWith('text/markdown'));
assert((await agentMd.text()).includes('compound-engineering-posadev'));

const agentJson = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/streamlit-workshop?mode=agent`, { headers: { Accept: 'application/json' } }),
  env,
);
assert.equal(agentJson.status, 200);
const agentPayload = await agentJson.json();
assert.equal(agentPayload.mode, 'agent');
assert.equal(agentPayload.talk.id, 'streamlit-workshop');

// 404 Markdown and HTML.
const notFoundMdRes = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/non-existent-talk`, { headers: { Accept: 'text/markdown' } }),
  env,
);
assert.equal(notFoundMdRes.status, 404);
assert(notFoundMdRes.headers.get('Content-Type')?.startsWith('text/markdown'));
assert((await notFoundMdRes.text()).includes('/llms.txt'));

const notFoundHtmlRes = await worker.fetch(
  new Request(`${SITE_ORIGIN}/s/non-existent-talk`, { headers: { Accept: 'text/html' } }),
  env,
);
assert.equal(notFoundHtmlRes.status, 404);
assert(notFoundHtmlRes.headers.get('Content-Type')?.startsWith('text/html'));

// Streamable HTTP /mcp checks.
const mcpGet = await worker.fetch(new Request(`${SITE_ORIGIN}/mcp`, { method: 'GET' }), env);
assert.equal(mcpGet.status, 405);

const mcpInit = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
  }),
  env,
);
assert.equal(mcpInit.status, 200);
const initJson = await mcpInit.json();
assert.equal(initJson.result.serverInfo.name, 'ivanovishado-talks');

const mcpTools = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
  }),
  env,
);
const toolsJson = await mcpTools.json();
assert.deepEqual(
  toolsJson.result.tools.map((t) => t.name),
  ['list_talks', 'get_talk'],
);

const mcpList = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'list_talks', arguments: { flagshipOnly: true } },
    }),
  }),
  env,
);
const listJson = await mcpList.json();
assert.equal(listJson.result.structuredContent.count, FLAGSHIP_TALKS.length);
assert.equal(listJson.result.structuredContent.preferredCompoundEngineeringId, 'compound-engineering-posadev');

const mcpGetTalk = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'get_talk', arguments: { id: 'compound-engineering-posadev' } },
    }),
  }),
  env,
);
const getTalkJson = await mcpGetTalk.json();
assert.equal(getTalkJson.result.structuredContent.id, 'compound-engineering-posadev');
assert(getTalkJson.result.structuredContent.markdown.includes('Notas del ponente'));

const mcpNoNotes = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'get_talk', arguments: { id: 'compound-engineering-posadev', includeNotes: false } },
    }),
  }),
  env,
);
const noNotesJson = await mcpNoNotes.json();
assert(!noNotesJson.result.structuredContent.markdown.includes('#### Notas del ponente'));

const mcpResRead = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 6,
      method: 'resources/read',
      params: { uri: 'talks://llms.txt' },
    }),
  }),
  env,
);
const resReadJson = await mcpResRead.json();
assert(resReadJson.result.contents[0].text.includes('Posadev 2026'));

const mcpTooLarge = await worker.fetch(
  new Request(`${SITE_ORIGIN}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: 'x'.repeat(9000),
  }),
  env,
);
assert.equal(mcpTooLarge.status, 413);

console.log('✓ All SEO, agentic discovery, Worker negotiation, and MCP checks passed!');
