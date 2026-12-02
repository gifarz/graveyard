import { Hono } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { cors } from 'hono/cors';
import type { BacktestConfig, LpSimConfig } from '../../src/types/quant';
import {
  fetchPoolOhlcv,
  fetchSolanaPoolDetail,
  fetchSolanaPools,
  resolveCoinGeckoConfig,
  searchSolanaPools,
  type EnvBindings,
} from '../lib/coingecko';
import { buildBacktestResult, runLpSimulation, simulatePoolTrade } from '../lib/quantEngine';

const SOL_MINT = 'So11111111111111111111111111111111111111112';

const app = new Hono<{ Bindings: EnvBindings }>().basePath('/api');

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Accept-Encoding'],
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
    const config: BacktestConfig = {
      cohort: body.cohort || 'mixed',
      minLiquidityUsd: Math.max(0, Number(body.minLiquidityUsd ?? 1000)),
      takeProfitPct: Math.max(5, Math.min(1000, Number(body.takeProfitPct ?? 45))),
      stopLossPct: Math.max(5, Math.min(95, Number(body.stopLossPct ?? 25))),
      rugLiquidityFloorUsd: Math.max(500, Number(body.rugLiquidityFloorUsd ?? 8000)),
      maxHoldCandles: Math.max(4, Math.min(72, Number(body.maxHoldCandles ?? 24))),
      positionSizeUsd: Math.max(50, Number(body.positionSizeUsd ?? 1000)),
      timeframe: body.timeframe === 'minute' ? 'minute' : 'hour',
    };

    const fetchMode =
      config.cohort === 'new_launches'
        ? 'new'
        : config.cohort === 'trending'
          ? 'trending'
          : 'mixed';

    const { source, pools } = await fetchSolanaPools(c.env || {}, fetchMode);

    // Filter by minLiquidityUsd and keep a balanced sample of active + dying/dead pools (max 10 pools per run to respect rate limits)
    const qualified = pools.filter((p) => p.reserveUsd >= config.minLiquidityUsd);
    const deadOrDying = qualified.filter((p) => p.status !== 'active').slice(0, 5);
    const active = qualified.filter((p) => p.status === 'active').slice(0, 10 - deadOrDying.length);
    const sample = [...active, ...deadOrDying].slice(0, 10);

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
    const limit = Math.min(100, config.maxHoldCandles + 6);

    // Fetch real OHLCV candles in small batches of 4 to stay fast and respectful of upstream rate limits
    const trades = [];
    for (let i = 0; i < sample.length; i += 4) {
      const batch = sample.slice(i, i + 4);
      const settled = await Promise.allSettled(
        batch.map(async (pool) => {
          const { candles } = await fetchPoolOhlcv(
            c.env || {},
            pool.address,
            config.timeframe,
            aggregate,
            limit
          );
          return simulatePoolTrade(pool, candles, config);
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

    const result = buildBacktestResult(source, pools.length, trades, config);
    return c.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Backtest execution failed';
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

// Jupiter v6 Quote proxy for 1-click swap execution inside Graveyard
app.get('/jupiter/quote', async (c) => {
  try {
    const inputMint = c.req.query('inputMint') || SOL_MINT;
    const outputMint = c.req.query('outputMint') || '';
    const amountLamports = c.req.query('amount') || '100000000'; // default 0.1 SOL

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

// Solana Actions / Blinks spec endpoint so backtested tokens & LP pools can be shared on X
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
