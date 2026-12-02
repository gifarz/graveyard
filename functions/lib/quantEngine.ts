import type {
  BacktestConfig,
  BacktestResult,
  BacktestTrade,
  EquityPoint,
  ExitReason,
  LpSimConfig,
  LpSimPoint,
  LpSimResult,
  OhlcvCandle,
  PerformanceSummary,
  PoolSummary,
} from '../../src/types/quant';
import type { DataSourceKind } from './coingecko';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function summarizePerformance(trades: BacktestTrade[], positionSizeUsd: number): PerformanceSummary {
  if (trades.length === 0) {
    return {
      tradesCount: 0,
      winRatePct: 0,
      totalPnlUsd: 0,
      totalReturnPct: 0,
      profitFactor: 0,
      maxDrawdownPct: 0,
      avgReturnPct: 0,
    };
  }

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalPnlUsd = 0;
  let sumPct = 0;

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
    sumPct += t.pnlPct;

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
    profitFactor,
    maxDrawdownPct: round2(maxDd),
    avgReturnPct: round2(sumPct / trades.length),
  };
}

export function simulatePoolTrade(
  pool: PoolSummary,
  candles: OhlcvCandle[],
  config: BacktestConfig
): BacktestTrade | null {
  if (candles.length < 2) return null;

  const entryCandle = candles[0];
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

  const maxIdx = Math.min(candles.length - 1, config.maxHoldCandles);

  for (let i = 1; i <= maxIdx; i++) {
    const [ts, , high, low, close] = candles[i];
    analyzed = i + 1;
    if (low < worstLow) worstLow = low;

    // Conservative execution order: check catastrophic rug / stop loss before take profit
    if (low <= rugPrice) {
      exitPrice = Math.max(low, entryPrice * 0.05);
      exitTimestamp = ts;
      exitReason = 'RUG_LIQUIDITY';
      break;
    }

    if (low <= slPrice) {
      exitPrice = slPrice;
      exitTimestamp = ts;
      exitReason = 'STOP_LOSS';
      break;
    }

    if (high >= tpPrice) {
      exitPrice = tpPrice;
      exitTimestamp = ts;
      exitReason = 'TAKE_PROFIT';
      break;
    }

    exitPrice = close;
    exitTimestamp = ts;
  }

  // If pool liquidity drained below the rug floor during the window and never hit TP, reflect slippage/rug exit
  if (
    exitReason === 'TIME_EXIT' &&
    pool.reserveUsd < config.rugLiquidityFloorUsd &&
    exitPrice < entryPrice
  ) {
    exitReason = 'RUG_LIQUIDITY';
  }

  const pnlPct = round2(((exitPrice - entryPrice) / entryPrice) * 100);
  const pnlUsd = round2((config.positionSizeUsd * pnlPct) / 100);
  const maxDrawdownPct = round2(Math.max(0, ((entryPrice - worstLow) / entryPrice) * 100));

  return {
    poolAddress: pool.address,
    poolName: pool.name,
    dex: pool.dex,
    baseTokenSymbol: pool.baseTokenSymbol,
    baseTokenAddress: pool.baseTokenAddress,
    baseTokenImageUrl: pool.baseTokenImageUrl,
    poolStatus: pool.status,
    entryTimestamp: entryCandle[0],
    exitTimestamp,
    entryPrice,
    exitPrice,
    pnlPct,
    pnlUsd,
    exitReason,
    maxDrawdownPct,
    reserveUsd: pool.reserveUsd,
    volume24hUsd: pool.volume24hUsd,
    candlesAnalyzed: analyzed,
    gtUrl: pool.gtUrl,
  };
}

export function buildBacktestResult(
  dataSource: DataSourceKind,
  poolsScanned: number,
  trades: BacktestTrade[],
  config: BacktestConfig
): BacktestResult {
  const survivorTrades = trades.filter((t) => t.poolStatus === 'active');
  const deadOrDyingCount = trades.filter((t) => t.poolStatus !== 'active').length;

  const graveyardReality = summarizePerformance(trades, config.positionSizeUsd);
  const survivorsOnly = summarizePerformance(
    survivorTrades.length > 0 ? survivorTrades : trades,
    config.positionSizeUsd
  );

  const survivorshipBiasDeltaPct = round2(
    survivorsOnly.totalReturnPct - graveyardReality.totalReturnPct
  );

  // Build synchronized equity curve starting at 100 index (normalized base 10,000 USD)
  const baseEquity = 10000;
  const equityCurve: EquityPoint[] = [
    { step: 0, label: 'Start', realityEquity: baseEquity, survivorEquity: baseEquity },
  ];

  let realityEq = baseEquity;
  let survivorEq = baseEquity;
  const weight = trades.length > 0 ? 1 / trades.length : 1;
  const survWeight = survivorTrades.length > 0 ? 1 / survivorTrades.length : weight;

  trades.forEach((t, idx) => {
    realityEq += baseEquity * weight * (t.pnlPct / 100);
    if (t.poolStatus === 'active') {
      survivorEq += baseEquity * survWeight * (t.pnlPct / 100);
    }
    equityCurve.push({
      step: idx + 1,
      label: t.baseTokenSymbol,
      realityEquity: round2(realityEq),
      survivorEquity: round2(survivorEq),
    });
  });

  return {
    dataSource,
    fetchedAt: new Date().toISOString(),
    poolsScanned,
    poolsQualified: trades.length,
    deadOrDyingPoolsIncluded: deadOrDyingCount,
    survivorsOnly,
    graveyardReality,
    survivorshipBiasDeltaPct,
    equityCurve,
    trades,
  };
}

/**
 * Concentrated / Full-Range LP Position Simulator
 * Uses exact Uniswap v3 / Raydium CLMM / Orca Whirlpool / Meteora DLMM liquidity equations
 * evaluated candle-by-candle on real CoinGecko OHLCV & volume data.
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

  const isFullRange = config.rangePct <= 0;
  const lowerBound = isFullRange
    ? initialPrice * 0.0001
    : initialPrice * (1 - config.rangePct / 100);
  const upperBound = isFullRange
    ? initialPrice * 10000
    : initialPrice * (1 + config.rangePct / 100);

  const sqrtP0 = Math.sqrt(initialPrice);
  const sqrtPa = Math.sqrt(lowerBound);
  const sqrtPb = Math.sqrt(upperBound);

  // Compute virtual liquidity L from depositUsd split around P0 inside [Pa, Pb]
  // Value V(P0) = L * ( (sqrtP0 - sqrtPa) + P0 * (1/sqrtP0 - 1/sqrtPb) )
  const denom = (sqrtP0 - sqrtPa) + initialPrice * (1 / sqrtP0 - 1 / sqrtPb);
  const liquidityL = denom > 0 ? config.depositUsd / denom : 0;

  // Initial HODL token amounts equal to initial LP composition
  const hodlBaseTokens = liquidityL * (1 / sqrtP0 - 1 / sqrtPb);
  const hodlQuoteUsd = liquidityL * (sqrtP0 - sqrtPa);

  // Concentration multiplier relative to full-range AMM (capped at 12x to stay realistic for real pool TVL)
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
      // Fee earned during this candle when price is within the active liquidity range
      const candleFees = Math.max(0, volumeUsd) * feeRate * poolShare * concentrationMultiplier;
      cumulativeFeesUsd += candleFees;
    }

    // Exact concentrated LP position value excluding fees
    let lpTokenValueUsd = 0;
    if (price <= lowerBound) {
      // 100% converted to base token
      const baseAmount = liquidityL * (1 / sqrtPa - 1 / sqrtPb);
      lpTokenValueUsd = baseAmount * price;
    } else if (price >= upperBound) {
      // 100% converted to quote USD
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
    dataSource,
    fetchedAt: new Date().toISOString(),
    pool,
    config,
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
