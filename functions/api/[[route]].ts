import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { cors } from 'hono/cors';
import type {
  BacktestConfig,
  CohortId,
  HeroCohortResponse,
  LpSimConfig,
  WalletHoldingXray,
  WalletXrayResponse,
} from '../../src/types/quant';
import {
  fetchLaunchCohort,
  fetchLaunchpadLeaderboard,
  fetchMultiTokensOnchain,
  fetchPoolOhlcv,
  fetchSolanaPoolDetail,
  fetchSolanaPools,
  fetchTokenRiskInfo,
  resolveCoinGeckoConfig,
  searchSolanaPools,
  type EnvBindings,
} from '../lib/coingecko';
import {
  buildBacktestResult,
  classifyOutcome,
  runLpSimulation,
  simulatePoolTrade,
} from '../lib/quantEngine';

const SOL_MINT = 'So11111111111111111111111111111111111111112';

const app = new Hono<{ Bindings: EnvBindings }>().basePath('/api');

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Accept-Encoding', 'X-Action-Version', 'X-Blockchain-Ids'],
    exposeHeaders: ['X-Action-Version', 'X-Blockchain-Ids'],
  })
);

app.get('/health', (c) => {
  const cfg = resolveCoinGeckoConfig(c.env || {});
  return c.json({
    ok: true,
    service: 'graveyard-sol',
    dataSource: cfg.source,
    hasApiKey: Boolean((c.env?.COINGECKO_API_KEY || '').trim()),
    timestamp: new Date().toISOString(),
  });
});

/**
 * Real Solana launch cohort feed for the landing page Hero Survival Scanner
 * (eliminates decorative fake bars — 100% grounded in CoinGecko Onchain API).
 */
app.get('/hero-cohort', async (c) => {
  try {
    const { source, windowLabel, pools } = await fetchLaunchCohort(c.env || {}, 'launch_72h');
    const allMapped = pools.map((p) => {
      const status: 'SURVIVOR' | 'DECAYING' | 'DRAINED' =
        p.reserveUsd >= 15000 && p.volume24hUsd >= 500
          ? 'SURVIVOR'
          : p.reserveUsd >= 3000
            ? 'DECAYING'
            : 'DRAINED';
      return {
        address: p.address,
        symbol: p.baseTokenSymbol,
        dex: p.dex,
        reserveUsd: p.reserveUsd,
        volume24hUsd: p.volume24hUsd,
        ageHours: Math.round(p.ageHours || 72),
        status,
        gtUrl: p.gtUrl,
      };
    });

    const survivors = allMapped.filter((p) => p.status === 'SURVIVOR').slice(0, 14);
    const nonSurvivors = allMapped.filter((p) => p.status !== 'SURVIVOR').slice(0, 48 - survivors.length);
    const slice = [...survivors, ...nonSurvivors];

    const order = { SURVIVOR: 0, DECAYING: 1, DRAINED: 2 };
    slice.sort((a, b) => order[a.status] - order[b.status] || b.reserveUsd - a.reserveUsd);

    const survivorCount = slice.filter((p) => p.status === 'SURVIVOR').length;
    const drainedCount = slice.filter((p) => p.status === 'DRAINED').length;

    const payload: HeroCohortResponse = {
      dataSource: source,
      windowLabel,
      totalSampled: slice.length,
      survivorCount,
      drainedCount,
      survivalRatePct: slice.length > 0 ? Math.round((survivorCount / slice.length) * 1000) / 10 : 0,
      pools: slice,
    };

    return c.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load hero cohort';
    return c.json({ error: message }, 502);
  }
});

app.get('/pools', async (c) => {
  try {
    const modeParam = (c.req.query('mode') || 'mixed') as 'trending' | 'new' | 'top' | 'mixed';
    const q = (c.req.query('q') || '').trim();

    if (q.length >= 2) {
      const result = await searchSolanaPools(c.env || {}, q);
      return c.json(result);
    }

    const result = await fetchSolanaPools(c.env || {}, modeParam);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch Solana pools';
    return c.json({ error: message }, 502);
  }
});

app.post('/backtest', async (c) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as Partial<BacktestConfig>;
    const validCohorts: CohortId[] = ['launch_48h', 'launch_72h', 'launch_7d', 'graduated_dex'];
    const cohort: CohortId = validCohorts.includes(body.cohort as CohortId)
      ? (body.cohort as CohortId)
      : 'launch_72h';

    const config: BacktestConfig = {
      cohort,
      entryDelayHours: Math.max(0, Math.min(24, Number(body.entryDelayHours ?? 1))),
      minLiquidityUsd: Math.max(0, Number(body.minLiquidityUsd ?? 0)),
      takeProfitPct: Math.max(5, Math.min(1000, Number(body.takeProfitPct ?? 50))),
      stopLossPct: Math.max(5, Math.min(95, Number(body.stopLossPct ?? 30))),
      rugLiquidityFloorUsd: Math.max(500, Number(body.rugLiquidityFloorUsd ?? 10000)),
      maxHoldCandles: Math.max(4, Math.min(72, Number(body.maxHoldCandles ?? 24))),
      positionSizeUsd: Math.max(50, Number(body.positionSizeUsd ?? 1000)),
      timeframe: body.timeframe === 'minute' ? 'minute' : 'hour',
      maxTop10HolderPct:
        body.maxTop10HolderPct !== null && body.maxTop10HolderPct !== undefined && Number(body.maxTop10HolderPct) > 0
          ? Number(body.maxTop10HolderPct)
          : null,
      skipMintAuthority: Boolean(body.skipMintAuthority),
      skipFreezeAuthority: Boolean(body.skipFreezeAuthority),
      minGtScore:
        body.minGtScore !== null && body.minGtScore !== undefined && Number(body.minGtScore) > 0
          ? Number(body.minGtScore)
          : null,
    };

    const cfg = resolveCoinGeckoConfig(c.env || {});
    const { source, windowLabel, pools } = await fetchLaunchCohort(c.env || {}, config.cohort);

    const qualified = pools.filter((p) => p.reserveUsd >= config.minLiquidityUsd);
    // Stay strictly under Cloudflare's 50-subrequest budget per request:
    // 4 Megafilter calls + (18 pools * 2 calls [OHLCV + TokenInfo]) = 40 subrequests total.
    const maxSample = cfg.hasKey ? 18 : 6;
    const deadList = qualified.filter((p) => classifyOutcome(p, config.rugLiquidityFloorUsd) === 'DEAD');
    const survList = qualified.filter((p) => classifyOutcome(p, config.rugLiquidityFloorUsd) === 'SURVIVOR');

    const survTarget = Math.min(survList.length, Math.max(4, Math.floor(maxSample * 0.45)));
    const deadTarget = Math.min(deadList.length, maxSample - survTarget);
    const chosenDead = deadList.slice(0, deadTarget);
    const chosenSurv = survList.slice(0, survTarget);

    // Interleave survivors and dead pools so equity curve & sampling reflect mixed arrival order
    const sample = [];
    const maxLen = Math.max(chosenDead.length, chosenSurv.length);
    for (let k = 0; k < maxLen; k++) {
      if (k < chosenSurv.length) sample.push(chosenSurv[k]);
      if (k < chosenDead.length) sample.push(chosenDead[k]);
    }

    if (sample.length === 0) {
      return c.json(
        {
          error:
            'No Solana pools matched your minimum liquidity filter. Lower the minimum liquidity threshold and try again.',
        },
        400
      );
    }

    const aggregate = config.timeframe === 'minute' ? 15 : 1;
    // Fetch 100 hourly candles (4.16 days) in 1 single request so entry is launch-anchored without needing fallback calls
    const limit = config.timeframe === 'minute' ? 100 : 120;
    const batchSize = cfg.hasKey ? 6 : 2;

    const trades = [];
    for (let i = 0; i < sample.length; i += batchSize) {
      const batch = sample.slice(i, i + batchSize);
      const settled = await Promise.allSettled(
        batch.map(async (pool) => {
          const [ohlcvRes, riskInfo] = await Promise.all([
            fetchPoolOhlcv(c.env || {}, pool.address, config.timeframe, aggregate, limit).catch(
              () => ({ candles: [] })
            ),
            cfg.hasKey && pool.baseTokenAddress
              ? fetchTokenRiskInfo(c.env || {}, pool.baseTokenAddress)
              : Promise.resolve(null),
          ]);

          return simulatePoolTrade(pool, ohlcvRes.candles, config, riskInfo || undefined);
        })
      );

      for (const item of settled) {
        if (item.status === 'fulfilled' && item.value) {
          trades.push(item.value);
        }
      }
    }

    if (trades.length === 0) {
      return c.json(
        { error: 'Unable to retrieve historical OHLCV candles for the selected cohort right now.' },
        502
      );
    }

    const result = buildBacktestResult(source, windowLabel, pools.length, trades, config);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backtest execution failed';
    return c.json({ error: message }, 500);
  }
});

app.get('/launchpads', async (c) => {
  try {
    const result = await fetchLaunchpadLeaderboard(c.env || {});
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to compute launchpad leaderboard';
    return c.json({ error: message }, 502);
  }
});

interface RpcTokenAccountItem {
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: {
            uiAmount?: number | null;
            uiAmountString?: string;
          };
        };
      };
    };
  };
}

async function callSolanaRpc<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`Solana RPC HTTP ${res.status}`);
  }
  const json = (await res.json()) as { result?: T; error?: { message?: string } };
  if (json.error) {
    throw new Error(json.error.message || 'Solana RPC error');
  }
  return json.result as T;
}

async function callSolanaRpcWithFallback<T>(
  rpcUrls: string[],
  method: string,
  params: unknown[]
): Promise<T> {
  let lastError: Error = new Error('Solana RPC unavailable');
  for (const url of rpcUrls) {
    try {
      return await callSolanaRpc<T>(url, method, params);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError;
}

async function enrichWalletXray(
  env: EnvBindings,
  address: string,
  solBalance: number,
  mintBalances: Map<string, number>
): Promise<WalletXrayResponse> {
  const splMints = Array.from(mintBalances.keys()).slice(0, 28);
  const { source, tokens } = await fetchMultiTokensOnchain(env, [SOL_MINT, ...splMints]);

  const solMeta = tokens.get(SOL_MINT);
  const solPriceUsd = solMeta?.priceUsd || 0;
  const solValueUsd = Math.round(solBalance * solPriceUsd * 100) / 100;

  const holdings: WalletHoldingXray[] = [];
  let totalTokenValueUsd = 0;
  let healthyCount = 0;
  let atRiskCount = 0;
  let graveyardCount = 0;
  let riskyValueUsd = 0;

  for (const mint of splMints) {
    const amountUi = mintBalances.get(mint) || 0;
    const meta = tokens.get(mint);
    const priceUsd = meta?.priceUsd || 0;
    const valueUsd = Math.round(amountUi * priceUsd * 100) / 100;
    const totalReserveUsd = meta?.totalReserveUsd || 0;
    const volume24hUsd = meta?.volume24hUsd || 0;
    const topPoolAddress = meta?.topPoolAddress || null;

    let status: WalletHoldingXray['status'] = 'GRAVEYARD';
    if (totalReserveUsd >= 25000) {
      status = 'HEALTHY';
      healthyCount += 1;
    } else if (totalReserveUsd >= 3000) {
      status = 'AT_RISK';
      atRiskCount += 1;
      riskyValueUsd += valueUsd;
    } else {
      status = 'GRAVEYARD';
      graveyardCount += 1;
      riskyValueUsd += valueUsd;
    }

    totalTokenValueUsd += valueUsd;
    holdings.push({
      mint,
      symbol: meta?.symbol || `${mint.slice(0, 4)}…`,
      name: meta?.name || 'Unindexed SPL Token',
      imageUrl: meta?.imageUrl || null,
      amountUi,
      priceUsd,
      valueUsd,
      totalReserveUsd,
      volume24hUsd,
      status,
      topPoolAddress,
      gtUrl: topPoolAddress ? `https://www.geckoterminal.com/solana/pools/${topPoolAddress}` : null,
    });
  }

  holdings.sort((a, b) => b.valueUsd - a.valueUsd || b.totalReserveUsd - a.totalReserveUsd);

  const totalPortfolioUsd = Math.round((solValueUsd + totalTokenValueUsd) * 100) / 100;
  const graveyardExposurePct =
    totalPortfolioUsd > 0 ? Math.round((riskyValueUsd / totalPortfolioUsd) * 1000) / 10 : 0;

  const healthScore =
    atRiskCount === 0 && graveyardCount === 0
      ? 100
      : Math.round(
          Math.max(
            0,
            Math.min(100, 100 - graveyardCount * 9 - atRiskCount * 4 - graveyardExposurePct * 0.4)
          )
        );

  return {
    dataSource: source,
    fetchedAt: new Date().toISOString(),
    address,
    solBalance,
    solValueUsd,
    totalTokenValueUsd: Math.round(totalTokenValueUsd * 100) / 100,
    totalPortfolioUsd,
    healthScore,
    healthyCount,
    atRiskCount,
    graveyardCount,
    graveyardExposurePct,
    holdings,
  };
}

app.post('/wallet-xray', async (c) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as {
      address?: string;
      solBalance?: number;
      holdings?: Array<{ mint?: string; amountUi?: number }>;
    };

    const address = (body.address || '').trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      return c.json({ error: 'Enter a valid Solana wallet address (base58, 32–44 chars).' }, 400);
    }

    const solBalance = Math.max(0, Number(body.solBalance || 0));
    const mintBalances = new Map<string, number>();
    for (const h of body.holdings || []) {
      const mint = (h.mint || '').trim();
      const amt = Number(h.amountUi || 0);
      if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) && Number.isFinite(amt) && amt > 0) {
        mintBalances.set(mint, (mintBalances.get(mint) || 0) + amt);
      }
    }

    const payload = await enrichWalletXray(c.env || {}, address, solBalance, mintBalances);
    return c.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Wallet X-Ray enrichment failed';
    return c.json({ error: message }, 500);
  }
});

app.get('/wallet-xray', async (c) => {
  try {
    const address = (c.req.query('address') || '').trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
      return c.json({ error: 'Enter a valid Solana wallet address (base58, 32–44 chars).' }, 400);
    }

    // Primary discovery: Jupiter Ultra Balances API (returns SOL + all SPL & Token-2022 balances
    // cleanly in ~200ms without Cloudflare IP RPC throttling)
    try {
      const jupRes = await fetch(
        `https://lite-api.jup.ag/ultra/v1/balances/${encodeURIComponent(address)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (jupRes.ok) {
        const jupData = (await jupRes.json()) as Record<
          string,
          { amount?: string; uiAmount?: number; slot?: number; isFrozen?: boolean }
        >;
        const solBalance = Math.round(Number(jupData.SOL?.uiAmount || 0) * 10000) / 10000;
        const mintBalances = new Map<string, number>();
        for (const [mint, info] of Object.entries(jupData)) {
          if (mint === 'SOL') continue;
          const amt = Number(info?.uiAmount || 0);
          if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint) && Number.isFinite(amt) && amt > 0) {
            mintBalances.set(mint, amt);
          }
        }
        const payload = await enrichWalletXray(c.env || {}, address, solBalance, mintBalances);
        return c.json(payload);
      }
    } catch {
      // Fall through to Solana JSON-RPC fallback if Jupiter Ultra is temporarily unreachable
    }

    const envRpc = (c.env?.SOLANA_RPC_URL || '').trim();
    const defaultMainnet = 'https://api.mainnet-beta.solana.com';
    const rpcUrls = Array.from(
      new Set([
        ...(envRpc && envRpc !== defaultMainnet ? [envRpc] : []),
        'https://solana-rpc.publicnode.com',
        defaultMainnet,
      ])
    );

    const [balRes, splRes, token22Res] = await Promise.allSettled([
      callSolanaRpcWithFallback<{ value?: number }>(rpcUrls, 'getBalance', [address]),
      callSolanaRpcWithFallback<{ value?: RpcTokenAccountItem[] }>(
        rpcUrls,
        'getTokenAccountsByOwner',
        [
          address,
          { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
          { encoding: 'jsonParsed' },
        ]
      ),
      callSolanaRpcWithFallback<{ value?: RpcTokenAccountItem[] }>(
        rpcUrls,
        'getTokenAccountsByOwner',
        [
          address,
          { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' },
          { encoding: 'jsonParsed' },
        ]
      ),
    ]);

    if (
      balRes.status === 'rejected' &&
      splRes.status === 'rejected' &&
      token22Res.status === 'rejected'
    ) {
      return c.json(
        { error: 'Unable to fetch Solana wallet balances right now. Please retry in a moment.' },
        502
      );
    }

    const lamports = balRes.status === 'fulfilled' ? Number(balRes.value?.value || 0) : 0;
    const solBalance = Math.round((lamports / 1_000_000_000) * 10000) / 10000;

    const mintBalances = new Map<string, number>();
    const collectAccounts = (items: RpcTokenAccountItem[] | undefined) => {
      for (const item of items || []) {
        const info = item.account?.data?.parsed?.info;
        const mint = info?.mint;
        const amt = Number(info?.tokenAmount?.uiAmount ?? info?.tokenAmount?.uiAmountString ?? 0);
        if (mint && Number.isFinite(amt) && amt > 0) {
          mintBalances.set(mint, (mintBalances.get(mint) || 0) + amt);
        }
      }
    };

    if (splRes.status === 'fulfilled') collectAccounts(splRes.value?.value);
    if (token22Res.status === 'fulfilled') collectAccounts(token22Res.value?.value);

    const payload = await enrichWalletXray(c.env || {}, address, solBalance, mintBalances);
    return c.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Wallet X-Ray scan failed';
    return c.json({ error: message }, 500);
  }
});

app.post('/lp-simulate', async (c) => {
  try {
    const body = (await c.req.json().catch(() => ({}))) as Partial<LpSimConfig>;
    const poolAddress = (body.poolAddress || '').trim();
    if (!poolAddress) {
      return c.json({ error: 'Pool address is required.' }, 400);
    }

    const lookbackRaw = Number(body.lookbackDays ?? 7);
    const lookbackDays: 1 | 7 | 14 | 30 =
      lookbackRaw === 1 || lookbackRaw === 14 || lookbackRaw === 30 ? lookbackRaw : 7;

    const config: LpSimConfig = {
      poolAddress,
      depositUsd: Math.max(100, Number(body.depositUsd ?? 5000)),
      rangePct: Math.max(0, Math.min(90, Number(body.rangePct ?? 15))),
      lookbackDays,
      feeTierBps: Math.max(1, Math.min(500, Number(body.feeTierBps ?? 30))),
    };

    const timeframe = lookbackDays === 1 ? 'hour' : lookbackDays <= 14 ? 'hour' : 'day';
    const aggregate = lookbackDays === 1 ? 1 : lookbackDays === 7 ? 4 : lookbackDays === 14 ? 4 : 1;
    const limit = lookbackDays === 1 ? 24 : lookbackDays === 7 ? 42 : lookbackDays === 14 ? 84 : 30;

    const [{ source, pool }, { candles }] = await Promise.all([
      fetchSolanaPoolDetail(c.env || {}, poolAddress),
      fetchPoolOhlcv(c.env || {}, poolAddress, timeframe, aggregate, limit),
    ]);

    const result = runLpSimulation(source, pool, candles, config);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'LP simulation failed';
    return c.json({ error: message }, 500);
  }
});

app.get('/jupiter/quote', async (c) => {
  try {
    const inputMint = c.req.query('inputMint') || SOL_MINT;
    const outputMint = c.req.query('outputMint') || '';
    const amountLamports = c.req.query('amount') || '100000000';

    if (!outputMint) {
      return c.json({ error: 'outputMint is required.' }, 400);
    }

    const jupUrl = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(inputMint)}&outputMint=${encodeURIComponent(outputMint)}&amount=${encodeURIComponent(amountLamports)}&slippageBps=100`;
    const res = await fetch(jupUrl, { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return c.json({ error: `Jupiter quote failed (${res.status}): ${txt.slice(0, 120)}` }, 502);
    }

    const quote = (await res.json()) as Record<string, unknown>;
    const routePlan = Array.isArray(quote.routePlan) ? quote.routePlan : [];
    const routeLabels = routePlan
      .map((r: unknown) => {
        const info = (r as { swapInfo?: { label?: string } })?.swapInfo;
        return info?.label || 'Solana DEX';
      })
      .filter(Boolean);

    return c.json({
      inputMint,
      outputMint,
      inAmount: String(quote.inAmount || amountLamports),
      outAmount: String(quote.outAmount || '0'),
      priceImpactPct: String(quote.priceImpactPct || '0'),
      routeLabels: Array.from(new Set(routeLabels)),
      rawQuote: quote,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Jupiter quote error';
    return c.json({ error: message }, 500);
  }
});

app.post('/jupiter/swap', async (c) => {
  try {
    const body = (await c.req.json()) as {
      quoteResponse: Record<string, unknown>;
      userPublicKey: string;
    };
    if (!body.quoteResponse || !body.userPublicKey) {
      return c.json({ error: 'quoteResponse and userPublicKey are required.' }, 400);
    }

    const res = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse: body.quoteResponse,
        userPublicKey: body.userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return c.json({ error: `Jupiter swap build failed (${res.status}): ${txt.slice(0, 140)}` }, 502);
    }

    const swapData = await res.json();
    return c.json(swapData);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Jupiter swap error';
    return c.json({ error: message }, 500);
  }
});

// Solana Actions / Blinks spec endpoint with required CORS/Actions headers
app.get('/actions/swap', async (c) => {
  const token = (c.req.query('token') || SOL_MINT).trim();
  const symbol = (c.req.query('symbol') || 'SOL').trim();
  const pool = (c.req.query('pool') || '').trim();
  const origin = new URL(c.req.url).origin;

  c.header('X-Action-Version', '2.1.3');
  c.header('X-Blockchain-Ids', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');

  return c.json({
    type: 'action',
    icon: `${origin}/favicon.svg`,
    title: `Graveyard Verified | Swap into ${symbol}`,
    description: pool
      ? `Backtested on Graveyard using real CoinGecko Solana pool history (${pool.slice(0, 8)}...). Execute directly via Jupiter.`
      : `Survivorship-bias-free Solana quant terminal powered by CoinGecko Onchain API.`,
    label: `Buy ${symbol}`,
    links: {
      actions: [
        {
          label: `Buy 0.1 SOL of ${symbol}`,
          href: `${origin}/api/actions/swap?token=${encodeURIComponent(token)}&amount=0.1`,
        },
        {
          label: `Buy 0.5 SOL of ${symbol}`,
          href: `${origin}/api/actions/swap?token=${encodeURIComponent(token)}&amount=0.5`,
        },
        {
          label: `Buy Custom SOL`,
          href: `${origin}/api/actions/swap?token=${encodeURIComponent(token)}&amount={amount}`,
          parameters: [
            {
              name: 'amount',
              label: 'Amount in SOL',
              required: true,
            },
          ],
        },
      ],
    },
  });
});

app.post('/actions/swap', async (c) => {
  try {
    const token = (c.req.query('token') || '').trim();
    const amountSol = Math.max(0.001, Number(c.req.query('amount') || '0.1'));
    const body = (await c.req.json()) as { account?: string };

    if (!body.account || !token) {
      return c.json({ error: 'Solana account and target token mint are required.' }, 400);
    }

    const lamports = Math.floor(amountSol * 1_000_000_000);
    const quoteRes = await fetch(
      `https://lite-api.jup.ag/swap/v1/quote?inputMint=${SOL_MINT}&outputMint=${encodeURIComponent(token)}&amount=${lamports}&slippageBps=100`
    );
    if (!quoteRes.ok) {
      return c.json({ error: 'Unable to fetch Jupiter quote for this token.' }, 502);
    }
    const quoteResponse = await quoteRes.json();

    const swapRes = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: body.account,
        wrapAndUnwrapSol: true,
      }),
    });
    if (!swapRes.ok) {
      return c.json({ error: 'Unable to construct Jupiter swap transaction.' }, 502);
    }
    const swapJson = (await swapRes.json()) as { swapTransaction?: string };

    c.header('X-Action-Version', '2.1.3');
    c.header('X-Blockchain-Ids', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');

    return c.json({
      transaction: swapJson.swapTransaction,
      message: `Swapping ${amountSol} SOL via Jupiter from Graveyard`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Action execution failed';
    return c.json({ error: message }, 500);
  }
});

export const onRequest = handle(app);
