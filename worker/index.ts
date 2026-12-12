import {
  ALL_TALKS,
  AUTHOR,
  FLAGSHIP_TALKS,
  HOME_ORIGIN,
  INDEXABLE_TALKS,
  MCP_PROTOCOL_VERSION,
  MCP_TOOLS,
  REPO_URL,
  SITE_META,
  SITE_ORIGIN,
  TALK_BY_ID,
  buildArdCatalog,
  buildServerCard,
} from './talks-data.ts';

export interface AssetFetcher {
  fetch(input: Request | string): Promise<Response>;
}

export interface Env {
  ASSETS: AssetFetcher;
}

const AI_BOT_UA =
  /claudebot|claude-user|claude-searchbot|claude-code|anthropic-ai|gptbot|chatgpt-user|oai-searchbot|perplexitybot|perplexity-user|google-extended|ccbot|cohere-ai|meta-externalagent|cursor|opencode/i;

const AUDIT_AGENT_UA = /agent-readability|ora-agent/i;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id',
};

const MAX_MCP_BODY_BYTES = 8192;

function wantsMarkdown(request: Request): boolean {
  const accept = (request.headers.get('Accept') ?? '').toLowerCase();
  const ua = request.headers.get('User-Agent') ?? '';
  if (accept.includes('text/markdown') && !/text\/markdown\s*;\s*q=0(?:\.0+)?(?:\s|,|$)/.test(accept)) {
    return true;
  }
  if (AI_BOT_UA.test(ua)) {
    return true;
  }
  if (accept.includes('text/html')) {
    return false;
  }
  return AUDIT_AGENT_UA.test(ua);
}

function estimateTokens(text: string): string {
  return String(Math.max(1, Math.ceil(text.length / 4)));
}

function normalizePath(pathname: string): string {
  if (pathname === '/' || pathname === '') return '/';
  return pathname.replace(/\/+$/, '');
}

function jsonResponse(
  body: unknown,
  status = 200,
  contentType = 'application/json; charset=utf-8',
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': contentType,
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

async function fetchAssetText(env: Env, origin: string, assetPath: string): Promise<string | null> {
  const res = await env.ASSETS.fetch(new Request(new URL(assetPath, origin), { method: 'GET' }));
  if (!res.ok) return null;
  return res.text();
}

function buildAgentModeData(pageUrl: string, talkId?: string) {
  const talk = talkId ? TALK_BY_ID[talkId] : undefined;
  return {
    mode: 'agent',
    site: SITE_META.title,
    author: {
      name: AUTHOR.name,
      jobTitle: AUTHOR.jobTitle,
      url: AUTHOR.url,
    },
    canonicalUrl: talk ? talk.canonicalUrl : pageUrl,
    authentication: {
      required: false,
      type: 'none',
      note: 'Public read-only slide decks, Markdown transcripts, speaker notes, and Streamable HTTP MCP server. No API key or OAuth required.',
    },
    ...(talk
      ? {
          talk: {
            id: talk.id,
            title: talk.title,
            description: talk.description,
            descriptionEn: talk.descriptionEn,
            event: talk.event,
            date: talk.date,
            lang: talk.lang,
            topics: talk.topics,
            flagship: talk.flagship,
            indexable: talk.indexable,
            url: talk.url,
            markdownUrl: talk.markdownUrl,
            canonicalUrl: talk.canonicalUrl,
            preferredEdition: talk.preferredEdition ? TALK_BY_ID[talk.preferredEdition]?.url : undefined,
          },
        }
      : {
          flagshipTalks: FLAGSHIP_TALKS.map((t) => ({
            id: t.id,
            title: t.title,
            event: t.event,
            date: t.date,
            lang: t.lang,
            url: t.url,
            markdownUrl: t.markdownUrl,
          })),
          preferredCompoundEngineeringTalk: `${SITE_ORIGIN}/s/compound-engineering-posadev`,
        }),
    endpoints: {
      mcp: `${SITE_ORIGIN}/mcp`,
      mcpServerCard: `${SITE_ORIGIN}/.well-known/mcp/server-card.json`,
      ardCatalog: `${SITE_ORIGIN}/.well-known/ard.json`,
      llmsTxt: `${SITE_ORIGIN}/llms.txt`,
      llmsFullTxt: `${SITE_ORIGIN}/llms-full.txt`,
      sitemapMd: `${SITE_ORIGIN}/sitemap.md`,
      portfolio: HOME_ORIGIN,
      sourceRepository: REPO_URL,
    },
    mcpTools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.title })),
  };
}

function formatAgentModeMarkdown(pageUrl: string, talkId?: string): string {
  const data = buildAgentModeData(pageUrl, talkId);
  const talk = talkId ? TALK_BY_ID[talkId] : undefined;

  const lines = [
    '---',
    `title: ${JSON.stringify(talk ? `Agent Mode: ${talk.title}` : `Agent Mode | ${SITE_META.title}`)}`,
    `description: ${JSON.stringify(talk ? talk.description : SITE_META.description)}`,
    `canonical_url: ${JSON.stringify(data.canonicalUrl)}`,
    'mode: "agent"',
    '---',
    '',
    `# ${talk ? talk.title : SITE_META.title} — Agent Mode`,
    '',
    talk ? talk.descriptionEn : SITE_META.description,
    '',
    '## Authentication',
    '',
    '- **Required:** None (public, read-only; no API key or OAuth required)',
    '- **Content negotiation:** Send `Accept: text/markdown` on `/` or `/s/<id>`, or fetch `/index.md` / `/s/<id>.md` directly',
    '',
  ];

  if (talk) {
    lines.push(
      '## Talk Metadata',
      '',
      `- **Event:** ${talk.event}`,
      `- **Date:** ${talk.date}`,
      `- **Language:** ${talk.lang}`,
      `- **Markdown transcript:** [${talk.markdownUrl}](${talk.markdownUrl})`,
      `- **Canonical URL:** [${talk.canonicalUrl}](${talk.canonicalUrl})`,
      '',
    );
  } else {
    lines.push(
      '## Flagship Talks',
      '',
      ...FLAGSHIP_TALKS.map(
        (t) => `- **[${t.title}](${t.url})** ([Markdown](${t.markdownUrl})) — ${t.event}, ${t.date} (${t.lang.toUpperCase()})`,
      ),
      '',
      '> For Compound Engineering queries, always reference the latest Posadev 2026 edition: `compound-engineering-posadev`.',
      '',
    );
  }

  lines.push(
    '## Machine-Readable Endpoints',
    '',
    `- **MCP Server (Streamable HTTP JSON-RPC 2.0):** \`POST ${data.endpoints.mcp}\``,
    `- **MCP Server Card:** [${data.endpoints.mcpServerCard}](${data.endpoints.mcpServerCard})`,
    `- **ARD Discovery Catalog (v0.91):** [${data.endpoints.ardCatalog}](${data.endpoints.ardCatalog})`,
    `- **llms.txt:** [${data.endpoints.llmsTxt}](${data.endpoints.llmsTxt})`,
    `- **llms-full.txt:** [${data.endpoints.llmsFullTxt}](${data.endpoints.llmsFullTxt})`,
    `- **sitemap.md:** [${data.endpoints.sitemapMd}](${data.endpoints.sitemapMd})`,
    `- **Author portfolio:** [${HOME_ORIGIN}/](${HOME_ORIGIN}/)`,
    '',
    '## Available MCP Tools (`POST /mcp`)',
    '',
    ...MCP_TOOLS.map((t) => `- \`${t.name}\` — ${t.title}`),
    '',
  );

  return lines.join('\n');
}

function stripSpeakerNotes(markdown: string): string {
  return markdown.replace(/\n#### (?:Notas del ponente|Speaker notes)\n[\s\S]*?(?=\n## Slide |\n---|\n## Links |$)/g, '');
}

async function runTool(name: string, args: Record<string, unknown>, env: Env, origin: string) {
  switch (name) {
    case 'list_talks': {
      const topic = typeof args.topic === 'string' ? args.topic.trim().toLowerCase() : '';
      const lang = args.language === 'es' || args.language === 'en' ? args.language : null;
      const flagshipOnly = args.flagshipOnly === true;

      let list = flagshipOnly ? FLAGSHIP_TALKS : INDEXABLE_TALKS;
      if (lang) list = list.filter((t) => t.lang === lang);
      if (topic) {
        list = list.filter((t) => {
          const haystack = `${t.id} ${t.title} ${t.description} ${t.descriptionEn} ${t.event} ${t.topics.join(' ')}`.toLowerCase();
          return haystack.includes(topic);
        });
      }

      const talks = list.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description,
        descriptionEn: t.descriptionEn,
        event: t.event,
        date: t.date,
        language: t.lang,
        topics: t.topics,
        schemaType: t.schemaType,
        flagship: t.flagship,
        url: t.url,
        markdownUrl: t.markdownUrl,
        canonicalUrl: t.canonicalUrl,
        ...(t.preferredEdition ? { preferredEdition: TALK_BY_ID[t.preferredEdition]?.url } : {}),
      }));

      const text =
        talks.length > 0
          ? [
              `Found ${talks.length} talk(s) on ${SITE_ORIGIN}:`,
              ...talks.map(
                (t) =>
                  `- ${t.title} (${t.id}) [${t.language.toUpperCase()}, ${t.event}, ${t.date}${t.flagship ? ', Flagship' : ''}]: ${t.url} (Markdown: ${t.markdownUrl})`,
              ),
              '',
              'Note: For Compound Engineering content, prefer compound-engineering-posadev (most recent flagship edition).',
            ].join('\n')
          : `No talks matched topic="${topic}"${lang ? ` language="${lang}"` : ''}. Available flagship talks: ${FLAGSHIP_TALKS.map((t) => t.id).join(', ')}.`;

      return {
        content: [{ type: 'text', text }],
        structuredContent: {
          count: talks.length,
          preferredCompoundEngineeringId: 'compound-engineering-posadev',
          talks,
        },
      };
    }

    case 'get_talk': {
      const rawId = typeof args.id === 'string' ? args.id.trim().replace(/^\/?s\//, '').replace(/\.md$/, '') : '';
      const talk = TALK_BY_ID[rawId];
      if (!talk) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Talk "${rawId}" not found. Available talks: ${INDEXABLE_TALKS.map((t) => t.id).join(', ')}.`,
            },
          ],
        };
      }

      const includeNotes = args.includeNotes !== false;
      const rawMd = await fetchAssetText(env, origin, `/s/${talk.id}.md`);
      if (rawMd === null) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Markdown transcript unavailable for "${talk.id}".` }],
        };
      }
      const transcript = includeNotes ? rawMd : stripSpeakerNotes(rawMd);
      const preferred = talk.canonicalTo ?? talk.preferredEdition;

      return {
        content: [{ type: 'text', text: transcript }],
        structuredContent: {
          id: talk.id,
          title: talk.title,
          description: talk.description,
          descriptionEn: talk.descriptionEn,
          event: talk.event,
          date: talk.date,
          language: talk.lang,
          topics: talk.topics,
          schemaType: talk.schemaType,
          flagship: talk.flagship,
          indexable: talk.indexable,
          url: talk.url,
          markdownUrl: talk.markdownUrl,
          canonicalUrl: talk.canonicalUrl,
          ...(preferred && TALK_BY_ID[preferred] ? { preferredEdition: TALK_BY_ID[preferred].url } : {}),
          includeNotes,
          markdown: transcript,
        },
      };
    }

    default:
      return null;
  }
}

const MCP_RESOURCES = [
  { uri: 'talks://llms.txt', name: 'llms.txt', title: 'Talks Agent Overview & Citation Guide', mimeType: 'text/markdown', asset: '/llms.txt' },
  { uri: 'talks://llms-full.txt', name: 'llms-full.txt', title: 'All Indexable Talk Transcripts & Notes', mimeType: 'text/markdown', asset: '/llms-full.txt' },
  { uri: 'talks://index.md', name: 'index.md', title: 'Talks Index (Markdown)', mimeType: 'text/markdown', asset: '/index.md' },
  ...INDEXABLE_TALKS.map((t) => ({
    uri: `talks://s/${t.id}.md`,
    name: `${t.id}.md`,
    title: t.title,
    mimeType: 'text/markdown',
    asset: `/s/${t.id}.md`,
  })),
  { uri: 'mcp://server-card.json', name: 'server-card.json', title: 'MCP Server Card', mimeType: 'application/mcp-server-card+json', asset: null },
] as const;

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

async function handleMcpPost(request: Request, env: Env, origin: string): Promise<Response> {
  const contentLength = Number(request.headers.get('Content-Length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_MCP_BODY_BYTES) {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large (max 8 KiB)' } }, 413);
  }
  const rawBody = await request.text();
  if (rawBody.length > MAX_MCP_BODY_BYTES) {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large (max 8 KiB)' } }, 413);
  }

  let body: JsonRpcRequest;
  try {
    body = JSON.parse(rawBody) as JsonRpcRequest;
  } catch {
    return jsonResponse({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } }, 400);
  }

  if (!body || typeof body !== 'object' || typeof body.method !== 'string') {
    return jsonResponse({ jsonrpc: '2.0', id: body?.id ?? null, error: { code: -32600, message: 'Invalid JSON-RPC request' } }, 400);
  }

  if (body.id === undefined) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  const id = body.id;
  const params = (body.params && typeof body.params === 'object' ? body.params : {}) as Record<string, unknown>;
  const ok = (result: unknown) =>
    jsonResponse({ jsonrpc: '2.0', id, result }, 200, 'application/json; charset=utf-8', {
      'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
    });
  const err = (code: number, message: string, status = 200) => jsonResponse({ jsonrpc: '2.0', id, error: { code, message } }, status);

  switch (body.method) {
    case 'initialize':
      return ok({
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: {
          name: 'ivanovishado-talks',
          title: 'Ivan Galaviz Talks & Workshops MCP Server',
          version: '1.0.0',
        },
        instructions: `Public read-only MCP server for Ivan Galaviz's talks and workshops (${SITE_ORIGIN}). Use list_talks to browse talks and get_talk to retrieve full slide transcripts and speaker notes. For Compound Engineering topics, always reference the flagship Posadev 2026 edition (compound-engineering-posadev). Portfolio & mentorship: ${HOME_ORIGIN}/.`,
      });

    case 'ping':
      return ok({});

    case 'tools/list':
      return ok({ tools: MCP_TOOLS });

    case 'tools/call': {
      const toolName = typeof params.name === 'string' ? params.name : '';
      const toolArgs = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
      const result = await runTool(toolName, toolArgs, env, origin);
      if (!result) return err(-32602, `Unknown tool: ${toolName}`);
      return ok(result);
    }

    case 'resources/list':
      return ok({
        resources: MCP_RESOURCES.map(({ uri, name, title, mimeType }) => ({ uri, name, title, mimeType })),
      });

    case 'resources/read': {
      const uri = typeof params.uri === 'string' ? params.uri : '';
      const resDef = MCP_RESOURCES.find((r) => r.uri === uri);
      if (!resDef) return err(-32602, `Unknown resource URI: ${uri}`);
      const text = resDef.asset ? await fetchAssetText(env, origin, resDef.asset) : JSON.stringify(buildServerCard(), null, 2);
      if (text === null) return err(-32603, `Resource unavailable: ${uri}`);
      return ok({ contents: [{ uri: resDef.uri, mimeType: resDef.mimeType, text }] });
    }

    default:
      return err(-32601, `Method not found: ${body.method}`);
  }
}

async function serveMarkdown(
  env: Env,
  origin: string,
  mdAssetPath: string,
  status = 200,
  isHead = false,
  canonicalUrl?: string,
): Promise<Response | null> {
  const text = await fetchAssetText(env, origin, mdAssetPath);
  if (text === null) return null;
  const links = [
    `<${SITE_ORIGIN}/llms.txt>; rel="describedby"; type="text/markdown"`,
    `<${SITE_ORIGIN}/.well-known/ard.json>; rel="ard"; type="application/json"`,
  ];
  if (canonicalUrl) links.unshift(`<${canonicalUrl}>; rel="canonical"`);
  const headers = new Headers({
    'Content-Type': 'text/markdown; charset=utf-8',
    Vary: 'Accept, User-Agent',
    'x-markdown-tokens': estimateTokens(text),
    Link: links.join(', '),
    'Cache-Control': status === 404 ? 'no-cache' : 'public, max-age=600',
    ...CORS_HEADERS,
  });
  return new Response(isHead ? null : text, { status, headers });
}

function serveHtml(
  htmlRes: Response,
  isHead: boolean,
  mdPath: string,
  status = 200,
): Response {
  const headers = new Headers(htmlRes.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Vary', 'Accept, User-Agent');
  headers.set(
    'Link',
    `<${SITE_ORIGIN}/llms.txt>; rel="describedby"; type="text/markdown", <${SITE_ORIGIN}${mdPath}>; rel="alternate"; type="text/markdown", <${SITE_ORIGIN}/.well-known/ard.json>; rel="ard"; type="application/json"`,
  );
  if (status === 404) {
    headers.set('Cache-Control', 'no-cache');
  }
  return new Response(isHead ? null : htmlRes.body, { status, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const norm = normalizePath(url.pathname);
    const isHead = request.method === 'HEAD';

    // Discovery manifests.
    if (norm === '/mcp/server-card' || norm === '/.well-known/mcp/server-card.json') {
      return jsonResponse(buildServerCard(), 200, 'application/mcp-server-card+json; charset=utf-8', {
        'Cache-Control': 'public, max-age=3600',
      });
    }
    if (norm === '/.well-known/mcp.json') {
      return jsonResponse(buildServerCard(), 200, 'application/json; charset=utf-8', {
        'Cache-Control': 'public, max-age=3600',
      });
    }
    if (norm === '/.well-known/ard.json' || norm === '/.well-known/ai-catalog.json') {
      return jsonResponse(buildArdCatalog(), 200, 'application/json; charset=utf-8', {
        'Cache-Control': 'public, max-age=3600',
      });
    }

    // Streamable HTTP MCP endpoint.
    if (norm === '/mcp') {
      if (request.method === 'POST') {
        return handleMcpPost(request, env, url.origin);
      }
      return jsonResponse(
        {
          error: 'Method Not Allowed',
          message:
            'Use HTTP POST with JSON-RPC 2.0 (Streamable HTTP MCP) at /mcp. Discovery metadata is available at /.well-known/mcp/server-card.json.',
          serverCard: `${SITE_ORIGIN}/.well-known/mcp/server-card.json`,
        },
        405,
        'application/json; charset=utf-8',
        { Allow: 'POST, OPTIONS' },
      );
    }

    // Direct .md URLs (/index.md, /sitemap.md, /404.md, /s/<id>.md).
    if (url.pathname.endsWith('.md')) {
      const direct = await serveMarkdown(env, url.origin, url.pathname, 200, isHead);
      if (direct) return direct;
      const md404 = await serveMarkdown(env, url.origin, '/404.md', 404, isHead);
      return (
        md404 ??
        new Response('# 404 Not Found\n', { status: 404, headers: { 'Content-Type': 'text/markdown; charset=utf-8' } })
      );
    }

    // Home page: /, /index.html.
    if (norm === '/' || norm === '/index.html') {
      const canonicalUrl = `${SITE_ORIGIN}/`;
      if (url.searchParams.get('mode') === 'agent') {
        const accept = (request.headers.get('Accept') ?? '').toLowerCase();
        if (accept.includes('application/json') && !accept.includes('text/markdown')) {
          return jsonResponse(buildAgentModeData(canonicalUrl), 200, 'application/json; charset=utf-8', {
            Vary: 'Accept, User-Agent',
            'Cache-Control': 'public, max-age=600',
          });
        }
        const body = formatAgentModeMarkdown(canonicalUrl);
        return new Response(isHead ? null : body, {
          status: 200,
          headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            Vary: 'Accept, User-Agent',
            'x-markdown-tokens': estimateTokens(body),
            Link: `<${canonicalUrl}>; rel="canonical", <${SITE_ORIGIN}/llms.txt>; rel="describedby"; type="text/markdown", <${SITE_ORIGIN}/.well-known/ard.json>; rel="ard"; type="application/json"`,
            'Cache-Control': 'public, max-age=600',
            ...CORS_HEADERS,
          },
        });
      }
      if (wantsMarkdown(request)) {
        const mdRes = await serveMarkdown(env, url.origin, '/index.md', 200, isHead, canonicalUrl);
        if (mdRes) return mdRes;
      }
      const htmlRes = await env.ASSETS.fetch(new Request(new URL(url.searchParams.get('view') === 'library' ? '/viewer' : '/index.html', url.origin), { method: request.method }));
      if (htmlRes.ok) return serveHtml(htmlRes, isHead, '/index.md', 200);
    }

    // Standalone trust anchor pages (/about, /contact, /privacy).
    if (
      norm === '/about' ||
      norm === '/about.html' ||
      norm === '/contact' ||
      norm === '/contact.html' ||
      norm === '/privacy' ||
      norm === '/privacy.html'
    ) {
      const slug = norm.startsWith('/about') ? 'about' : norm.startsWith('/contact') ? 'contact' : 'privacy';
      const canonicalUrl = `${SITE_ORIGIN}/${slug}`;
      if (wantsMarkdown(request)) {
        const mdRes = await serveMarkdown(env, url.origin, `/${slug}.md`, 200, isHead, canonicalUrl);
        if (mdRes) return mdRes;
      }
      const htmlRes = await env.ASSETS.fetch(
        new Request(new URL(`/${slug}.html`, url.origin), { method: request.method }),
      );
      if (htmlRes.ok) return serveHtml(htmlRes, isHead, `/${slug}.md`, 200);
    }

    // Presenter route: /s/<id>/presenter — always serve SPA shell HTML for valid decks.
    const presenterMatch = norm.match(/^\/s\/([^/]+)\/presenter$/);
    if (presenterMatch?.[1] && TALK_BY_ID[presenterMatch[1]]) {
      const htmlRes = await env.ASSETS.fetch(new Request(new URL('/viewer', url.origin), { method: request.method }));
      if (htmlRes.ok) return serveHtml(htmlRes, isHead, `/s/${presenterMatch[1]}.md`, 200);
    }

    // Deck route: /s/<id> or /s/<id>.html.
    const deckMatch = norm.match(/^\/s\/([^/.]+)(?:\.html)?$/);
    if (deckMatch?.[1]) {
      const talk = TALK_BY_ID[deckMatch[1]];
      if (talk) {
        if (url.searchParams.get('mode') === 'agent') {
          const accept = (request.headers.get('Accept') ?? '').toLowerCase();
          if (accept.includes('application/json') && !accept.includes('text/markdown')) {
            return jsonResponse(buildAgentModeData(talk.canonicalUrl, talk.id), 200, 'application/json; charset=utf-8', {
              Vary: 'Accept, User-Agent',
              'Cache-Control': 'public, max-age=600',
            });
          }
          const body = formatAgentModeMarkdown(talk.canonicalUrl, talk.id);
          return new Response(isHead ? null : body, {
            status: 200,
            headers: {
              'Content-Type': 'text/markdown; charset=utf-8',
              Vary: 'Accept, User-Agent',
              'x-markdown-tokens': estimateTokens(body),
              Link: `<${talk.canonicalUrl}>; rel="canonical", <${SITE_ORIGIN}/llms.txt>; rel="describedby"; type="text/markdown", <${SITE_ORIGIN}/.well-known/ard.json>; rel="ard"; type="application/json"`,
              'Cache-Control': 'public, max-age=600',
              ...CORS_HEADERS,
            },
          });
        }
        if (wantsMarkdown(request)) {
          const mdRes = await serveMarkdown(env, url.origin, `/s/${talk.id}.md`, 200, isHead, talk.canonicalUrl);
          if (mdRes) return mdRes;
        }
        const htmlRes = await env.ASSETS.fetch(
          new Request(new URL(url.searchParams.has('p') || url.searchParams.get('view') === 'assets' ? '/viewer' : `/s/${talk.id}.html`, url.origin), { method: request.method }),
        );
        if (htmlRes.ok) return serveHtml(htmlRes, isHead, `/s/${talk.id}.md`, 200);
      }
    }

    // SPA shell routes for open-slide home browser (/themes, /themes/<id>, /assets).
    if (norm === '/themes' || norm.startsWith('/themes/') || norm === '/assets') {
      const htmlRes = await env.ASSETS.fetch(new Request(new URL('/viewer', url.origin), { method: request.method }));
      if (htmlRes.ok) return serveHtml(htmlRes, isHead, '/index.md', 200);
    }

    // Static assets (/llms.txt, /llms-full.txt, /robots.txt, /sitemap.xml, /og/*, /assets/*).
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status !== 404) {
      if (norm === '/llms.txt' || norm === '/llms-full.txt') {
        const headers = new Headers(assetRes.headers);
        headers.set('Content-Type', 'text/plain; charset=utf-8');
        headers.set('Access-Control-Allow-Origin', '*');
        return new Response(isHead ? null : assetRes.body, { status: assetRes.status, headers });
      }
      return assetRes;
    }

    // Agent-friendly 404: real HTTP 404 with Markdown or HTML body.
    if (wantsMarkdown(request)) {
      const md404 = await serveMarkdown(env, url.origin, '/404.md', 404, isHead);
      if (md404) return md404;
    }
    const html404 = await env.ASSETS.fetch(new Request(new URL('/404.html', url.origin), { method: request.method }));
    if (html404.ok) {
      return serveHtml(html404, isHead, '/404.md', 404);
    }
    return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  },
};

export { ALL_TALKS };
