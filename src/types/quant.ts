export type PoolStatus = 'active' | 'dying' | 'dead';

export interface PoolSummary {
  id: string;
  address: string;
  name: string;
  dex: string;
  baseTokenSymbol: string;
  baseTokenAddress: string;
  baseTokenImageUrl: string | null;
  quoteTokenSymbol: string;
  quoteTokenAddress: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  priceChange24h: number;
  buys24h: number;
  sells24h: number;
  fdvUsd: number | null;
  poolCreatedAt: string | null;
  ageHours: number | null;
  status: PoolStatus;
  gtUrl: string;
}

export type OhlcvCandle = [number, number, number, number, number, number];

export interface BacktestConfig {
  cohort: 'mixed' | 'new_launches' | 'trending';
  minLiquidityUsd: number;
  takeProfitPct: number;
  stopLossPct: number;
  rugLiquidityFloorUsd: number;
  maxHoldCandles: number;
  positionSizeUsd: number;
  timeframe: 'hour' | 'minute';
}

export type ExitReason = 'TAKE_PROFIT' | 'STOP_LOSS' | 'RUG_LIQUIDITY' | 'TIME_EXIT';

export interface BacktestTrade {
  poolAddress: string;
  poolName: string;
  dex: string;
  baseTokenSymbol: string;
  baseTokenAddress: string;
  baseTokenImageUrl: string | null;
  poolStatus: PoolStatus;
  entryTimestamp: number;
  exitTimestamp: number;
  entryPrice: number;
  exitPrice: number;
  pnlPct: number;
  pnlUsd: number;
  exitReason: ExitReason;
  maxDrawdownPct: number;
  reserveUsd: number;
  volume24hUsd: number;
  candlesAnalyzed: number;
  gtUrl: string;
}

export interface PerformanceSummary {
  tradesCount: number;
  winRatePct: number;
  totalPnlUsd: number;
  totalReturnPct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgReturnPct: number;
}

export interface EquityPoint {
  step: number;
  label: string;
  realityEquity: number;
  survivorEquity: number;
}

export interface BacktestResult {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  fetchedAt: string;
  poolsScanned: number;
  poolsQualified: number;
  deadOrDyingPoolsIncluded: number;
  survivorsOnly: PerformanceSummary;
  graveyardReality: PerformanceSummary;
  survivorshipBiasDeltaPct: number;
  equityCurve: EquityPoint[];
  trades: BacktestTrade[];
}

export interface LpSimConfig {
  poolAddress: string;
  depositUsd: number;
  rangePct: number; // 0 means full range
  lookbackDays: 1 | 7 | 14 | 30;
  feeTierBps: number;
}

export interface LpSimPoint {
  timestamp: number;
  dateLabel: string;
  price: number;
  inRange: boolean;
  lpValueUsd: number;
  hodlValueUsd: number;
  cumulativeFeesUsd: number;
  ilPct: number;
}

export interface LpSimResult {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  fetchedAt: string;
  pool: PoolSummary;
  config: LpSimConfig;
  initialPrice: number;
  finalPrice: number;
  lowerBound: number;
  upperBound: number;
  concentrationMultiplier: number;
  timeInRangePct: number;
  totalFeesUsd: number;
  estimatedAprPct: number;
  impermanentLossUsd: number;
  impermanentLossPct: number;
  finalLpValueUsd: number;
  finalHodlValueUsd: number;
  netVsHodlUsd: number;
  netVsHodlPct: number;
  breakEvenFeeAprPct: number;
  series: LpSimPoint[];
}

export interface JupiterQuoteSummary {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  routeLabels: string[];
  rawQuote: Record<string, unknown>;
}
