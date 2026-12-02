import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Play,
  ShieldWarning,
  Skull,
  Swap,
  TrendDown,
  TrendUp,
} from '@phosphor-icons/react';
import type { BacktestConfig, BacktestResult } from '../types/quant';
import { DualEquityChart } from './DualEquityChart';
import type { SwapTarget } from './JupiterSwapDrawer';
import { TokenAvatar } from './TokenAvatar';

interface BacktesterPanelProps {
  onOpenSwap: (target: SwapTarget) => void;
}

const DEFAULT_CONFIG: BacktestConfig = {
  cohort: 'mixed',
  minLiquidityUsd: 1000,
  takeProfitPct: 45,
  stopLossPct: 25,
  rugLiquidityFloorUsd: 8000,
  maxHoldCandles: 24,
  positionSizeUsd: 1000,
  timeframe: 'hour',
};

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function BacktesterPanel({ onOpenSwap }: BacktesterPanelProps) {
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runBacktest = async (cfg: BacktestConfig) => {
    setLoading(true);
    setError(null);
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
    void runBacktest(DEFAULT_CONFIG);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Strategy Rules Sidebar */}
      <aside className="lg:col-span-4 rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5 h-fit">
        <div>
          <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
            Mode A Parameters
          </p>
          <h2 className="title-1 text-white mt-1">Strategy rules</h2>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="bt-cohort" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
              SOLANA POOL COHORT
            </label>
            <select
              id="bt-cohort"
              value={config.cohort}
              onChange={(e) =>
                setConfig((c) => ({ ...c, cohort: e.target.value as BacktestConfig['cohort'] }))
              }
              className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white body-5"
            >
              <option value="mixed">Mixed Active + New Launches (Recommended)</option>
              <option value="new_launches">Newly Launched Solana Pools</option>
              <option value="trending">Trending Solana Pools</option>
            </select>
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
              <label htmlFor="bt-minliq" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                MIN LIQ (USD)
              </label>
              <input
                id="bt-minliq"
                type="number"
                min={0}
                step={500}
                value={config.minLiquidityUsd}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, minLiquidityUsd: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
            <div>
              <label htmlFor="bt-rug" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                RUG FLOOR (USD)
              </label>
              <input
                id="bt-rug"
                type="number"
                min={500}
                step={1000}
                value={config.rugLiquidityFloorUsd}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rugLiquidityFloorUsd: Number(e.target.value) }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bt-hold" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                MAX HOLD CANDLES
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
            <div>
              <label htmlFor="bt-tf" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
                OHLCV INTERVAL
              </label>
              <select
                id="bt-tf"
                value={config.timeframe}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    timeframe: e.target.value as BacktestConfig['timeframe'],
                  }))
                }
                className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
              >
                <option value="hour">1 Hour</option>
                <option value="minute">15 Minute</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="bt-pos" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
              POSITION SIZE PER POOL (USD)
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

        <button
          type="button"
          disabled={loading}
          onClick={() => void runBacktest(config)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] active:scale-[0.98] disabled:opacity-50 transition-all duration-300 cursor-pointer"
        >
          <Play size={16} weight="fill" />
          <span>{loading ? 'Replaying real OHLCV...' : 'Run backtest'}</span>
        </button>

        <p className="caption-5 text-[#9B9B9B]">
          Fetches live Solana pool lists and chronological OHLCV candles from CoinGecko Onchain API.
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
            <div className="h-28 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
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
            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                    Survivorship Bias Delta
                  </p>
                  <div className="flex items-baseline gap-3 mt-1">
                    <span className="heading-3 font-mono text-white">
                      {result.survivorshipBiasDeltaPct >= 0 ? '+' : ''}
                      {result.survivorshipBiasDeltaPct.toFixed(2)}%
                    </span>
                    <span className="caption-2 text-[#9B9B9B]">
                      overstatement by naive survivor only backtests
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 caption-4 font-mono">
                  <span className="px-3 py-1.5 rounded-lg bg-[#000000] border border-[#272727] text-white">
                    {result.poolsQualified} Pools Replayed
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-[#000000] border border-[#272727] text-[#EF4444] inline-flex items-center gap-1.5">
                    <Skull size={14} />
                    {result.deadOrDyingPoolsIncluded} Dead / Dying
                  </span>
                </div>
              </div>
            </div>

            {/* Side-by-side KPI grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">REALITY RETURN</p>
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
                  Survivors: {result.survivorsOnly.totalReturnPct >= 0 ? '+' : ''}
                  {result.survivorsOnly.totalReturnPct.toFixed(2)}%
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

            {/* Equity Curve */}
            <DualEquityChart data={result.equityCurve} />

            {/* Per-Pool Trade Audit Table */}
            <div className="rounded-2xl bg-[#181818] border border-[#272727] overflow-hidden">
              <div className="p-4 border-b border-[#272727] flex flex-wrap items-center justify-between gap-2">
                <h3 className="title-3 text-white">Per pool trade audit log</h3>
                <span className="caption-5 font-mono text-[#9B9B9B]">
                  Source: {result.dataSource} · Scanned {result.poolsScanned} pools
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#272727] caption-4 font-mono text-[#9B9B9B]">
                      <th className="py-3 px-4">Pool</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Liquidity</th>
                      <th className="py-3 px-4">Exit</th>
                      <th className="py-3 px-4 text-right">PnL</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#272727] body-6">
                    {result.trades.map((t) => {
                      const positive = t.pnlPct >= 0;
                      return (
                        <tr
                          key={t.poolAddress}
                          className="hover:bg-[#1F1F1F] transition-colors duration-200"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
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
                                  className="body-4 text-white hover:underline inline-flex items-center gap-1"
                                >
                                  <span>{t.poolName}</span>
                                  <ArrowUpRight size={12} className="text-[#9B9B9B]" />
                                </a>
                                <p className="caption-5 font-mono text-[#9B9B9B] uppercase">
                                  {t.dex} · {t.candlesAnalyzed} candles
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded caption-5 font-mono uppercase ${
                                t.poolStatus === 'active'
                                  ? 'bg-[#000000] text-[#4ADE80] border border-[#272727]'
                                  : t.poolStatus === 'dying'
                                    ? 'bg-[#000000] text-amber-400 border border-[#272727]'
                                    : 'bg-[#000000] text-[#EF4444] border border-[#272727]'
                              }`}
                            >
                              {t.poolStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono caption-2 text-[#9B9B9B]">
                            {formatUsd(t.reserveUsd)}
                          </td>
                          <td className="py-3 px-4 font-mono caption-4 text-white">
                            {t.exitReason.replace('_', ' ')}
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
                          </td>
                          <td className="py-3 px-4 text-right">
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
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#272727] hover:bg-[#313131] text-white caption-4 cursor-pointer transition-colors duration-200"
                              >
                                <Swap size={13} />
                                <span>Swap</span>
                              </button>
                            ) : (
                              <span className="caption-5 text-[#9B9B9B]">N/A</span>
                            )}
                          </td>
                        </tr>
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
