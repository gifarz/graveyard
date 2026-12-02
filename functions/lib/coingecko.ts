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
}

// In-isolate hot cache (complements Cloudflare Edge Cache and survives burst traffic cleanly)
const memoryCache = new Map<string, { expiresAt: number; value: unknown }>();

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
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonCached<T>(
  url: string,
  headers: Record<string, string>,
  ttlSeconds: number
): Promise<T> {
  const now = Date.now();
  const memHit = memoryCache.get(url);
  if (memHit && memHit.expiresAt > now) {
    return memHit.value as T;
  }

  const cacheKey = new Request(url, { method: 'GET' });
  const cacheStorage = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }) : null;
  const edgeCache = cacheStorage?.default;

  if (edgeCache) {
    const cached = await edgeCache.match(cacheKey);
    if (cached) {
      const parsed = (await cached.json()) as T;
      memoryCache.set(url, { expiresAt: now + ttlSeconds * 1000, value: parsed });
      return parsed;
    }
  }

  // Retry once on transient 429 with brief backoff
  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(url, { method: 'GET', headers });
    lastStatus = res.status;

    if (res.ok) {
      const data = (await res.json()) as T;
      memoryCache.set(url, { expiresAt: now + ttlSeconds * 1000, value: data });

      if (edgeCache) {
        const responseToCache = new Response(JSON.stringify(data), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${ttlSeconds}`,
          },
        });
        await edgeCache.put(cacheKey, responseToCache).catch(() => {});
      }
      return data;
    }

    if (res.status === 429 && attempt === 0) {
      await sleep(700);
      continue;
    }

    break;
  }

  // If stale in-memory value exists during a rate-limit spike, serve stale gracefully
  if (memHit) {
    return memHit.value as T;
  }

  if (lastStatus === 429) {
    throw new Error(
      'CoinGecko public onchain feed is temporarily rate limited on shared edge IPs. Configure COINGECKO_API_KEY (Analyst tier) for dedicated 500 req/min access, or retry in 15 seconds.'
    );
  }

  throw new Error(`CoinGecko API returned HTTP ${lastStatus}. Please retry in a moment.`);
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
}

interface RawSinglePoolResponse {
  data: RawPoolResource;
}

interface RawOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: OhlcvCandle[];
    };
  };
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

function normalizePool(raw: RawPoolResource): PoolSummary {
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

  return {
    id: raw.id,
    address,
    name,
    dex,
    baseTokenSymbol,
    baseTokenAddress: parseAddressFromRelId(raw.relationships?.base_token?.data?.id),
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
      `${cfg.baseUrl}/networks/solana/trending_pools?page=1`,
      cfg.headers,
      ttl
    );

    let newData: RawPoolResource[] = [];
    try {
      const newRes = await fetchJsonCached<RawPoolsResponse>(
        `${cfg.baseUrl}/networks/solana/new_pools?page=1`,
        cfg.headers,
        ttl
      );
      newData = newRes.data || [];
    } catch {
      // If public tier throttles the second call, gracefully continue with trending pools
    }

    const seen = new Set<string>();
    const combined: PoolSummary[] = [];

    for (const raw of [...(trendingRes.data || []), ...newData]) {
      const p = normalizePool(raw);
      if (p.address && !seen.has(p.address)) {
        seen.add(p.address);
        combined.push(p);
      }
    }

    return { source: cfg.source, pools: combined };
  }

  const path =
    mode === 'trending'
      ? `/networks/solana/trending_pools?page=${page}`
      : mode === 'new'
        ? `/networks/solana/new_pools?page=${page}`
        : `/networks/solana/pools?page=${page}`;

  const json = await fetchJsonCached<RawPoolsResponse>(`${cfg.baseUrl}${path}`, cfg.headers, ttl);
  return {
    source: cfg.source,
    pools: (json.data || []).map(normalizePool),
  };
}

export async function searchSolanaPools(
  env: EnvBindings,
  query: string
): Promise<{ source: DataSourceKind; pools: PoolSummary[] }> {
  const cfg = resolveCoinGeckoConfig(env);
  const encoded = encodeURIComponent(query.trim());
  const url = `${cfg.baseUrl}/search/pools?query=${encoded}&network=solana&page=1`;
  const json = await fetchJsonCached<RawPoolsResponse>(url, cfg.headers, 180);
  return {
    source: cfg.source,
    pools: (json.data || []).map(normalizePool),
  };
}

export async function fetchSolanaPoolDetail(
  env: EnvBindings,
  poolAddress: string
): Promise<{ source: DataSourceKind; pool: PoolSummary }> {
  const cfg = resolveCoinGeckoConfig(env);
  const url = `${cfg.baseUrl}/networks/solana/pools/${encodeURIComponent(poolAddress)}`;
  const json = await fetchJsonCached<RawSinglePoolResponse>(url, cfg.headers, 180);
  return {
    source: cfg.source,
    pool: normalizePool(json.data),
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
  const url = `${cfg.baseUrl}/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd`;
  const json = await fetchJsonCached<RawOhlcvResponse>(url, cfg.headers, ttl);
  const list = json.data?.attributes?.ohlcv_list || [];
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  return {
    source: cfg.source,
    candles: sorted,
  };
}
