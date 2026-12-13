import type {
  CohortId,
  LaunchpadLeaderboardResponse,
  LaunchpadStats,
  OhlcvCandle,
  PoolStatus,
  PoolSummary,
  TokenRiskInfo,
} from '../../src/types/quant';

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
    throw new Error('CoinGecko API rate limit reached momentarily. Please wait a few seconds and retry.');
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

interface RawTokenInfoResponse {
  data?: {
    attributes?: {
      gt_score?: number | null;
      holders?: {
        count?: number | null;
        distribution_percentage?: {
          top_10?: string | number | null;
        };
      };
      mint_authority?: string | null;
      freeze_authority?: string | null;
      developer_holding_percentage?: string | number | null;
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
  if (reserveUsd < 5000 || volume24hUsd < 500 || (priceChange24h <= -70 && volume24hUsd < 2500)) {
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

/**
 * Fetch genuinely launch-anchored historical Solana cohorts via CoinGecko Pro Megafilter
 * (`pool_created_hour_min` / `pool_created_hour_max` + `sort=pool_created_at_desc`).
 * Samples both chronological launches (which include real drained/dead pools) AND
 * same-window active survivors so the Survivorship Bias Delta is grounded in real history.
 */
export async function fetchLaunchCohort(
  env: EnvBindings,
  cohort: CohortId
): Promise<{ source: DataSourceKind; windowLabel: string; pools: PoolSummary[] }> {
  const cfg = resolveCoinGeckoConfig(env);

  const windowSpec: Record<
    CohortId,
    { label: string; slices: Array<[number, number]>; dexes?: string }
  > = {
    launch_48h: {
      label: 'Pools launched 36h–72h ago (all Solana venues)',
      slices: [
        [36, 48],
        [48, 60],
        [60, 72],
      ],
    },
    launch_72h: {
      label: 'Pools launched 48h–120h ago (all Solana venues)',
      slices: [
        [48, 72],
        [72, 96],
        [96, 120],
      ],
    },
    launch_7d: {
      label: 'Pools launched 4d–7d ago (all Solana venues)',
      slices: [
        [96, 120],
        [120, 144],
        [144, 168],
      ],
    },
    graduated_dex: {
      label: 'Graduated DEX pools launched 48h–120h ago (PumpSwap, Raydium, Meteora, Orca)',
      slices: [
        [48, 72],
        [72, 96],
        [96, 120],
      ],
      dexes: 'pumpswap,raydium,raydium-clmm,meteora,meteora-damm-v2,orca',
    },
  };

  const spec = windowSpec[cohort] || windowSpec.launch_72h;

  // Fallback when running without Pro key (public GeckoTerminal doesn't expose /pools/megafilter)
  if (cfg.source !== 'coingecko-pro') {
    const fallback = await fetchSolanaPools(env, 'mixed');
    return {
      source: fallback.source,
      windowLabel: `${spec.label} (public feed fallback)`,
      pools: fallback.pools,
    };
  }

  const dexParam = spec.dexes ? `&dexes=${spec.dexes}` : '';
  const minH = spec.slices[0][0];
  const maxH = spec.slices[spec.slices.length - 1][1];

  // 1) Unbiased chronological slices (mostly dead/decayed + organic survivors)
  // 2) Same-window default trending sort (verified in probe to return active $24K-$2M survivors in exact window)
  const queries = [
    ...spec.slices.map(
      ([a, b]) =>
        `/pools/megafilter?networks=solana${dexParam}&pool_created_hour_min=${a}&pool_created_hour_max=${b}&sort=pool_created_at_desc&include=base_token&page=1`
    ),
    `/pools/megafilter?networks=solana${dexParam}&pool_created_hour_min=${minH}&pool_created_hour_max=${maxH}&include=base_token&page=1`,
  ];

  const settled = await Promise.allSettled(
    queries.map((q) => fetchJsonCached<RawPoolsResponse>(cfg, q, 300))
  );

  const tokenImages = new Map<string, string>();
  const rawList: RawPoolResource[] = [];
  let resolvedSource: DataSourceKind = cfg.source;

  for (const s of settled) {
    if (s.status === 'fulfilled') {
      resolvedSource = s.value.source;
      for (const [k, v] of buildTokenImageMap(s.value.data.included)) {
        tokenImages.set(k, v);
      }
      if (Array.isArray(s.value.data.data)) {
        rawList.push(...s.value.data.data);
      }
    }
  }

  const seen = new Set<string>();
  const pools: PoolSummary[] = [];
  for (const raw of rawList) {
    const p = normalizePool(raw, tokenImages);
    if (p.address && !seen.has(p.address)) {
      seen.add(p.address);
      pools.push(p);
    }
  }

  return { source: resolvedSource, windowLabel: spec.label, pools };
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
  limit: number,
  beforeTimestamp?: number
): Promise<{ source: DataSourceKind; candles: OhlcvCandle[] }> {
  const cfg = resolveCoinGeckoConfig(env);
  const ttl = cfg.hasKey ? 600 : 900;
  const beforeParam = beforeTimestamp ? `&before_timestamp=${Math.floor(beforeTimestamp)}` : '';
  const path = `/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}${beforeParam}&include_empty_intervals=true&currency=usd`;
  const res = await fetchJsonCached<RawOhlcvResponse>(cfg, path, ttl);
  const list = res.data.data?.attributes?.ohlcv_list || [];
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  return {
    source: res.source,
    candles: sorted,
  };
}

export async function fetchTokenRiskInfo(
  env: EnvBindings,
  tokenAddress: string
): Promise<TokenRiskInfo | null> {
  if (!tokenAddress) return null;
  const cfg = resolveCoinGeckoConfig(env);
  try {
    const path = `/networks/solana/tokens/${encodeURIComponent(tokenAddress)}/info`;
    const res = await fetchJsonCached<RawTokenInfoResponse>(cfg, path, 900);
    const attr = res.data.data?.attributes;
    if (!attr) return null;

    const top10Raw = attr.holders?.distribution_percentage?.top_10;
    const top10 = top10Raw !== undefined && top10Raw !== null ? Number(top10Raw) : null;
    const devRaw = attr.developer_holding_percentage;
    const dev = devRaw !== undefined && devRaw !== null ? Number(devRaw) : null;

    const parseAuth = (val?: string | null): boolean | null => {
      if (!val) return null;
      const v = val.toLowerCase();
      if (v === 'no' || v === 'false' || v === 'none') return false;
      if (v === 'yes' || v === 'true' || v.length > 10) return true;
      return null;
    };

    return {
      gtScore: typeof attr.gt_score === 'number' ? Math.round(attr.gt_score * 10) / 10 : null,
      holdersCount: typeof attr.holders?.count === 'number' ? attr.holders.count : null,
      top10HolderPct: top10 !== null && Number.isFinite(top10) ? Math.round(top10 * 10) / 10 : null,
      mintAuthority: parseAuth(attr.mint_authority),
      freezeAuthority: parseAuth(attr.freeze_authority),
      devHoldingPct: dev !== null && Number.isFinite(dev) ? Math.round(dev * 10) / 10 : null,
    };
  } catch {
    return null;
  }
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function summarizeLaunchpad(id: string, name: string, pools: PoolSummary[]): LaunchpadStats {
  const poolsSampled = pools.length;
  const survivors = pools.filter((p) => p.reserveUsd >= 10000 && p.volume24hUsd >= 500);
  const drained = pools.filter((p) => p.reserveUsd < 1000);
  const survivalRatePct =
    poolsSampled > 0 ? Math.round((survivors.length / poolsSampled) * 1000) / 10 : 0;
  const drainedRatePct =
    poolsSampled > 0 ? Math.round((drained.length / poolsSampled) * 1000) / 10 : 0;
  const medianLiquidityUsd = Math.round(median(pools.map((p) => p.reserveUsd)) * 100) / 100;
  const avgVolume24hUsd =
    poolsSampled > 0
      ? Math.round((pools.reduce((s, p) => s + p.volume24hUsd, 0) / poolsSampled) * 100) / 100
      : 0;

  const topPool = [...pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
  const topSurvivor = topPool
    ? {
        name: topPool.name,
        symbol: topPool.baseTokenSymbol,
        address: topPool.address,
        reserveUsd: topPool.reserveUsd,
        gtUrl: topPool.gtUrl,
        imageUrl: topPool.baseTokenImageUrl,
      }
    : null;

  return {
    id,
    name,
    poolsSampled,
    survivorsCount: survivors.length,
    drainedCount: drained.length,
    survivalRatePct,
    drainedRatePct,
    medianLiquidityUsd,
    avgVolume24hUsd,
    topSurvivor,
  };
}

export async function fetchLaunchpadLeaderboard(
  env: EnvBindings
): Promise<LaunchpadLeaderboardResponse> {
  const cfg = resolveCoinGeckoConfig(env);
  const venues: Array<{ id: string; name: string }> = [
    { id: 'pump-fun', name: 'Pump.fun' },
    { id: 'pumpswap', name: 'PumpSwap' },
    { id: 'meteora-dbc', name: 'Meteora DBC' },
    { id: 'raydium-launchlab', name: 'Raydium LaunchLab' },
  ];

  const windowLabel = 'Solana launches 48h–168h ago (7D cohort)';
  const outcomeRule = 'Survivor = reserve_in_usd >= $10,000 AND 24h volume >= $500';

  if (cfg.source !== 'coingecko-pro') {
    const fallback = await fetchSolanaPools(env, 'mixed');
    const grouped = new Map<string, PoolSummary[]>();
    for (const p of fallback.pools) {
      const key = p.dex || 'Solana DEX';
      const list = grouped.get(key) || [];
      list.push(p);
      grouped.set(key, list);
    }
    const launchpads = Array.from(grouped.entries())
      .map(([dexName, list]) => summarizeLaunchpad(dexName, dexName, list))
      .sort((a, b) => b.survivalRatePct - a.survivalRatePct);

    return {
      dataSource: fallback.source,
      fetchedAt: new Date().toISOString(),
      windowLabel: `${windowLabel} (public feed fallback)`,
      outcomeRule,
      launchpads,
    };
  }

  const settled = await Promise.allSettled(
    venues.map(async (v) => {
      const recentPath = `/pools/megafilter?networks=solana&dexes=${v.id}&pool_created_hour_min=48&pool_created_hour_max=168&sort=pool_created_at_desc&include=base_token&page=1`;
      const trendingPath = `/pools/megafilter?networks=solana&dexes=${v.id}&pool_created_hour_min=48&pool_created_hour_max=168&include=base_token&page=1`;

      const [recentRes, trendingRes] = await Promise.allSettled([
        fetchJsonCached<RawPoolsResponse>(cfg, recentPath, 600),
        fetchJsonCached<RawPoolsResponse>(cfg, trendingPath, 600),
      ]);

      const tokenImages = new Map<string, string>();
      const seen = new Set<string>();
      const pools: PoolSummary[] = [];
      let source: DataSourceKind = cfg.source;

      for (const r of [recentRes, trendingRes]) {
        if (r.status === 'fulfilled') {
          source = r.value.source;
          for (const [k, img] of buildTokenImageMap(r.value.data.included)) {
            tokenImages.set(k, img);
          }
          for (const raw of r.value.data.data || []) {
            const p = normalizePool(raw, tokenImages);
            if (p.address && !seen.has(p.address)) {
              seen.add(p.address);
              pools.push(p);
            }
          }
        }
      }

      return { venue: v, source, pools };
    })
  );

  let resolvedSource: DataSourceKind = cfg.source;
  const launchpads: LaunchpadStats[] = [];

  for (const item of settled) {
    if (item.status === 'fulfilled') {
      resolvedSource = item.value.source;
      launchpads.push(
        summarizeLaunchpad(item.value.venue.id, item.value.venue.name, item.value.pools)
      );
    }
  }

  launchpads.sort(
    (a, b) => b.survivalRatePct - a.survivalRatePct || b.medianLiquidityUsd - a.medianLiquidityUsd
  );

  return {
    dataSource: resolvedSource,
    fetchedAt: new Date().toISOString(),
    windowLabel,
    outcomeRule,
    launchpads,
  };
}

interface RawMultiTokenResource {
  id: string;
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    image_url?: string | null;
    price_usd?: string | null;
    total_reserve_in_usd?: string | null;
    volume_usd?: { h24?: string | null };
  };
  relationships?: {
    top_pools?: { data?: Array<{ id?: string }> };
  };
}

interface RawMultiTokensResponse {
  data?: RawMultiTokenResource[];
}

export interface MultiTokenOnchainInfo {
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number;
  totalReserveUsd: number;
  volume24hUsd: number;
  topPoolAddress: string | null;
}

export async function fetchMultiTokensOnchain(
  env: EnvBindings,
  mints: string[]
): Promise<{ source: DataSourceKind; tokens: Map<string, MultiTokenOnchainInfo> }> {
  const cfg = resolveCoinGeckoConfig(env);
  const tokens = new Map<string, MultiTokenOnchainInfo>();
  const unique = Array.from(new Set(mints.map((m) => m.trim()).filter(Boolean))).slice(0, 30);

  if (unique.length === 0) {
    return { source: cfg.source, tokens };
  }

  const encoded = unique.map((m) => encodeURIComponent(m)).join(',');
  const path = `/networks/solana/tokens/multi/${encoded}`;
  const res = await fetchJsonCached<RawMultiTokensResponse>(cfg, path, 180);

  for (const item of res.data.data || []) {
    const attr = item.attributes || {};
    const addr = attr.address || parseAddressFromRelId(item.id);
    if (!addr) continue;

    const topPoolRel = item.relationships?.top_pools?.data?.[0]?.id;
    const topPoolAddress = topPoolRel ? parseAddressFromRelId(topPoolRel) : null;
    const rawImg = attr.image_url;
    const imageUrl =
      rawImg && typeof rawImg === 'string' && rawImg.startsWith('http') && !rawImg.includes('missing.png')
        ? rawImg
        : null;

    tokens.set(addr, {
      symbol: attr.symbol || 'SPL',
      name: attr.name || attr.symbol || 'Unknown Token',
      imageUrl,
      priceUsd: Number(attr.price_usd || 0) || 0,
      totalReserveUsd: Number(attr.total_reserve_in_usd || 0) || 0,
      volume24hUsd: Number(attr.volume_usd?.h24 || 0) || 0,
      topPoolAddress,
    });
  }

  return { source: res.source, tokens };
}
