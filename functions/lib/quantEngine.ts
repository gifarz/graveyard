import type {
  BacktestConfig,
  BacktestResult,
  BacktestTrade,
  EquityPoint,
  ExitReason,
  FactorAnalysis,
  FactorBucket,
  LpSimConfig,
  LpSimPoint,
  LpSimResult,
  OhlcvCandle,
  PerformanceSummary,
  PoolSummary,
  RangeComparisonRow,
  TokenRiskInfo,
} from '../../src/types/quant';
import type { DataSourceKind } from './coingecko';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Venue swap fee (one-way, %) for realistic Solana DEX execution modeling.
 */
function getVenueFeePct(dex: string): number {
  const d = dex.toLowerCase();
  if (d.includes('pump fun') || d.includes('pump-fun')) return 1.0;
  if (d.includes('meteora')) return 0.3;
  if (d.includes('orca')) return 0.3;
  return 0.25; // pumpswap, raydium, etc.
}

/**
 * Constant-product AMM price impact estimate: size / (reserve / 2), capped at 45%.
 */
function estimatePriceImpactPct(positionSizeUsd: number, reserveUsd: number): number {
  const halfReserve = Math.max(reserveUsd / 2, 150);
  return Math.min(45, (positionSizeUsd / (halfReserve + positionSizeUsd)) * 100);
}

/**
 * Explicit outcome definition (documented in UI & Methodology):
 * Survivor = current pool reserve >= rugLiquidityFloorUsd AND 24h trading volume >= $500.
 */
export function classifyOutcome(pool: PoolSummary, rugLiquidityFloorUsd: number): 'SURVIVOR' | 'DEAD' {
  if (pool.reserveUsd >= rugLiquidityFloorUsd && pool.volume24hUsd >= 500) {
    return 'SURVIVOR';
  }
  return 'DEAD';
}

export function passesRiskFilters(risk: TokenRiskInfo | undefined, config: BacktestConfig): boolean {
  if (!risk) return true;
  if (
    config.maxTop10HolderPct !== null &&
    risk.top10HolderPct !== null &&
    risk.top10HolderPct > config.maxTop10HolderPct
  ) {
    return false;
  }
  if (config.skipMintAuthority && risk.mintAuthority === true) {
    return false;
  }
  if (config.skipFreezeAuthority && risk.freezeAuthority === true) {
    return false;
  }
  if (config.minGtScore !== null && risk.gtScore !== null && risk.gtScore < config.minGtScore) {
    return false;
  }
  return true;
}

function summarizePerformance(trades: BacktestTrade[], positionSizeUsd: number): PerformanceSummary {
  if (trades.length === 0) {
    return {
      tradesCount: 0,
      winRatePct: 0,
      totalPnlUsd: 0,
      totalReturnPct: 0,
      grossReturnPct: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgReturnPct: 0,
    };
  }

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalPnlUsd = 0;
  let sumNetPct = 0;
  let sumGrossPct = 0;

  const startingCapital = positionSizeUsd * Math.max(trades.length, 1);
  let equity = startingCapital;
  let peak = startingCapital;
  let maxDd = 0;

  for (const t of trades) {
    if (t.pnlUsd > 0) {
      wins += 1;
      grossProfit += t.pnlUsd;
    } else {
      grossLoss += Math.abs(t.pnlUsd);
    }
    totalPnlUsd += t.pnlUsd;
    sumNetPct += t.pnlPct;
    sumGrossPct += t.grossPnlPct;

    equity += t.pnlUsd;
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }

  const profitFactor =
    grossLoss > 0 ? round2(grossProfit / grossLoss) : grossProfit > 0 ? 99.99 : 0;

  return {
    tradesCount: trades.length,
    winRatePct: round2((wins / trades.length) * 100),
    totalPnlUsd: round2(totalPnlUsd),
    totalReturnPct: round2((totalPnlUsd / startingCapital) * 100),
    grossReturnPct: round2(sumGrossPct / trades.length),
    profitFactor,
    maxDrawdownPct: round2(maxDd),
    avgReturnPct: round2(sumNetPct / trades.length),
  };
}

/**
 * Launch-anchored trade simulator with real constant-product execution costs,
 * venue fees, and conservative intrabar exit ordering (Rug -> Stop Loss -> Take Profit).
 */
export function simulatePoolTrade(
  pool: PoolSummary,
  candles: OhlcvCandle[],
  config: BacktestConfig,
  risk?: TokenRiskInfo
): BacktestTrade | null {
  const outcome = classifyOutcome(pool, config.rugLiquidityFloorUsd);

  // Instant-rug pools that drained inside their launch hour often have 0-1 hourly candles.
  // Silently dropping them would re-introduce survivorship bias, so record them honestly as RUG_LIQUIDITY.
  if (candles.length < 2) {
    if (outcome !== 'DEAD') return null;
    const refCandle = candles[0];
    const entryPrice = refCandle ? (refCandle[1] > 0 ? refCandle[1] : refCandle[4]) : Math.max(pool.priceUsd, 0.000001);
    const exitPrice = refCandle && refCandle[3] > 0 ? refCandle[3] : Math.min(pool.priceUsd, entryPrice * 0.12);
    const grossPnlPct = entryPrice > 0 ? round2(((exitPrice - entryPrice) / entryPrice) * 100) : -85;
    const venueFee = getVenueFeePct(pool.dex) * 2;
    const exitImpact = estimatePriceImpactPct(config.positionSizeUsd, Math.max(pool.reserveUsd, 150));
    const totalCostPct = round2(Math.min(85, venueFee + exitImpact + 18));
    const netPnlPct = round2(Math.max(-99, grossPnlPct - totalCostPct));
    const ts = refCandle ? refCandle[0] : Math.floor((Date.parse(pool.poolCreatedAt || '') || Date.now()) / 1000);
    return {
      poolAddress: pool.address,
      poolName: pool.name,
      dex: pool.dex,
      baseTokenSymbol: pool.baseTokenSymbol,
      baseTokenAddress: pool.baseTokenAddress,
      baseTokenImageUrl: pool.baseTokenImageUrl,
      poolStatus: pool.status,
      outcome: 'DEAD',
      poolCreatedAt: pool.poolCreatedAt,
      entryTimestamp: ts,
      exitTimestamp: ts + 3600,
      entryPrice,
      exitPrice,
      grossPnlPct,
      pnlPct: netPnlPct,
      pnlUsd: round2((config.positionSizeUsd * netPnlPct) / 100),
      executionCostPct: totalCostPct,
      exitReason: 'RUG_LIQUIDITY',
      maxDrawdownPct: round2(Math.min(99, Math.abs(Math.min(0, grossPnlPct)))),
      reserveUsd: pool.reserveUsd,
      volume24hUsd: pool.volume24hUsd,
      candlesAnalyzed: Math.max(1, candles.length),
      pricePath: [entryPrice, exitPrice],
      gtUrl: pool.gtUrl,
      risk,
    };
  }

  // Anchor entry to launch + entryDelayHours when pool_created_at is available
  let entryIdx = 0;
  if (pool.poolCreatedAt) {
    const createdSec = Math.floor(Date.parse(pool.poolCreatedAt) / 1000);
    if (Number.isFinite(createdSec)) {
      const targetEntrySec = createdSec + config.entryDelayHours * 3600;
      const foundIdx = candles.findIndex((c) => c[0] >= targetEntrySec);
      if (foundIdx >= 0 && foundIdx < candles.length - 1) {
        entryIdx = foundIdx;
      }
    }
  }

  const entryCandle = candles[entryIdx];
  const entryPrice = entryCandle[1] > 0 ? entryCandle[1] : entryCandle[4];
  if (entryPrice <= 0) return null;

  const tpPrice = entryPrice * (1 + config.takeProfitPct / 100);
  const slPrice = entryPrice * (1 - config.stopLossPct / 100);
  const rugPrice = entryPrice * 0.15; // 85% collapse floor

  let exitPrice = candles[candles.length - 1][4];
  let exitTimestamp = candles[candles.length - 1][0];
  let exitReason: ExitReason = 'TIME_EXIT';
  let worstLow = entryPrice;
  let analyzed = 1;
  const pricePath: number[] = [entryPrice];

  const maxIdx = Math.min(candles.length - 1, entryIdx + config.maxHoldCandles);

  for (let i = entryIdx + 1; i <= maxIdx; i++) {
    const [ts, , high, low, close] = candles[i];
    analyzed = i - entryIdx + 1;
    if (low > 0 && low < worstLow) worstLow = low;

    // Conservative execution order: Rug -> Stop Loss -> Take Profit
    if (low <= rugPrice) {
      exitPrice = Math.max(low, entryPrice * 0.05);
      exitTimestamp = ts;
      exitReason = 'RUG_LIQUIDITY';
      pricePath.push(exitPrice);
      break;
    }

    if (low <= slPrice) {
      exitPrice = slPrice;
      exitTimestamp = ts;
      exitReason = 'STOP_LOSS';
      pricePath.push(exitPrice);
      break;
    }

    if (high >= tpPrice) {
      exitPrice = tpPrice;
      exitTimestamp = ts;
      exitReason = 'TAKE_PROFIT';
      pricePath.push(exitPrice);
      break;
    }

    exitPrice = close;
    exitTimestamp = ts;
    pricePath.push(close > 0 ? close : entryPrice);
  }

  // If the pool drained below the rug liquidity floor by end of window without hitting TP,
  // realistic exit suffers severe illiquidity haircut
  if (outcome === 'DEAD' && exitReason === 'TIME_EXIT') {
    exitReason = 'RUG_LIQUIDITY';
  }

  const grossPnlPct = round2(((exitPrice - entryPrice) / entryPrice) * 100);

  // Realistic execution cost: round-trip venue fee + entry/exit price impact + exit slippage
  const venueRoundTripFeePct = getVenueFeePct(pool.dex) * 2;
  const effectiveEntryReserve = Math.max(pool.reserveUsd, config.minLiquidityUsd, 5000);
  const entryImpactPct = estimatePriceImpactPct(config.positionSizeUsd, effectiveEntryReserve);
  const exitImpactPct =
    outcome === 'DEAD'
      ? Math.min(45, estimatePriceImpactPct(config.positionSizeUsd, Math.max(pool.reserveUsd, 250)))
      : entryImpactPct;
  const exitSlippagePct =
    exitReason === 'RUG_LIQUIDITY' ? 18 : exitReason === 'STOP_LOSS' ? 3.5 : 0.5;

  const totalCostPct = round2(
    Math.min(85, venueRoundTripFeePct + entryImpactPct + exitImpactPct + exitSlippagePct)
  );
  const netPnlPct = round2(Math.max(-99, grossPnlPct - totalCostPct));
  const pnlUsd = round2((config.positionSizeUsd * netPnlPct) / 100);
  const maxDrawdownPct = round2(Math.max(0, ((entryPrice - worstLow) / entryPrice) * 100));

  return {
    poolAddress: pool.address,
    poolName: pool.name,
    dex: pool.dex,
    baseTokenSymbol: pool.baseTokenSymbol,
    baseTokenAddress: pool.baseTokenAddress,
    baseTokenImageUrl: pool.baseTokenImageUrl,
    poolStatus: pool.status,
    outcome,
    poolCreatedAt: pool.poolCreatedAt,
    entryTimestamp: entryCandle[0],
    exitTimestamp,
    entryPrice,
    exitPrice,
    grossPnlPct,
    pnlPct: netPnlPct,
    pnlUsd,
    executionCostPct: totalCostPct,
    exitReason,
    maxDrawdownPct,
    reserveUsd: pool.reserveUsd,
    volume24hUsd: pool.volume24hUsd,
    candlesAnalyzed: analyzed,
    pricePath: pricePath.slice(0, 32),
    gtUrl: pool.gtUrl,
    risk,
  };
}

function buildFactorBuckets(
  trades: BacktestTrade[],
  classifier: (t: BacktestTrade) => string
): FactorBucket[] {
  const groups = new Map<string, BacktestTrade[]>();
  for (const t of trades) {
    const key = classifier(t);
    const arr = groups.get(key) || [];
    arr.push(t);
    groups.set(key, arr);
  }

  return Array.from(groups.entries())
    .map(([label, list]) => {
      const total = list.length;
      const deadCount = list.filter((t) => t.outcome === 'DEAD').length;
      const wins = list.filter((t) => t.pnlPct > 0).length;
      const avgNet = list.reduce((s, t) => s + t.pnlPct, 0) / Math.max(1, total);
      return {
        label,
        total,
        deadCount,
        deathRatePct: round2((deadCount / Math.max(1, total)) * 100),
        winRatePct: round2((wins / Math.max(1, total)) * 100),
        avgNetReturnPct: round2(avgNet),
      };
    })
    .sort((a, b) => b.total - a.total);
}

/**
 * Deterministic seeded bootstrap (400 resamples) for a 95% confidence interval
 * on the Survivorship Bias Delta (Survivors Avg Return - All-Cohort Avg Return).
 */
function computeDeltaConfidenceInterval(trades: BacktestTrade[]): [number, number] {
  if (trades.length < 4) return [0, 0];

  let seed = 1337 + trades.length * 31;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const deltas: number[] = [];
  const N = trades.length;

  for (let b = 0; b < 400; b++) {
    let allSum = 0;
    let survSum = 0;
    let survCount = 0;
    for (let i = 0; i < N; i++) {
      const pick = trades[Math.floor(nextRand() * N)];
      allSum += pick.pnlPct;
      if (pick.outcome === 'SURVIVOR') {
        survSum += pick.pnlPct;
        survCount += 1;
      }
    }
    const allAvg = allSum / N;
    const survAvg = survCount > 0 ? survSum / survCount : allAvg;
    deltas.push(survAvg - allAvg);
  }

  deltas.sort((a, b) => a - b);
  return [round2(deltas[Math.floor(deltas.length * 0.025)]), round2(deltas[Math.floor(deltas.length * 0.975)])];
}

export function buildBacktestResult(
  dataSource: DataSourceKind,
  cohortWindowLabel: string,
  poolsScanned: number,
  allTrades: BacktestTrade[],
  config: BacktestConfig
): BacktestResult {
  // Apply optional pre-trade risk filters while preserving unfiltered cohort for factor comparison
  const filteredTrades: BacktestTrade[] = [];
  let filteredOutCount = 0;

  for (const t of allTrades) {
    const ok = passesRiskFilters(t.risk, config);
    t.filteredByRisk = !ok;
    if (ok) {
      filteredTrades.push(t);
    } else {
      filteredOutCount += 1;
    }
  }

  const activeTrades = filteredTrades.length > 0 ? filteredTrades : allTrades;
  const survivorTrades = activeTrades.filter((t) => t.outcome === 'SURVIVOR');
  const deadCount = activeTrades.filter((t) => t.outcome === 'DEAD').length;

  const graveyardReality = summarizePerformance(activeTrades, config.positionSizeUsd);
  const survivorsOnly = summarizePerformance(
    survivorTrades.length > 0 ? survivorTrades : activeTrades,
    config.positionSizeUsd
  );

  const survivorshipBiasDeltaPct = round2(
    survivorsOnly.totalReturnPct - graveyardReality.totalReturnPct
  );
  const [deltaCiLowPct, deltaCiHighPct] = computeDeltaConfidenceInterval(activeTrades);

  const avgExecutionCostPct =
    activeTrades.length > 0
      ? round2(activeTrades.reduce((s, t) => s + t.executionCostPct, 0) / activeTrades.length)
      : 0;

  // Build normalized equity curve (base $10,000)
  const baseEquity = 10000;
  const equityCurve: EquityPoint[] = [
    { step: 0, label: 'Start', realityEquity: baseEquity, survivorEquity: baseEquity },
  ];

  let realityEq = baseEquity;
  let survivorEq = baseEquity;
  const weight = activeTrades.length > 0 ? 1 / activeTrades.length : 1;
  const survWeight = survivorTrades.length > 0 ? 1 / survivorTrades.length : weight;

  activeTrades.forEach((t, idx) => {
    realityEq += baseEquity * weight * (t.pnlPct / 100);
    if (t.outcome === 'SURVIVOR') {
      survivorEq += baseEquity * survWeight * (t.pnlPct / 100);
    }
    equityCurve.push({
      step: idx + 1,
      label: t.baseTokenSymbol,
      realityEquity: round2(realityEq),
      survivorEquity: round2(survivorEq),
    });
  });

  // Factor Analysis ("What predicted death?") computed across the full scanned cohort
  const unfilteredPerf = summarizePerformance(allTrades, config.positionSizeUsd);
  const factorAnalysis: FactorAnalysis = {
    tokensEnriched: allTrades.filter((t) => Boolean(t.risk)).length,
    byDex: buildFactorBuckets(allTrades, (t) => {
      const d = t.dex.toLowerCase();
      if (d.includes('pump fun')) return 'Pump.fun';
      if (d.includes('pumpswap')) return 'PumpSwap';
      if (d.includes('meteora')) return 'Meteora';
      if (d.includes('raydium')) return 'Raydium';
      if (d.includes('orca')) return 'Orca';
      return 'Other DEX';
    }),
    byLiquidity: buildFactorBuckets(allTrades, (t) => {
      if (t.reserveUsd < 5000) return '< $5K';
      if (t.reserveUsd < 25000) return '$5K – $25K';
      if (t.reserveUsd < 100000) return '$25K – $100K';
      return '> $100K';
    }),
    byTop10Holders: buildFactorBuckets(allTrades, (t) => {
      const p = t.risk?.top10HolderPct;
      if (p === null || p === undefined) return 'Unknown';
      if (p < 30) return '< 30% Top 10';
      if (p <= 50) return '30% – 50% Top 10';
      return '> 50% Top 10';
    }),
    byAuthority: buildFactorBuckets(allTrades, (t) => {
      if (!t.risk || (t.risk.mintAuthority === null && t.risk.freezeAuthority === null)) {
        return 'Unknown';
      }
      if (t.risk.mintAuthority === true || t.risk.freezeAuthority === true) {
        return 'Mint / Freeze Active';
      }
      return 'Authorities Renounced';
    }),
    filterImpact: {
      unfilteredReturnPct: unfilteredPerf.totalReturnPct,
      filteredReturnPct: graveyardReality.totalReturnPct,
      poolsFilteredOut: filteredOutCount,
      edgeGainedPct: round2(graveyardReality.totalReturnPct - unfilteredPerf.totalReturnPct),
    },
  };

  return {
    dataSource,
    fetchedAt: new Date().toISOString(),
    cohortWindowLabel,
    outcomeRule: `Survivor = current liquidity >= $${config.rugLiquidityFloorUsd.toLocaleString()} AND 24h volume >= $500`,
    poolsScanned,
    poolsQualified: activeTrades.length,
    poolsFilteredByRisk: filteredOutCount,
    deadOrDyingPoolsIncluded: deadCount,
    avgExecutionCostPct,
    survivorsOnly,
    graveyardReality,
    survivorshipBiasDeltaPct,
    deltaCiLowPct,
    deltaCiHighPct,
    equityCurve,
    factorAnalysis,
    trades: activeTrades,
  };
}

/**
 * Internal single-range LP evaluator (reused across all 5 widths for Optimal Range Matrix
 * with zero additional API calls).
 */
function evaluateSingleLpRange(
  pool: PoolSummary,
  candles: OhlcvCandle[],
  config: LpSimConfig,
  rangePctOverride: number
) {
  const initialPrice = candles[0][4] > 0 ? candles[0][4] : candles[0][1];
  const isFullRange = rangePctOverride <= 0;
  const lowerBound = isFullRange
    ? initialPrice * 0.0001
    : initialPrice * (1 - rangePctOverride / 100);
  const upperBound = isFullRange
    ? initialPrice * 10000
    : initialPrice * (1 + rangePctOverride / 100);

  const sqrtP0 = Math.sqrt(initialPrice);
  const sqrtPa = Math.sqrt(lowerBound);
  const sqrtPb = Math.sqrt(upperBound);

  const denom = (sqrtP0 - sqrtPa) + initialPrice * (1 / sqrtP0 - 1 / sqrtPb);
  const liquidityL = denom > 0 ? config.depositUsd / denom : 0;

  const hodlBaseTokens = liquidityL * (1 / sqrtP0 - 1 / sqrtPb);
  const hodlQuoteUsd = liquidityL * (sqrtP0 - sqrtPa);

  const rawMultiplier = isFullRange ? 1 : 1 / Math.max(0.05, 1 - Math.sqrt(lowerBound / upperBound));
  const concentrationMultiplier = round2(Math.min(12, Math.max(1, rawMultiplier)));

  const feeRate = config.feeTierBps / 10000;
  const effectiveReserveUsd = Math.max(pool.reserveUsd, config.depositUsd * 4, 10000);
  const poolShare = Math.min(0.25, config.depositUsd / (effectiveReserveUsd + config.depositUsd));

  let cumulativeFeesUsd = 0;
  let inRangeCount = 0;
  const series: LpSimPoint[] = [];

  for (let i = 0; i < candles.length; i++) {
    const [ts, , , , close, volumeUsd] = candles[i];
    const price = close > 0 ? close : initialPrice;
    const sqrtP = Math.sqrt(price);
    const inRange = price >= lowerBound && price <= upperBound;

    if (inRange) {
      inRangeCount += 1;
      const candleFees = Math.max(0, volumeUsd) * feeRate * poolShare * concentrationMultiplier;
      cumulativeFeesUsd += candleFees;
    }

    let lpTokenValueUsd = 0;
    if (price <= lowerBound) {
      const baseAmount = liquidityL * (1 / sqrtPa - 1 / sqrtPb);
      lpTokenValueUsd = baseAmount * price;
    } else if (price >= upperBound) {
      lpTokenValueUsd = liquidityL * (sqrtPb - sqrtPa);
    } else {
      const baseAmount = liquidityL * (1 / sqrtP - 1 / sqrtPb);
      const quoteAmount = liquidityL * (sqrtP - sqrtPa);
      lpTokenValueUsd = baseAmount * price + quoteAmount;
    }

    const hodlValueUsd = hodlBaseTokens * price + hodlQuoteUsd;
    const ilPct =
      hodlValueUsd > 0 ? ((lpTokenValueUsd - hodlValueUsd) / hodlValueUsd) * 100 : 0;

    const d = new Date(ts * 1000);
    const dateLabel =
      config.lookbackDays <= 1
        ? `${String(d.getUTCHours()).padStart(2, '0')}:00`
        : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;

    series.push({
      timestamp: ts,
      dateLabel,
      price,
      inRange,
      lpValueUsd: round2(lpTokenValueUsd + cumulativeFeesUsd),
      hodlValueUsd: round2(hodlValueUsd),
      cumulativeFeesUsd: round2(cumulativeFeesUsd),
      ilPct: round2(ilPct),
    });
  }

  const last = series[series.length - 1];
  const finalPrice = last.price;
  const timeInRangePct = round2((inRangeCount / candles.length) * 100);
  const elapsedDays = Math.max(
    0.25,
    (candles[candles.length - 1][0] - candles[0][0]) / (60 * 60 * 24)
  );
  const estimatedAprPct = round2(
    ((cumulativeFeesUsd / config.depositUsd) * (365 / elapsedDays)) * 100
  );
  const lpValueWithoutFees = last.lpValueUsd - cumulativeFeesUsd;
  const impermanentLossUsd = round2(lpValueWithoutFees - last.hodlValueUsd);
  const impermanentLossPct = last.ilPct;
  const netVsHodlUsd = round2(last.lpValueUsd - last.hodlValueUsd);
  const netVsHodlPct = round2(
    last.hodlValueUsd > 0 ? (netVsHodlUsd / last.hodlValueUsd) * 100 : 0
  );
  const annualizedIlDrag =
    (Math.abs(Math.min(0, impermanentLossUsd)) / config.depositUsd) * (365 / elapsedDays) * 100;

  return {
    initialPrice,
    finalPrice,
    lowerBound,
    upperBound,
    concentrationMultiplier,
    timeInRangePct,
    totalFeesUsd: round2(cumulativeFeesUsd),
    estimatedAprPct,
    impermanentLossUsd,
    impermanentLossPct,
    finalLpValueUsd: last.lpValueUsd,
    finalHodlValueUsd: last.hodlValueUsd,
    netVsHodlUsd,
    netVsHodlPct,
    breakEvenFeeAprPct: round2(annualizedIlDrag),
    series,
  };
}

/**
 * Concentrated / Full-Range LP Position Simulator + 5-Width Optimal Range Matrix
 */
export function runLpSimulation(
  dataSource: DataSourceKind,
  pool: PoolSummary,
  candles: OhlcvCandle[],
  config: LpSimConfig
): LpSimResult {
  if (candles.length < 2) {
    throw new Error('Not enough historical OHLCV candles returned for this pool.');
  }

  const initialPrice = candles[0][4] > 0 ? candles[0][4] : candles[0][1];
  if (initialPrice <= 0) {
    throw new Error('Invalid initial price in pool OHLCV data.');
  }

  const primary = evaluateSingleLpRange(pool, candles, config, config.rangePct);

  const candidateRanges: Array<{ pct: number; label: string }> = [
    { pct: 5, label: '±5%' },
    { pct: 10, label: '±10%' },
    { pct: 15, label: '±15%' },
    { pct: 30, label: '±30%' },
    { pct: 0, label: 'Full' },
  ];

  const rawRows = candidateRanges.map((r) => {
    const evalRes =
      r.pct === config.rangePct
        ? primary
        : evaluateSingleLpRange(pool, candles, config, r.pct);
    return {
      rangePct: r.pct,
      label: r.label,
      timeInRangePct: evalRes.timeInRangePct,
      estimatedAprPct: evalRes.estimatedAprPct,
      impermanentLossPct: evalRes.impermanentLossPct,
      netVsHodlPct: evalRes.netVsHodlPct,
      netVsHodlUsd: evalRes.netVsHodlUsd,
      isOptimal: false,
    };
  });

  let bestIdx = 0;
  for (let i = 1; i < rawRows.length; i++) {
    if (rawRows[i].netVsHodlPct > rawRows[bestIdx].netVsHodlPct) {
      bestIdx = i;
    }
  }
  rawRows[bestIdx].isOptimal = true;
  const rangeComparison: RangeComparisonRow[] = rawRows;

  return {
    dataSource,
    fetchedAt: new Date().toISOString(),
    pool,
    config,
    ...primary,
    optimalRangePct: rawRows[bestIdx].rangePct,
    rangeComparison,
  };
}
