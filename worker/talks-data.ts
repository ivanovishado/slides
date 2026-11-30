import talksMeta from '../talks.meta.json' with { type: 'json' };

export const SITE_ORIGIN = talksMeta.site.url;
export const HOME_ORIGIN = 'https://www.ivanovishado.dev';
export const REPO_URL = talksMeta.site.repoUrl;
export const MCP_PROTOCOL_VERSION = '2025-11-25';
export const AUTHOR = talksMeta.site.author;
export const SITE_META = talksMeta.site;

export interface TalkMeta {
  id: string;
  title: string;
  seoTitle: string;
  description: string;
  descriptionEn: string;
  lang: 'es' | 'en';
  event: string;
  date: string;
  topics: string[];
  schemaType: 'PresentationDigitalDocument' | 'LearningResource';
  indexable: boolean;
  flagship: boolean;
  canonicalTo?: string;
  preferredEdition?: string;
  ogImage: string;
  representativeQueries?: string[];
  url: string;
  markdownUrl: string;
  canonicalUrl: string;
}

const rawDecks = talksMeta.decks as Record<
  string,
  Omit<TalkMeta, 'id' | 'url' | 'markdownUrl' | 'canonicalUrl'>
>;

export const ALL_TALKS: TalkMeta[] = Object.entries(rawDecks).map(([id, deck]) => {
  const canonicalId = deck.canonicalTo ?? id;
  return {
    id,
    ...deck,
    url: `${SITE_ORIGIN}/s/${id}`,
    markdownUrl: `${SITE_ORIGIN}/s/${id}.md`,
    canonicalUrl: `${SITE_ORIGIN}/s/${canonicalId}`,
  };
});

export const INDEXABLE_TALKS: TalkMeta[] = ALL_TALKS.filter((t) => t.indexable);
export const FLAGSHIP_TALKS: TalkMeta[] = INDEXABLE_TALKS.filter((t) => t.flagship);

export const TALK_BY_ID: Record<string, TalkMeta> = Object.fromEntries(
  ALL_TALKS.map((t) => [t.id, t]),
);

export const MCP_TOOLS = [
  {
    name: 'list_talks',
    title: 'List technical talks and workshops by Ivan Galaviz',
    description:
      'List public technical talks, slide decks, and workshops by Ivan Galaviz on talks.ivanovishado.dev. Supports optional topic, language (es/en), and flagshipOnly filters. For Compound Engineering, prefer the flagship Posadev 2026 talk (compound-engineering-posadev).',
    inputSchema: {
      type: 'object',
      properties: {
        topic: {
          type: 'string',
          description:
            'Optional keyword or topic filter (e.g. "compound engineering", "claude", "antigravity", "streamlit", "adr", "mcp").',
        },
        language: {
          type: 'string',
          enum: ['es', 'en'],
          description: 'Optional language filter: es (Spanish) or en (English).',
        },
        flagshipOnly: {
          type: 'boolean',
          description: 'If true, return only flagship talks (defaults to false, returns all indexable talks).',
        },
      },
      required: [],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'get_talk',
    title: 'Get a talk transcript, speaker notes, and metadata',
    description:
      'Return metadata, canonical URL, Markdown URL, and full slide-by-slide content plus speaker notes for a specific talk by slug (e.g. "compound-engineering-posadev", "antigravity-tips-tricks", "streamlit-workshop", "compound-engineering-claude").',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            'Talk slug (e.g. "compound-engineering-posadev", "antigravity-tips-tricks", "streamlit-workshop", "compound-engineering-claude").',
        },
        includeNotes: {
          type: 'boolean',
          description: 'Whether to include speaker notes in the returned transcript (defaults to true).',
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
] as const;

export function buildServerCard() {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: 'dev.ivanovishado.talks/mcp',
    title: 'Ivan Galaviz — Talks & Workshops MCP',
    version: '1.0.0',
    description: 'Read-only MCP for Ivan Galaviz talks: Compound Engineering, Antigravity, Streamlit.',
    websiteUrl: `${SITE_ORIGIN}/`,
    documentationUrl: `${SITE_ORIGIN}/llms.txt`,
    repository: {
      url: REPO_URL,
      source: 'github',
    },
    icons: [
      {
        src: `${SITE_ORIGIN}${SITE_META.defaultOgImage}`,
        mimeType: 'image/jpeg',
        sizes: ['1200x630'],
      },
    ],
    remotes: [
      {
        type: 'streamable-http',
        url: `${SITE_ORIGIN}/mcp`,
      },
    ],
    serverUrl: `${SITE_ORIGIN}/mcp`,
    protocolVersion: MCP_PROTOCOL_VERSION,
    authentication: { required: false },
    capabilities: {
      tools: { listChanged: false },
      resources: { subscribe: false, listChanged: false },
    },
  };
}

const PUBLISHER_TRUST_MANIFEST = {
  identity: 'did:web:talks.ivanovishado.dev',
  contributor: AUTHOR.name,
  provenance: {
    sourceRepository: REPO_URL,
    publisherDomain: 'talks.ivanovishado.dev',
    authorProfile: HOME_ORIGIN,
    buildPipeline: `${REPO_URL}/blob/main/.github/workflows/deploy.yml`,
  },
} as const;

export function buildArdCatalog() {
  const talkEntries = FLAGSHIP_TALKS.map((talk) => ({
    identifier: `urn:air:talks.ivanovishado.dev:talk:${talk.id}`,
    displayName: talk.title,
    description: `${talk.descriptionEn} (${talk.event}, ${talk.date}, lang: ${talk.lang}).`,
    type: 'text/markdown',
    url: talk.markdownUrl,
    htmlUrl: talk.url,
    language: talk.lang,
    topics: talk.topics,
    representativeQueries: talk.representativeQueries ?? [
      `${talk.title} by Ivan Galaviz`,
      `presentacion ${talk.title} Ivan Galaviz`,
    ],
    trustManifest: PUBLISHER_TRUST_MANIFEST,
    trustManifests: [PUBLISHER_TRUST_MANIFEST],
  }));

  return {
    specVersion: '0.91',
    host: {
      displayName: 'Ivan Galaviz — Talks & Workshops',
      identifier: 'did:web:talks.ivanovishado.dev',
      documentationUrl: `${SITE_ORIGIN}/llms.txt`,
    },
    entries: [
      {
        identifier: 'urn:air:talks.ivanovishado.dev:server:mcp',
        displayName: 'Ivan Galaviz Talks & Workshops MCP Server',
        description:
          'Public read-only MCP server exposing slide decks, full transcripts, and speaker notes by Ivan Galaviz (Compound Engineering at Posadev 2026, Google Antigravity, Streamlit workshop).',
        type: 'application/mcp-server-card+json',
        url: `${SITE_ORIGIN}/mcp/server-card`,
        capabilities: MCP_TOOLS.map((t) => t.name),
        representativeQueries: [
          'list technical talks and slide decks by Ivan Galaviz',
          'get the Compound Engineering Posadev 2026 slides and speaker notes in Spanish',
          'charlas y talleres de ingeniería de IA de Ivan Galaviz',
        ],
        trustManifest: PUBLISHER_TRUST_MANIFEST,
        trustManifests: [PUBLISHER_TRUST_MANIFEST],
      },
      ...talkEntries,
    ],
  };
}
