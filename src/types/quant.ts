export type PoolStatus = 'active' | 'dying' | 'dead';

export interface TokenRiskInfo {
  gtScore: number | null;
  holdersCount: number | null;
  top10HolderPct: number | null;
  mintAuthority: boolean | null;
  freezeAuthority: boolean | null;
  devHoldingPct: number | null;
}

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

export type CohortId = 'launch_48h' | 'launch_72h' | 'launch_7d' | 'graduated_dex';

export interface BacktestConfig {
  cohort: CohortId;
  entryDelayHours: number;
  minLiquidityUsd: number;
  takeProfitPct: number;
  stopLossPct: number;
  rugLiquidityFloorUsd: number;
  maxHoldCandles: number;
  positionSizeUsd: number;
  timeframe: 'hour' | 'minute';
  // Pre-trade risk filters powered by CoinGecko token info
  maxTop10HolderPct: number | null;
  skipMintAuthority: boolean;
  skipFreezeAuthority: boolean;
  minGtScore: number | null;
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
  outcome: 'SURVIVOR' | 'DEAD';
  poolCreatedAt: string | null;
  entryTimestamp: number;
  exitTimestamp: number;
  entryPrice: number;
  exitPrice: number;
  grossPnlPct: number;
  pnlPct: number; // Net PnL % after fees, price impact & exit slippage
  pnlUsd: number; // Net PnL USD
  executionCostPct: number;
  exitReason: ExitReason;
  maxDrawdownPct: number;
  reserveUsd: number;
  volume24hUsd: number;
  candlesAnalyzed: number;
  pricePath: number[]; // Entry-to-exit close prices for inline replay sparkline
  gtUrl: string;
  risk?: TokenRiskInfo;
  filteredByRisk?: boolean;
}

export interface PerformanceSummary {
  tradesCount: number;
  winRatePct: number;
  totalPnlUsd: number;
  totalReturnPct: number;
  grossReturnPct: number;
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

export interface FactorBucket {
  label: string;
  total: number;
  deadCount: number;
  deathRatePct: number;
  winRatePct: number;
  avgNetReturnPct: number;
}

export interface FactorAnalysis {
  tokensEnriched: number;
  byDex: FactorBucket[];
  byLiquidity: FactorBucket[];
  byTop10Holders: FactorBucket[];
  byAuthority: FactorBucket[];
  filterImpact: {
    unfilteredReturnPct: number;
    filteredReturnPct: number;
    poolsFilteredOut: number;
    edgeGainedPct: number;
  };
}

export interface BacktestResult {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  fetchedAt: string;
  cohortWindowLabel: string;
  outcomeRule: string;
  poolsScanned: number;
  poolsQualified: number;
  poolsFilteredByRisk: number;
  deadOrDyingPoolsIncluded: number;
  avgExecutionCostPct: number;
  survivorsOnly: PerformanceSummary;
  graveyardReality: PerformanceSummary;
  survivorshipBiasDeltaPct: number;
  deltaCiLowPct: number;
  deltaCiHighPct: number;
  equityCurve: EquityPoint[];
  factorAnalysis: FactorAnalysis;
  trades: BacktestTrade[];
}

export interface HeroCohortPool {
  address: string;
  symbol: string;
  dex: string;
  reserveUsd: number;
  volume24hUsd: number;
  ageHours: number;
  status: 'SURVIVOR' | 'DECAYING' | 'DRAINED';
  gtUrl: string;
}

export interface HeroCohortResponse {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  windowLabel: string;
  totalSampled: number;
  survivorCount: number;
  drainedCount: number;
  survivalRatePct: number;
  pools: HeroCohortPool[];
}

export interface LpSimConfig {
  poolAddress: string;
  depositUsd: number;
  rangePct: number;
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

export interface RangeComparisonRow {
  rangePct: number;
  label: string;
  timeInRangePct: number;
  estimatedAprPct: number;
  impermanentLossPct: number;
  netVsHodlPct: number;
  netVsHodlUsd: number;
  isOptimal: boolean;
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
  optimalRangePct: number;
  rangeComparison: RangeComparisonRow[];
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

export interface LaunchpadStats {
  id: string;
  name: string;
  poolsSampled: number;
  survivorsCount: number;
  drainedCount: number;
  survivalRatePct: number;
  drainedRatePct: number;
  medianLiquidityUsd: number;
  avgVolume24hUsd: number;
  topSurvivor: {
    name: string;
    symbol: string;
    address: string;
    reserveUsd: number;
    gtUrl: string;
    imageUrl: string | null;
  } | null;
}

export interface LaunchpadLeaderboardResponse {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  fetchedAt: string;
  windowLabel: string;
  outcomeRule: string;
  launchpads: LaunchpadStats[];
}

export interface WalletHoldingXray {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  amountUi: number;
  priceUsd: number;
  valueUsd: number;
  totalReserveUsd: number;
  volume24hUsd: number;
  status: 'HEALTHY' | 'AT_RISK' | 'GRAVEYARD';
  topPoolAddress: string | null;
  gtUrl: string | null;
}

export interface WalletXrayResponse {
  dataSource: 'coingecko-pro' | 'coingecko-demo' | 'coingecko-geckoterminal';
  fetchedAt: string;
  address: string;
  solBalance: number;
  solValueUsd: number;
  totalTokenValueUsd: number;
  totalPortfolioUsd: number;
  healthScore: number;
  healthyCount: number;
  atRiskCount: number;
  graveyardCount: number;
  graveyardExposurePct: number;
  holdings: WalletHoldingXray[];
}
