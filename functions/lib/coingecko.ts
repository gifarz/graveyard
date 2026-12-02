import type { OhlcvCandle, PoolStatus, PoolSummary } from '../../src/types/quant';

export interface EnvBindings {
  COINGECKO_API_KEY?: string;
  COINGECKO_API_TIER?: string;
  SOLANA_RPC_URL?: string;
}

export type DataSourceKind = 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';

interface EndpointConfig {
  baseUrl: string;
  headers: Record<string, string>;
  source: DataSourceKind;
  hasKey: boolean;
  apiKey: string;
}

const memoryCache = new Map<string, { expiresAt: number; value: unknown; source: DataSourceKind }>();

export function resolveCoinGeckoConfig(env: EnvBindings): EndpointConfig {
  const apiKey = (env.COINGECKO_API_KEY || '').trim();
  const tier = (env.COINGECKO_API_TIER || 'analyst').toLowerCase();

  if (apiKey.length > 0 && tier !== 'demo') {
    return {
      baseUrl: 'https://pro-api.coingecko.com/api/v3/onchain',
      headers: {
        Accept: 'application/json',
        'x-cg-pro-api-key': apiKey,
        'User-Agent': 'GraveyardSolanaQuant/1.0',
      },
      source: 'coingecko-pro',
      hasKey: true,
      apiKey,
    };
  }

  if (apiKey.length > 0 && tier === 'demo') {
    return {
      baseUrl: 'https://api.coingecko.com/api/v3/onchain',
      headers: {
        Accept: 'application/json',
        'x-cg-demo-api-key': apiKey,
        'User-Agent': 'GraveyardSolanaQuant/1.0',
      },
      source: 'coingecko-demo',
      hasKey: true,
      apiKey,
    };
  }

  return {
    baseUrl: 'https://api.geckoterminal.com/api/v2',
    headers: {
      Accept: 'application/json;version=20230302',
      'User-Agent': 'GraveyardSolanaQuant/1.0',
    },
    source: 'coingecko-geckoterminal',
    hasKey: false,
    apiKey: '',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonCached<T>(
  cfg: EndpointConfig,
  pathWithQuery: string,
  ttlSeconds: number
): Promise<{ data: T; source: DataSourceKind }> {
  const primaryUrl = `${cfg.baseUrl}${pathWithQuery}`;
  const now = Date.now();
  const memHit = memoryCache.get(primaryUrl);
  if (memHit && memHit.expiresAt > now) {
    return { data: memHit.value as T, source: memHit.source };
  }

  const cacheKey = new Request(primaryUrl, { method: 'GET' });
  const cacheStorage = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }) : null;
  const edgeCache = cacheStorage?.default;

  if (edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const parsed = (await cached.json()) as T;
      memoryCache.set(primaryUrl, { expiresAt: now + ttlSeconds * 1000, value: parsed, source: cfg.source });
      return { data: parsed, source: cfg.source };
    }
  }

  const attemptFetch = async (url: string, headers: Record<string, string>) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(url, { method: 'GET', headers });
      if (res.ok) return { ok: true as const, status: res.status, data: (await res.json()) as T };
      if (res.status === 429 && attempt === 0) {
        await sleep(650);
        continue;
      }
      return { ok: false as const, status: res.status, data: null };
    }
    return { ok: false as const, status: 429, data: null };
  };

  let res = await attemptFetch(primaryUrl, cfg.headers);
  let resolvedSource: DataSourceKind = cfg.source;

  // Auto-fallback: if a CoinGecko Demo key was supplied while tier defaulted to 'analyst',
  // pro-api.coingecko.com returns 400/401 — seamlessly retry against api.coingecko.com Demo endpoint.
  if (!res.ok && cfg.source === 'coingecko-pro' && (res.status === 400 || res.status === 401)) {
    const demoUrl = `https://api.coingecko.com/api/v3/onchain${pathWithQuery}`;
    const demoHeaders: Record<string, string> = {
      Accept: 'application/json',
      'x-cg-demo-api-key': cfg.apiKey,
      'User-Agent': 'GraveyardSolanaQuant/1.0',
    };
    const demoRes = await attemptFetch(demoUrl, demoHeaders);
    if (demoRes.ok) {
      res = demoRes;
      resolvedSource = 'coingecko-demo';
    }
  }

  if (res.ok && res.data) {
    memoryCache.set(primaryUrl, {
      expiresAt: now + ttlSeconds * 1000,
      value: res.data,
      source: resolvedSource,
    });

    if (edgeCache) {
      const responseToCache = new Response(JSON.stringify(res.data), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': `public, max-age=${ttlSeconds}`,
        },
      });
      await edgeCache.put(cacheKey, responseToCache).catch(() => {});
    }
    return { data: res.data, source: resolvedSource };
  }

  if (memHit) {
    return { data: memHit.value as T, source: memHit.source };
  }

  if (res.status === 429) {
    throw new Error(
      'CoinGecko API rate limit reached momentarily. Please wait a few seconds and retry.'
    );
  }

  throw new Error(`CoinGecko API returned HTTP ${res.status}. Please retry in a moment.`);
}

interface RawIncludedToken {
  id: string;
  type: string;
  attributes?: {
    address?: string;
    symbol?: string;
    image_url?: string | null;
  };
}

interface RawPoolResource {
  id: string;
  attributes: {
    address?: string;
    name?: string;
    base_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    fdv_usd?: string | null;
    pool_created_at?: string | null;
    price_change_percentage?: { h24?: string | null };
    volume_usd?: { h24?: string | null };
    transactions?: {
      h24?: { buys?: number; sells?: number };
    };
  };
  relationships?: {
    dex?: { data?: { id?: string } };
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
  };
}

interface RawPoolsResponse {
  data: RawPoolResource[];
  included?: RawIncludedToken[];
}

interface RawSinglePoolResponse {
  data: RawPoolResource;
  included?: RawIncludedToken[];
}

interface RawOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: OhlcvCandle[];
    };
  };
}

function buildTokenImageMap(included?: RawIncludedToken[]): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(included)) return map;
  for (const item of included) {
    const url = item.attributes?.image_url;
    if (
      item.id &&
      url &&
      typeof url === 'string' &&
      url.startsWith('http') &&
      !url.includes('missing.png')
    ) {
      map.set(item.id, url);
    }
  }
  return map;
}

function parseAddressFromRelId(relId?: string): string {
  if (!relId) return '';
  const parts = relId.split('_');
  return parts.length > 1 ? parts.slice(1).join('_') : relId;
}

function classifyPoolStatus(reserveUsd: number, priceChange24h: number, volume24hUsd: number): PoolStatus {
  if (reserveUsd < 5000 || (priceChange24h <= -70 && volume24hUsd < 2500)) {
    return 'dead';
  }
  if (reserveUsd < 25000 || priceChange24h <= -38) {
    return 'dying';
  }
  return 'active';
}

function normalizePool(raw: RawPoolResource, tokenImages: Map<string, string>): PoolSummary {
  const attr = raw.attributes || {};
  const address = attr.address || parseAddressFromRelId(raw.id);
  const name = attr.name || 'UNKNOWN / SOL';
  const [baseSymRaw, quoteSymRaw] = name.split('/').map((s) => s.trim());
  const baseTokenSymbol = (baseSymRaw || 'TOKEN').split(' ')[0];
  const quoteTokenSymbol = (quoteSymRaw || 'SOL').split(' ')[0];

  const priceUsd = Number(attr.base_token_price_usd || 0) || 0;
  const reserveUsd = Number(attr.reserve_in_usd || 0) || 0;
  const volume24hUsd = Number(attr.volume_usd?.h24 || 0) || 0;
  const priceChange24h = Number(attr.price_change_percentage?.h24 || 0) || 0;
  const buys24h = Number(attr.transactions?.h24?.buys || 0) || 0;
  const sells24h = Number(attr.transactions?.h24?.sells || 0) || 0;
  const fdvUsd = attr.fdv_usd ? Number(attr.fdv_usd) : null;
  const poolCreatedAt = attr.pool_created_at || null;

  let ageHours: number | null = null;
  if (poolCreatedAt) {
    const createdMs = Date.parse(poolCreatedAt);
    if (!Number.isNaN(createdMs)) {
      ageHours = Math.max(0.1, (Date.now() - createdMs) / (1000 * 60 * 60));
    }
  }

  const dexRaw = raw.relationships?.dex?.data?.id || 'solana-dex';
  const dex = dexRaw.replace(/_/g, ' ').replace(/-/g, ' ');
  const baseRelId = raw.relationships?.base_token?.data?.id || '';

  return {
    id: raw.id,
    address,
    name,
    dex,
    baseTokenSymbol,
    baseTokenAddress: parseAddressFromRelId(baseRelId),
    baseTokenImageUrl: tokenImages.get(baseRelId) || null,
    quoteTokenSymbol,
    quoteTokenAddress: parseAddressFromRelId(raw.relationships?.quote_token?.data?.id),
    priceUsd,
    reserveUsd,
    volume24hUsd,
    priceChange24h,
    buys24h,
    sells24h,
    fdvUsd,
    poolCreatedAt,
    ageHours,
    status: classifyPoolStatus(reserveUsd, priceChange24h, volume24hUsd),
    gtUrl: `https://www.geckoterminal.com/solana/pools/${address}`,
  };
}

export async function fetchSolanaPools(
  env: EnvBindings,
  mode: 'trending' | 'new' | 'top' | 'mixed',
  page = 1
): Promise<{ source: DataSourceKind; pools: PoolSummary[] }> {
  const cfg = resolveCoinGeckoConfig(env);
  const ttl = cfg.hasKey ? 120 : 300;

  if (mode === 'mixed') {
    const trendingRes = await fetchJsonCached<RawPoolsResponse>(
      cfg,
      `/networks/solana/trending_pools?include=base_token&page=1`,
      ttl
    );

    const tokenImages = buildTokenImageMap(trendingRes.data.included);
    let newData: RawPoolResource[] = [];
    try {
      const newRes = await fetchJsonCached<RawPoolsResponse>(
        cfg,
        `/networks/solana/new_pools?include=base_token&page=1`,
        ttl
      );
      newData = newRes.data.data || [];
      for (const [k, v] of buildTokenImageMap(newRes.data.included)) {
        tokenImages.set(k, v);
      }
    } catch {
      // Continue cleanly with trending pools if secondary endpoint is throttled
    }

    const seen = new Set<string>();
    const combined: PoolSummary[] = [];

    for (const raw of [...(trendingRes.data.data || []), ...newData]) {
      const p = normalizePool(raw, tokenImages);
      if (p.address && !seen.has(p.address)) {
        seen.add(p.address);
        combined.push(p);
      }
    }

    return { source: trendingRes.source, pools: combined };
  }

  const path =
    mode === 'trending'
      ? `/networks/solana/trending_pools?include=base_token&page=${page}`
      : mode === 'new'
        ? `/networks/solana/new_pools?include=base_token&page=${page}`
        : `/networks/solana/pools?include=base_token&page=${page}`;

  const res = await fetchJsonCached<RawPoolsResponse>(cfg, path, ttl);
  const tokenImages = buildTokenImageMap(res.data.included);
  return {
    source: res.source,
    pools: (res.data.data || []).map((raw) => normalizePool(raw, tokenImages)),
  };
}

export async function searchSolanaPools(
  env: EnvBindings,
  query: string
): Promise<{ source: DataSourceKind; pools: PoolSummary[] }> {
  const cfg = resolveCoinGeckoConfig(env);
  const encoded = encodeURIComponent(query.trim());
  const path = `/search/pools?query=${encoded}&network=solana&include=base_token&page=1`;
  const res = await fetchJsonCached<RawPoolsResponse>(cfg, path, 180);
  const tokenImages = buildTokenImageMap(res.data.included);
  return {
    source: res.source,
    pools: (res.data.data || []).map((raw) => normalizePool(raw, tokenImages)),
  };
}

export async function fetchSolanaPoolDetail(
  env: EnvBindings,
  poolAddress: string
): Promise<{ source: DataSourceKind; pool: PoolSummary }> {
  const cfg = resolveCoinGeckoConfig(env);
  const path = `/networks/solana/pools/${encodeURIComponent(poolAddress)}?include=base_token`;
  const res = await fetchJsonCached<RawSinglePoolResponse>(cfg, path, 180);
  const tokenImages = buildTokenImageMap(res.data.included);
  return {
    source: res.source,
    pool: normalizePool(res.data.data, tokenImages),
  };
}

export async function fetchPoolOhlcv(
  env: EnvBindings,
  poolAddress: string,
  timeframe: 'day' | 'hour' | 'minute',
  aggregate: number,
  limit: number
): Promise<{ source: DataSourceKind; candles: OhlcvCandle[] }> {
  const cfg = resolveCoinGeckoConfig(env);
  const ttl = cfg.hasKey ? 300 : 900;
  const path = `/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd`;
  const res = await fetchJsonCached<RawOhlcvResponse>(cfg, path, ttl);
  const list = res.data.data?.attributes?.ohlcv_list || [];
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  return {
    source: res.source,
    candles: sorted,
  };
}
