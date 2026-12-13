import { Fragment, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CaretDown,
  Check,
  Coins,
  DownloadSimple,
  Funnel,
  Link as LinkIcon,
  Play,
  ShieldWarning,
  Skull,
  Swap,
  TrendDown,
  TrendUp,
} from '@phosphor-icons/react';
import type { BacktestConfig, BacktestResult, CohortId } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';
import { DualEquityChart } from './DualEquityChart';
import { FactorAnalysisPanel } from './FactorAnalysisPanel';
import type { SwapTarget } from './JupiterSwapDrawer';
import { TokenAvatar } from './TokenAvatar';
import { TradeSparkline } from './TradeSparkline';

interface BacktesterPanelProps {
  onOpenSwap: (target: SwapTarget) => void;
  onSimulateLp: (poolAddress: string) => void;
}

const DEFAULT_CONFIG: BacktestConfig = {
  cohort: 'launch_72h',
  entryDelayHours: 1,
  minLiquidityUsd: 0,
  takeProfitPct: 50,
  stopLossPct: 30,
  rugLiquidityFloorUsd: 10000,
  maxHoldCandles: 24,
  positionSizeUsd: 1000,
  timeframe: 'hour',
  maxTop10HolderPct: null,
  skipMintAuthority: false,
  skipFreezeAuthority: false,
  minGtScore: null,
};

const PRESETS: Array<{ label: string; config: BacktestConfig }> = [
  {
    label: 'Launch Sniper (+1h)',
    config: { ...DEFAULT_CONFIG, cohort: 'launch_72h', entryDelayHours: 1, takeProfitPct: 50, stopLossPct: 30 },
  },
  {
    label: 'Risk Filtered Edge',
    config: {
      ...DEFAULT_CONFIG,
      cohort: 'launch_72h',
      entryDelayHours: 1,
      maxTop10HolderPct: 45,
      skipMintAuthority: true,
      skipFreezeAuthority: true,
      minGtScore: 45,
    },
  },
  {
    label: 'Graduated DEXs',
    config: {
      ...DEFAULT_CONFIG,
      cohort: 'graduated_dex',
      entryDelayHours: 2,
      minLiquidityUsd: 5000,
      takeProfitPct: 40,
      stopLossPct: 25,
    },
  },
];

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

function loadConfigFromUrl(): BacktestConfig {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('cfg');
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(atob(raw)) as Partial<BacktestConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function BacktesterPanel({ onOpenSwap, onSimulateLp }: BacktesterPanelProps) {
  const [config, setConfig] = useState<BacktestConfig>(() => loadConfigFromUrl());
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [expandedPool, setExpandedPool] = useState<string | null>(null);

  const runBacktest = async (cfg: BacktestConfig) => {
    setLoading(true);
    setError(null);
    setExpandedPool(null);
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Backtest request failed.');
      }
      setResult(json as BacktestResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute backtest.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runBacktest(config);
  }, []);

  const handleCopyPermalink = async () => {
    try {
      const encoded = btoa(JSON.stringify(config));
      const url = `${window.location.origin}/app?mode=backtest&cfg=${encodeURIComponent(encoded)}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (!result) return;
    const headers = [
      'Pool',
      'PoolAddress',
      'DEX',
      'Outcome',
      'ExitReason',
      'ReserveUSD',
      'Volume24hUSD',
      'GrossPnLPct',
      'ExecCostPct',
      'NetPnLPct',
      'NetPnLUSD',
      'MaxDrawdownPct',
      'GTScore',
      'Top10HoldersPct',
      'MintAuthority',
      'FreezeAuthority',
    ];
    const rows = result.trades.map((t) => [
      `"${t.poolName.replace(/"/g, '""')}"`,
      t.poolAddress,
      `"${t.dex}"`,
      t.outcome,
      t.exitReason,
      t.reserveUsd,
      t.volume24hUsd,
      t.grossPnlPct,
      t.executionCostPct,
      t.pnlPct,
      t.pnlUsd,
      t.maxDrawdownPct,
      t.risk?.gtScore ?? '',
      t.risk?.top10HolderPct ?? '',
      t.risk?.mintAuthority ?? '',
      t.risk?.freezeAuthority ?? '',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    triggerDownload(csv, `graveyard-backtest-${config.cohort}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    if (!result) return;
    triggerDownload(
      JSON.stringify({ config, result }, null, 2),
      `graveyard-backtest-${config.cohort}.json`,
      'application/json;charset=utf-8;'
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Strategy Rules Sidebar */}
      <aside className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5 h-fit">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
              Mode A Parameters
            </p>
            <h2 className="title-1 text-white mt-1">Strategy rules</h2>
          </div>
          <button
            type="button"
            onClick={handleCopyPermalink}
            title="Copy shareable strategy permalink"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#272727] hover:border-[#313131] caption-5 font-mono text-[#9B9B9B] hover:text-white cursor-pointer"
          >
            {copiedLink ? <Check size={13} className="text-[#4ADE80]" /> : <LinkIcon size={13} />}
            <span>{copiedLink ? 'Copied' : 'Share'}</span>
          </button>
        </div>

        {/* 1-Click Presets */}
        <div className="space-y-1.5">
          <span className="block caption-5 font-mono text-[#9B9B9B]">QUICK PRESETS</span>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setConfig(p.config);
                  void runBacktest(p.config);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#272727] hover:border-white caption-5 font-mono text-white cursor-pointer transition-colors duration-200"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="bt-cohort" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
              LAUNCH ANCHORED COHORT
            </label>
            <select
              id="bt-cohort"
              value={config.cohort}
              onChange={(e) =>
                setConfig((c) => ({ ...c, cohort: e.target.value as CohortId }))
              }
              className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white body-5"
            >
              <option value="launch_72h">Launched 48h–120h ago (All Venues)</option>
              <option value="launch_48h">Launched 36h–72h ago (All Venues)</option>
              <option value="launch_7d">Launched 4d–7d ago (All Venues)</option>
              <option value="graduated_dex">Graduated DEXs 48h–120h (Raydium/Meteora/PumpSwap)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bt-delay" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                ENTRY DELAY (HRS)
              </label>
              <select
                id="bt-delay"
                value={config.entryDelayHours}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, entryDelayHours: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              >
                <option value={0}>0h (Launch)</option>
                <option value={1}>+1 hour</option>
                <option value={2}>+2 hours</option>
                <option value={4}>+4 hours</option>
              </select>
            </div>
            <div>
              <label htmlFor="bt-hold" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                MAX HOLD (HRS)
              </label>
              <input
                id="bt-hold"
                type="number"
                min={4}
                max={72}
                value={config.maxHoldCandles}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, maxHoldCandles: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bt-tp" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                TAKE PROFIT (%)
              </label>
              <input
                id="bt-tp"
                type="number"
                min={5}
                max={500}
                value={config.takeProfitPct}
                onChange={(e) => setConfig((c) => ({ ...c, takeProfitPct: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
            <div>
              <label htmlFor="bt-sl" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                STOP LOSS (%)
              </label>
              <input
                id="bt-sl"
                type="number"
                min={5}
                max={95}
                value={config.stopLossPct}
                onChange={(e) => setConfig((c) => ({ ...c, stopLossPct: Number(e.target.value) }))}
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bt-rug" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                SURVIVOR FLOOR ($)
              </label>
              <input
                id="bt-rug"
                type="number"
                min={1000}
                step={1000}
                value={config.rugLiquidityFloorUsd}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rugLiquidityFloorUsd: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
            <div>
              <label htmlFor="bt-pos" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                POSITION SIZE ($)
              </label>
              <input
                id="bt-pos"
                type="number"
                min={100}
                step={100}
                value={config.positionSizeUsd}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, positionSizeUsd: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
          </div>

          {/* Pre-Trade Risk Filters */}
          <div className="pt-4 border-t border-[#272727] space-y-3">
            <div className="flex items-center gap-1.5">
              <Funnel size={14} className="text-[#4ADE80]" />
              <span className="caption-4 font-mono text-white">PRE-TRADE RISK FILTERS</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bt-top10" className="block caption-5 font-mono text-[#9B9B9B] mb-1">
                  MAX TOP 10 (%)
                </label>
                <input
                  id="bt-top10"
                  type="number"
                  min={10}
                  max={100}
                  placeholder="Off"
                  value={config.maxTop10HolderPct ?? ''}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      maxTop10HolderPct: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="w-full rounded-lg bg-[#000000] border border-[#272727] px-2.5 py-1.5 text-white font-mono caption-2 placeholder:text-[#71717A]"
                />
              </div>
              <div>
                <label htmlFor="bt-gt" className="block caption-5 font-mono text-[#9B9B9B] mb-1">
                  MIN GT SCORE
                </label>
                <input
                  id="bt-gt"
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Off"
                  value={config.minGtScore ?? ''}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      minGtScore: e.target.value ? Number(e.target.value) : null,
                    }))
                  }
                  className="w-full rounded-lg bg-[#000000] border border-[#272727] px-2.5 py-1.5 text-white font-mono caption-2 placeholder:text-[#71717A]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 caption-2 text-[#9B9B9B]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.skipMintAuthority}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, skipMintAuthority: e.target.checked }))
                  }
                  className="accent-white"
                />
                <span>Skip active mint authority</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.skipFreezeAuthority}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, skipFreezeAuthority: e.target.checked }))
                  }
                  className="accent-white"
                />
                <span>Skip active freeze authority</span>
              </label>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void runBacktest(config)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] active:scale-[0.98] disabled:opacity-50 transition-all duration-300 cursor-pointer"
        >
          <Play size={16} weight="fill" />
          <span>{loading ? 'Replaying launch OHLCV...' : 'Run backtest'}</span>
        </button>

        <p className="caption-5 text-[#9B9B9B]">
          Includes constant product price impact, venue swap fees, and rug exit slippage.
        </p>
      </aside>

      {/* Right Results Workspace */}
      <div className="lg:col-span-8 space-y-6">
        {error && (
          <div className="rounded-2xl bg-[#181818] border border-[#EF4444] p-4 flex items-start gap-3">
            <ShieldWarning size={20} className="text-[#EF4444] shrink-0 mt-0.5" />
            <div>
              <p className="body-4 text-white">Backtest halted</p>
              <p className="caption-2 text-[#9B9B9B] mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {loading && !result ? (
          <div className="space-y-4" aria-label="Loading backtest results">
            <div className="h-32 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-24 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse"
                />
              ))}
            </div>
            <div className="h-72 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
          </div>
        ) : result ? (
          <>
            {/* Hero Survivorship Bias Delta Card */}
            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                    Survivorship Bias Delta (Net of Fees &amp; Slippage)
                  </p>
                  <div className="flex flex-wrap items-baseline gap-3 mt-1">
                    <span
                      className={`heading-3 font-mono ${
                        result.survivorshipBiasDeltaPct >= 0 ? 'text-[#EF4444]' : 'text-[#4ADE80]'
                      }`}
                    >
                      {result.survivorshipBiasDeltaPct >= 0 ? '+' : ''}
                      {result.survivorshipBiasDeltaPct.toFixed(2)}%
                    </span>
                    <span className="caption-2 text-[#9B9B9B]">
                      overstatement by survivor only backtests
                    </span>
                  </div>
                  <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                    95% Bootstrap CI: [{result.deltaCiLowPct >= 0 ? '+' : ''}
                    {result.deltaCiLowPct.toFixed(1)}%, {result.deltaCiHighPct >= 0 ? '+' : ''}
                    {result.deltaCiHighPct.toFixed(1)}%] · Avg exec cost: −
                    {result.avgExecutionCostPct.toFixed(1)}%
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 caption-4 font-mono">
                  <span className="px-3 py-1.5 rounded-lg bg-[#000000] border border-[#272727] text-white">
                    n = {result.poolsQualified} Pools
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-[#000000] border border-[#272727] text-[#EF4444] inline-flex items-center gap-1.5">
                    <Skull size={14} />
                    {result.deadOrDyingPoolsIncluded} Dead
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#272727] flex flex-wrap items-center justify-between gap-2 caption-5 font-mono text-[#9B9B9B]">
                <span>{result.cohortWindowLabel}</span>
                <span>{result.outcomeRule}</span>
              </div>
            </div>

            {/* Side-by-side KPI grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">NET REALITY RETURN</p>
                <p
                  className={`heading-5 font-mono mt-1 ${
                    result.graveyardReality.totalReturnPct >= 0
                      ? 'text-[#4ADE80]'
                      : 'text-[#EF4444]'
                  }`}
                >
                  {result.graveyardReality.totalReturnPct >= 0 ? '+' : ''}
                  {result.graveyardReality.totalReturnPct.toFixed(2)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Gross: {result.graveyardReality.grossReturnPct >= 0 ? '+' : ''}
                  {result.graveyardReality.grossReturnPct.toFixed(1)}% · Surv:{' '}
                  {result.survivorsOnly.totalReturnPct >= 0 ? '+' : ''}
                  {result.survivorsOnly.totalReturnPct.toFixed(1)}%
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">REALITY WIN RATE</p>
                <p className="heading-5 font-mono text-white mt-1">
                  {result.graveyardReality.winRatePct.toFixed(1)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Survivors: {result.survivorsOnly.winRatePct.toFixed(1)}%
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">PROFIT FACTOR</p>
                <p className="heading-5 font-mono text-white mt-1">
                  {result.graveyardReality.profitFactor.toFixed(2)}x
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Net PnL: {formatUsd(result.graveyardReality.totalPnlUsd)}
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">MAX DRAWDOWN</p>
                <p className="heading-5 font-mono text-[#EF4444] mt-1">
                  {result.graveyardReality.maxDrawdownPct.toFixed(2)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Avg trade: {result.graveyardReality.avgReturnPct.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* Equity Curve with CoinGecko attribution */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="caption-4 font-mono text-[#9B9B9B]">
                  EQUITY CURVE ($10,000 BASE · NET OF COSTS)
                </span>
                <CoinGeckoBadge compact />
              </div>
              <DualEquityChart data={result.equityCurve} />
            </div>

            {/* What Predicted Death? Factor Analysis */}
            <FactorAnalysisPanel analysis={result.factorAnalysis} />

            {/* Per-Pool Trade Audit Table */}
            <div className="rounded-2xl bg-[#181818] border border-[#272727] overflow-hidden">
              <div className="p-4 border-b border-[#272727] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="title-3 text-white">Per pool trade audit log</h3>
                  <span className="caption-5 font-mono text-[#9B9B9B]">
                    Scanned {result.poolsScanned} cohort pools · Replayed {result.poolsQualified}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#000000] border border-[#272727] hover:border-white caption-5 font-mono text-white cursor-pointer"
                  >
                    <DownloadSimple size={12} />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#000000] border border-[#272727] hover:border-white caption-5 font-mono text-white cursor-pointer"
                  >
                    <DownloadSimple size={12} />
                    <span>JSON</span>
                  </button>
                  <CoinGeckoBadge />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#272727] caption-4 font-mono text-[#9B9B9B]">
                      <th className="py-3 px-4">Pool</th>
                      <th className="py-3 px-4">Outcome</th>
                      <th className="py-3 px-4">Risk</th>
                      <th className="py-3 px-4">Exit / Cost</th>
                      <th className="py-3 px-4 text-right">Net PnL</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#272727] body-6">
                    {result.trades.map((t) => {
                      const positive = t.pnlPct >= 0;
                      const isExpanded = expandedPool === t.poolAddress;
                      return (
                        <Fragment key={t.poolAddress}>
                          <tr
                            onClick={() =>
                              setExpandedPool(isExpanded ? null : t.poolAddress)
                            }
                            className="hover:bg-[#1F1F1F] transition-colors duration-200 cursor-pointer"
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <CaretDown
                                  size={14}
                                  className={`text-[#9B9B9B] shrink-0 transition-transform duration-200 ${
                                    isExpanded ? 'rotate-180 text-white' : ''
                                  }`}
                                />
                                <TokenAvatar
                                  src={t.baseTokenImageUrl}
                                  symbol={t.baseTokenSymbol}
                                  size="md"
                                />
                                <div>
                                  <a
                                    href={t.gtUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="body-4 text-white hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>{t.poolName}</span>
                                    <ArrowUpRight size={12} className="text-[#9B9B9B]" />
                                  </a>
                                  <p className="caption-5 font-mono text-[#9B9B9B] uppercase">
                                    {t.dex} · {formatUsd(t.reserveUsd)} liq
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded caption-5 font-mono uppercase ${
                                  t.outcome === 'SURVIVOR'
                                    ? 'bg-[#000000] text-[#4ADE80] border border-[#272727]'
                                    : 'bg-[#000000] text-[#EF4444] border border-[#272727]'
                                }`}
                              >
                                {t.outcome}
                              </span>
                            </td>
                            <td className="py-3 px-4 font-mono caption-5 text-[#9B9B9B]">
                              {t.risk?.top10HolderPct !== null &&
                              t.risk?.top10HolderPct !== undefined
                                ? `Top10: ${t.risk.top10HolderPct}%`
                                : 'Top10: —'}
                              {t.risk?.mintAuthority === true && (
                                <span className="block text-[#EF4444]">Mint active</span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono caption-5 text-white">
                              <span>{t.exitReason.replace('_', ' ')}</span>
                              <span className="block text-[#9B9B9B]">
                                Cost: −{t.executionCostPct.toFixed(1)}%
                              </span>
                            </td>
                            <td
                              className={`py-3 px-4 text-right font-mono body-4 ${
                                positive ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1">
                                {positive ? <TrendUp size={14} /> : <TrendDown size={14} />}
                                {positive ? '+' : ''}
                                {t.pnlPct.toFixed(1)}%
                              </span>
                              <span className="block caption-5 text-[#9B9B9B]">
                                Gross {t.grossPnlPct >= 0 ? '+' : ''}
                                {t.grossPnlPct.toFixed(1)}%
                              </span>
                            </td>
                            <td
                              className="py-3 px-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {t.outcome === 'SURVIVOR' && (
                                  <button
                                    type="button"
                                    onClick={() => onSimulateLp(t.poolAddress)}
                                    title="Simulate concentrated LP position on this surviving pool"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#313131] hover:border-white text-white caption-4 cursor-pointer transition-colors duration-200"
                                  >
                                    <Coins size={13} className="text-[#4ADE80]" />
                                    <span>Sim LP</span>
                                  </button>
                                )}
                                {t.baseTokenAddress ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenSwap({
                                        symbol: t.baseTokenSymbol,
                                        tokenMint: t.baseTokenAddress,
                                        poolAddress: t.poolAddress,
                                        imageUrl: t.baseTokenImageUrl,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#272727] hover:bg-[#313131] text-white caption-4 cursor-pointer transition-colors duration-200"
                                  >
                                    <Swap size={13} />
                                    <span>Swap</span>
                                  </button>
                                ) : (
                                  <span className="caption-5 text-[#9B9B9B]">N/A</span>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr>
                              <td colSpan={6} className="p-0">
                                <TradeSparkline
                                  trade={t}
                                  takeProfitPct={config.takeProfitPct}
                                  stopLossPct={config.stopLossPct}
                                />
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
