import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  MagnifyingGlass,
  Play,
  ShieldWarning,
  Swap,
} from '@phosphor-icons/react';
import type { LpSimConfig, LpSimResult, PoolSummary } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';
import { LpComparisonChart } from './LpComparisonChart';
import type { SwapTarget } from './JupiterSwapDrawer';
import { TokenAvatar } from './TokenAvatar';

interface LpSimulatorPanelProps {
  onOpenSwap: (target: SwapTarget) => void;
  initialPoolAddress?: string | null;
}

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function LpSimulatorPanel({ onOpenSwap, initialPoolAddress }: LpSimulatorPanelProps) {
  const [pools, setPools] = useState<PoolSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPool, setSelectedPool] = useState<string>(initialPoolAddress || '');
  const [depositUsd, setDepositUsd] = useState(5000);
  const [rangePct, setRangePct] = useState(15);
  const [lookbackDays, setLookbackDays] = useState<1 | 7 | 14 | 30>(7);
  const [feeTierBps, setFeeTierBps] = useState(30);

  const [result, setResult] = useState<LpSimResult | null>(null);
  const [loadingPools, setLoadingPools] = useState(true);
  const [loadingSim, setLoadingSim] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPools = async (q = '') => {
    setLoadingPools(true);
    try {
      const url = q.trim().length >= 2
        ? `/api/pools?q=${encodeURIComponent(q.trim())}`
        : '/api/pools?mode=trending';
      const res = await fetch(url);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load Solana pools.');
      const list = (json.pools || []) as PoolSummary[];
      setPools(list);
      if (!selectedPool && list.length > 0) {
        setSelectedPool(list[0].address);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch Solana pools.');
    } finally {
      setLoadingPools(false);
    }
  };

  const runSimulation = async (overridePool?: string, overrideRange?: number) => {
    const poolAddress = overridePool || selectedPool;
    if (!poolAddress) return;

    setLoadingSim(true);
    setError(null);
    try {
      const payload: LpSimConfig = {
        poolAddress,
        depositUsd,
        rangePct: overrideRange !== undefined ? overrideRange : rangePct,
        lookbackDays,
        feeTierBps,
      };
      const res = await fetch('/api/lp-simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'LP simulation failed.');
      setResult(json as LpSimResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'LP simulation error.');
    } finally {
      setLoadingSim(false);
    }
  };

  useEffect(() => {
    void loadPools();
  }, []);

  useEffect(() => {
    if (initialPoolAddress && initialPoolAddress !== selectedPool) {
      setSelectedPool(initialPoolAddress);
      void runSimulation(initialPoolAddress);
    }
  }, [initialPoolAddress]);

  useEffect(() => {
    if (selectedPool && !result) {
      void runSimulation(selectedPool);
    }
  }, [selectedPool]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadPools(searchQuery);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left LP Controls Sidebar */}
      <aside className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5 h-fit">
        <div>
          <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
            Mode B Parameters
          </p>
          <h2 className="title-1 text-white mt-1">LP Position Planner</h2>
        </div>

        {/* Pool Search */}
        <form onSubmit={handleSearchSubmit} className="space-y-2">
          <label htmlFor="lp-search" className="block caption-4 font-mono text-[#9B9B9B]">
            SEARCH SOLANA POOL (METEORA / RAYDIUM / ORCA)
          </label>
          <div className="flex gap-2">
            <input
              id="lp-search"
              type="text"
              placeholder="SOL, JUP, BONK, WIF..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white body-5 placeholder:text-[#9B9B9B]"
            />
            <button
              type="submit"
              aria-label="Search Solana pools"
              className="px-3 py-2 rounded-lg bg-[#272727] hover:bg-[#313131] text-white cursor-pointer"
            >
              <MagnifyingGlass size={16} />
            </button>
          </div>
        </form>

        {/* Visual Pool List with Real Token Logos */}
        <div>
          <span className="block caption-4 font-mono text-[#9B9B9B] mb-2">
            SELECT LIVE POOL
          </span>
          {loadingPools ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((k) => (
                <div key={k} className="h-12 rounded-lg bg-[#272727] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {pools.slice(0, 16).map((p) => {
                const active = selectedPool === p.address;
                return (
                  <button
                    key={p.address}
                    type="button"
                    onClick={() => {
                      setSelectedPool(p.address);
                      void runSimulation(p.address);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left cursor-pointer transition-colors duration-200 ${
                      active
                        ? 'bg-[#272727] border-white text-white'
                        : 'bg-[#000000] border-[#272727] text-[#9B9B9B] hover:border-[#313131] hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TokenAvatar
                        src={p.baseTokenImageUrl}
                        symbol={p.baseTokenSymbol}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="body-5 text-white truncate">{p.name}</p>
                        <p className="caption-5 font-mono text-[#9B9B9B] uppercase truncate">
                          {p.dex}
                        </p>
                      </div>
                    </div>
                    <span className="caption-5 font-mono text-[#9B9B9B] shrink-0">
                      {formatUsd(p.reserveUsd)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="lp-dep" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
              DEPOSIT (USD)
            </label>
            <input
              id="lp-dep"
              type="number"
              min={100}
              step={500}
              value={depositUsd}
              onChange={(e) => setDepositUsd(Number(e.target.value))}
              className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5"
            />
          </div>
          <div>
            <label htmlFor="lp-fee" className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
              POOL FEE TIER
            </label>
            <select
              id="lp-fee"
              value={feeTierBps}
              onChange={(e) => setFeeTierBps(Number(e.target.value))}
              className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2 text-white font-mono body-5 whitespace-nowrap"
            >
              <option value={5}>0.05%</option>
              <option value={25}>0.25%</option>
              <option value={30}>0.30%</option>
              <option value={100}>1.00%</option>
            </select>
          </div>
        </div>

        <div>
          <span className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
            CONCENTRATED RANGE WIDTH
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {[
              { label: '±5%', val: 5 },
              { label: '±10%', val: 10 },
              { label: '±15%', val: 15 },
              { label: '±30%', val: 30 },
              { label: 'Full', val: 0 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setRangePct(opt.val)}
                className={`py-2 rounded-lg caption-4 font-mono border cursor-pointer transition-colors duration-200 ${
                  rangePct === opt.val
                    ? 'bg-white text-black border-white'
                    : 'bg-[#000000] text-[#9B9B9B] border-[#272727] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block caption-4 font-mono text-[#9B9B9B] mb-1.5">
            HISTORICAL LOOKBACK
          </span>
          <div className="grid grid-cols-4 gap-2">
            {([1, 7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setLookbackDays(days)}
                className={`py-2 rounded-lg caption-4 font-mono border cursor-pointer transition-colors duration-200 ${
                  lookbackDays === days
                    ? 'bg-white text-black border-white'
                    : 'bg-[#000000] text-[#9B9B9B] border-[#272727] hover:text-white'
                }`}
              >
                {days}D
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={loadingSim || !selectedPool}
          onClick={() => void runSimulation()}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] active:scale-[0.98] disabled:opacity-50 transition-all duration-300 cursor-pointer"
        >
          <Play size={16} weight="fill" />
          <span>{loadingSim ? 'Simulating OHLCV...' : 'Simulate LP position'}</span>
        </button>
      </aside>

      {/* Right LP Simulation Output */}
      <div className="lg:col-span-8 space-y-6">
        {error && (
          <div className="rounded-2xl bg-[#181818] border border-[#EF4444] p-4 flex items-start gap-3">
            <ShieldWarning size={20} className="text-[#EF4444] shrink-0 mt-0.5" />
            <div>
              <p className="body-4 text-white">Simulation error</p>
              <p className="caption-2 text-[#9B9B9B] mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {loadingSim && !result ? (
          <div className="space-y-4">
            <div className="h-24 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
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
            {/* Pool Header Card */}
            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <TokenAvatar
                    src={result.pool.baseTokenImageUrl}
                    symbol={result.pool.baseTokenSymbol}
                    size="md"
                  />
                  <h3 className="title-1 text-white">{result.pool.name}</h3>
                  <span className="px-2 py-0.5 rounded bg-[#000000] border border-[#272727] caption-5 font-mono uppercase text-[#9B9B9B]">
                    {result.pool.dex}
                  </span>
                </div>
                <p className="caption-2 font-mono text-[#9B9B9B] mt-1">
                  TVL {formatUsd(result.pool.reserveUsd)} · 24h Vol{' '}
                  {formatUsd(result.pool.volume24hUsd)} · {result.concentrationMultiplier}x capital
                  efficiency
                </p>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={result.pool.gtUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#272727] hover:bg-[#313131] text-white button-sm"
                >
                  <span>GeckoTerminal</span>
                  <ArrowUpRight size={14} />
                </a>
                {result.pool.baseTokenAddress && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenSwap({
                        symbol: result.pool.baseTokenSymbol,
                        tokenMint: result.pool.baseTokenAddress,
                        poolAddress: result.pool.address,
                        imageUrl: result.pool.baseTokenImageUrl,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white text-black button-sm hover:bg-[#e5e5e5] cursor-pointer"
                  >
                    <Swap size={14} />
                    <span>Swap / Blink</span>
                  </button>
                )}
              </div>
            </div>

            {/* LP KPI Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">EST. FEE APR</p>
                <p className="heading-5 font-mono text-[#4ADE80] mt-1">
                  {result.estimatedAprPct.toFixed(1)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Fees: +{formatUsd(result.totalFeesUsd)}
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">IMPERMANENT LOSS</p>
                <p className="heading-5 font-mono text-[#EF4444] mt-1">
                  {result.impermanentLossPct.toFixed(2)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  {formatUsd(result.impermanentLossUsd)}
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">NET VS HODL</p>
                <p
                  className={`heading-5 font-mono mt-1 ${
                    result.netVsHodlUsd >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                  }`}
                >
                  {result.netVsHodlPct >= 0 ? '+' : ''}
                  {result.netVsHodlPct.toFixed(2)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  {result.netVsHodlUsd >= 0 ? '+' : ''}
                  {formatUsd(result.netVsHodlUsd)}
                </p>
              </div>

              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
                <p className="caption-4 font-mono text-[#9B9B9B]">TIME IN RANGE</p>
                <p className="heading-5 font-mono text-white mt-1">
                  {result.timeInRangePct.toFixed(1)}%
                </p>
                <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                  Break even APR: {result.breakEvenFeeAprPct.toFixed(1)}%
                </p>
              </div>
            </div>

            {/* 5-Width Optimal Range Matrix (0 extra API calls) */}
            {result.rangeComparison && result.rangeComparison.length > 0 && (
              <div className="rounded-2xl bg-[#181818] border border-[#272727] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                      Optimal Range Matrix ({result.config.lookbackDays}D Replay)
                    </p>
                    <p className="caption-5 text-[#9B9B9B]">
                      Click any width to switch the main chart immediately.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#000000] border border-[#4ADE80] caption-5 font-mono text-[#4ADE80]">
                    Best Range:{' '}
                    {result.optimalRangePct === 0 ? 'Full' : `±${result.optimalRangePct}%`}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {result.rangeComparison.map((row) => {
                    const isSelected = row.rangePct === result.config.rangePct;
                    const positive = row.netVsHodlPct >= 0;
                    return (
                      <button
                        key={row.label}
                        type="button"
                        onClick={() => {
                          setRangePct(row.rangePct);
                          void runSimulation(result.pool.address, row.rangePct);
                        }}
                        className={`rounded-xl p-3 text-left border cursor-pointer transition-colors duration-200 ${
                          isSelected
                            ? 'bg-[#272727] border-white'
                            : 'bg-[#000000] border-[#272727] hover:border-[#313131]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="caption-3 font-mono text-white">{row.label}</span>
                          {row.isOptimal && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#4ADE80] text-black font-semibold">
                              BEST
                            </span>
                          )}
                        </div>
                        <p
                          className={`caption-3 font-mono ${
                            positive ? 'text-[#4ADE80]' : 'text-[#EF4444]'
                          }`}
                        >
                          {positive ? '+' : ''}
                          {row.netVsHodlPct.toFixed(2)}%
                        </p>
                        <p className="caption-5 font-mono text-[#9B9B9B] mt-0.5">
                          {row.timeInRangePct.toFixed(0)}% in range
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* LP vs HODL Chart with CoinGecko attribution */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="caption-4 font-mono text-[#9B9B9B]">
                  CONCENTRATED LP + FEES VS HODL ({result.config.lookbackDays}D REAL OHLCV)
                </span>
                <CoinGeckoBadge compact />
              </div>
              <LpComparisonChart data={result.series} />
            </div>

            {/* Range Summary Footer */}
            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-5 grid grid-cols-1 md:grid-cols-3 gap-4 caption-2 font-mono">
              <div>
                <span className="text-[#9B9B9B] block caption-5">ENTRY PRICE</span>
                <span className="text-white">${result.initialPrice.toPrecision(5)}</span>
              </div>
              <div>
                <span className="text-[#9B9B9B] block caption-5">ACTIVE PRICE BOUNDS</span>
                <span className="text-white">
                  {result.config.rangePct === 0
                    ? 'Full AMM Range'
                    : `$${result.lowerBound.toPrecision(4)} to $${result.upperBound.toPrecision(4)}`}
                </span>
              </div>
              <div>
                <span className="text-[#9B9B9B] block caption-5">FINAL LP VALUE (WITH FEES)</span>
                <span className="text-[#4ADE80]">{formatUsd(result.finalLpValueUsd)}</span>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
