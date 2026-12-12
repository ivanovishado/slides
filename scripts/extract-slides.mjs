import { readdir } from 'node:fs/promises';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const ASSET_RE = /\.(png|jpe?g|svg|mp4|webm|webp|woff2?|ttf|otf)(\?.*)?$/i;

const OPEN_SLIDE_STUB = `
import React from 'react';
export const useSlidePageNumber = () => ({ current: 1, total: 1 });
export const Steps = ({ children }) => React.createElement(React.Fragment, null, children);
export const Step = ({ children }) => React.createElement(React.Fragment, null, children);
export const MorphElement = ({ children }) => React.createElement(React.Fragment, null, children);
`;

const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function decodeEntities(str) {
  return str
    .replace(/&(?:amp|lt|gt|quot|#x27|#39|apos|nbsp);/g, (m) => HTML_ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)));
}

function normalizeInline(str) {
  return decodeEntities(str)
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isBoilerplateLine(text) {
  const t = text.trim();
  if (!t) return true;
  if (/^(?:UdeG x GDG · Streamlit Workshop|COMPOUND ENGINEERING \/\/ 2026)\s*\d+\s*\/\s*\d+$/.test(t)) return true;
  if (/^\d{1,2}\s*\/\s*\d{1,2}$/.test(t)) return true;
  if (/^(Posadev 2026|COMPOUND ENGINEERING \/\/ 2026|UdeG x GDG · Streamlit Workshop|CLAUDE COMMUNITY GDL)$/i.test(t)) {
    return true;
  }
  if (/^A[·.]\d{2}$/.test(t)) return true;
  if (/^[•·→←↓↑|/>\-–—]+$/.test(t)) return true;
  return false;
}

function parseAttributes(attrText) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const m of attrText.matchAll(re)) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function isCodeElement(tag, attrs) {
  if (tag === 'pre' || tag === 'code') return true;
  if (attrs.class?.includes('osd-code')) return true;
  const style = attrs.style ?? '';
  if (
    (tag === 'div' || tag === 'p') &&
    /font-family:\s*[^;]*(JetBrains Mono|SFMono-Regular|ui-monospace|Fira Code)/i.test(style) &&
    /(background:#0[89a-f]|background:#1[0-9a-f]|white-space:pre)/i.test(style)
  ) {
    return true;
  }
  return false;
}

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const SKIP_TAGS = new Set(['svg', 'style', 'script', 'iframe', 'canvas', 'noscript']);
const BLOCK_TAGS = new Set([
  'section',
  'article',
  'header',
  'footer',
  'main',
  'nav',
  'aside',
  'div',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'pre',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'dl',
  'dt',
  'dd',
  'figure',
  'figcaption',
]);

function parseHtmlToTree(html) {
  const root = { tag: 'root', attrs: {}, children: [] };
  const stack = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9:-]*)\s*>|<([a-zA-Z][a-zA-Z0-9:-]*)([^>]*?)\s*(\/?)>|([^<]+)/g;

  for (const m of html.matchAll(tokenRe)) {
    const [, closeTag, openTag, rawAttrs, selfClose, text] = m;
    const current = stack[stack.length - 1];

    if (text !== undefined) {
      if (text) current.children.push({ type: 'text', text });
      continue;
    }

    if (closeTag) {
      const lower = closeTag.toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === lower) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (openTag) {
      const lower = openTag.toLowerCase();
      const node = { tag: lower, attrs: parseAttributes(rawAttrs ?? ''), children: [] };
      current.children.push(node);
      if (!selfClose && !VOID_TAGS.has(lower)) {
        stack.push(node);
      }
    }
  }
  return root;
}

function collectInlineText(node, links) {
  if (node.type === 'text') return node.text;
  if (SKIP_TAGS.has(node.tag)) return '';
  if (node.tag === 'br') return '\n';

  if (node.tag === 'a') {
    const href = node.attrs.href?.trim();
    const label = normalizeInline(node.children.map((c) => collectInlineText(c, links)).join(''));
    if (href && /^https?:\/\//i.test(href)) {
      links.push({ text: label || href, href });
      return label && label !== href ? `[${label}](${href})` : href;
    }
    return label;
  }

  if (node.tag === 'code' || node.attrs.class?.includes('osd-code')) {
    const codeText = normalizeInline(node.children.map((c) => collectInlineText(c, links)).join(''));
    return codeText ? `\`${codeText}\`` : '';
  }

  return node.children.map((c) => collectInlineText(c, links)).join('');
}

function hasBlockChild(node) {
  return node.children.some((c) => !c.type && BLOCK_TAGS.has(c.tag));
}

function extractBlocks(html) {
  const tree = parseHtmlToTree(html);
  const blocks = [];
  const links = [];

  function walk(node) {
    if (node.type === 'text') {
      const t = normalizeInline(node.text);
      if (t && !isBoilerplateLine(t)) {
        blocks.push({ kind: 'p', text: t });
      }
      return;
    }

    if (SKIP_TAGS.has(node.tag)) return;

    if (node.tag === 'h1' || node.tag === 'h2' || node.tag === 'h3') {
      const t = normalizeInline(collectInlineText(node, links));
      if (t && !isBoilerplateLine(t)) {
        blocks.push({ kind: node.tag, text: t });
      }
      return;
    }

    if (node.tag === 'pre' || isCodeElement(node.tag, node.attrs)) {
      const raw = decodeEntities(collectInlineText(node, links))
        .replace(/[\uE000-\uF8FF]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      if (raw && !isBoilerplateLine(raw)) {
        blocks.push({ kind: 'code', text: raw });
      }
      return;
    }

    if (node.tag === 'ul' || node.tag === 'ol') {
      const items = [];
      for (const child of node.children) {
        if (child.tag === 'li') {
          const t = normalizeInline(collectInlineText(child, links));
          if (t && !isBoilerplateLine(t)) items.push(t);
        }
      }
      if (items.length > 0) {
        blocks.push({ kind: 'list', ordered: node.tag === 'ol', items });
      }
      return;
    }

    if (node.tag === 'table') {
      const rows = [];
      const collectRows = (n) => {
        if (n.type) return;
        if (n.tag === 'tr') {
          const cells = n.children
            .filter((c) => c.tag === 'th' || c.tag === 'td')
            .map((c) => normalizeInline(collectInlineText(c, links)));
          if (cells.some(Boolean)) rows.push(cells);
          return;
        }
        for (const c of n.children) collectRows(c);
      };
      collectRows(node);
      if (rows.length > 0) {
        blocks.push({ kind: 'table', rows });
      }
      return;
    }

    if (node.tag === 'p' || node.tag === 'blockquote' || node.tag === 'figcaption') {
      const t = normalizeInline(collectInlineText(node, links));
      if (t && !isBoilerplateLine(t)) {
        blocks.push({ kind: node.tag === 'blockquote' ? 'quote' : 'p', text: t });
      }
      return;
    }

    if (BLOCK_TAGS.has(node.tag) && !hasBlockChild(node)) {
      const t = normalizeInline(collectInlineText(node, links));
      if (t && !isBoilerplateLine(t)) {
        blocks.push({ kind: 'p', text: t });
      }
      return;
    }

    for (const child of node.children) {
      walk(child);
    }
  }

  walk(tree);

  // Deduplicate adjacent identical blocks.
  const deduped = [];
  for (const b of blocks) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.kind === b.kind && prev.text && prev.text === b.text) continue;
    deduped.push(b);
  }

  // Deduplicate links by href.
  const seenHref = new Set();
  const uniqueLinks = [];
  for (const l of links) {
    if (seenHref.has(l.href)) continue;
    seenHref.add(l.href);
    uniqueLinks.push(l);
  }

  return { blocks: deduped, links: uniqueLinks };
}

function pickSlideHeading(blocks, index) {
  const h = blocks.find((b) => b.kind === 'h1' || b.kind === 'h2' || b.kind === 'h3');
  if (h) return h.text;
  const firstP = blocks.find((b) => b.kind === 'p' && b.text.length >= 3);
  if (firstP) return firstP.text.length > 90 ? `${firstP.text.slice(0, 87)}...` : firstP.text;
  return `Slide ${index + 1}`;
}

export async function extractAllDecks(slidesDirUrl) {
  const entries = await readdir(slidesDirUrl, { withFileTypes: true });
  const deckIds = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
    ssr: { noExternal: ['@open-slide/core'] },
    plugins: [
      {
        name: 'open-slide-ssr-extractor',
        enforce: 'pre',
        resolveId(id) {
          if (id === '@open-slide/core') return '\0open-slide-stub';
          if (ASSET_RE.test(id)) return `\0asset:${id}`;
        },
        load(id) {
          if (id === '\0open-slide-stub') return OPEN_SLIDE_STUB;
          if (id.startsWith('\0asset:')) return 'export default "asset://stub";';
        },
      },
    ],
  });

  try {
    const results = new Map();
    for (const id of deckIds) {
      const mod = await server.ssrLoadModule(`/slides/${id}/index.tsx`);
      const pages = Array.isArray(mod.default) ? mod.default : [];
      const notes = Array.isArray(mod.notes) ? mod.notes : [];
      const meta = mod.meta ?? {};

      const slides = pages.map((PageComponent, index) => {
        const html = renderToStaticMarkup(React.createElement(PageComponent));
        const { blocks, links } = extractBlocks(html);
        // The two conference themes repeat a navigation strip after the slide body.
        if (id === 'compound-engineering-posadev' || id === 'compound-engineering-claude') {
          const footer = blocks.findLastIndex((b) => b.kind === 'p' && /^Compound Engineering$/i.test(b.text));
          if (footer > 0 && blocks.slice(footer + 1).every((b) =>
            b.kind === 'p' && /^(Problema|Idea|Lo que hicimos|A escala|Cierre|\/ .+)$/.test(b.text))) {
            blocks.splice(footer);
          }
        }
        const heading = id === 'compound-engineering-posadev' && index === 0
          ? 'Compound Engineering en producción'
          : pickSlideHeading(blocks, index);
        const repeated = blocks.findIndex((b) => ['h1', 'h2', 'h3', 'p'].includes(b.kind) && b.text === heading);
        if (repeated >= 0) blocks.splice(repeated, 1);
        if (id === 'compound-engineering-posadev' && index === 0) {
          const labels = new Set(['compound_engineering.conf', 'COMPOUND', 'ENGINEERING', 'sesiones.compound()', 'compound.md · v2']);
          for (let i = blocks.length - 1; i >= 0; i--) {
            if (labels.has(blocks[i].text)) blocks.splice(i, 1);
          }
        }
        const rawNote = typeof notes[index] === 'string' ? notes[index].trim() : '';
        return {
          number: index + 1,
          heading,
          blocks,
          links,
          note: rawNote || null,
        };
      });

      const allLinks = [];
      const seenLinks = new Set();
      for (const s of slides) {
        for (const l of s.links) {
          if (seenLinks.has(l.href)) continue;
          seenLinks.add(l.href);
          allLinks.push(l);
        }
      }

      results.set(id, {
        id,
        meta,
        slideCount: slides.length,
        slides,
        links: allLinks,
      });
    }
    return results;
  } finally {
    await server.close();
  }
}
