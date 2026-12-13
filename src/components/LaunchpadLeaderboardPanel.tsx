import { useEffect, useState } from 'react';
import {
  ArrowClockwise,
  ArrowUpRight,
  Coins,
  RocketLaunch,
  ShieldWarning,
  Skull,
  Trophy,
} from '@phosphor-icons/react';
import type { LaunchpadLeaderboardResponse } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';
import { TokenAvatar } from './TokenAvatar';

interface LaunchpadLeaderboardPanelProps {
  onSimulateLp: (poolAddress: string) => void;
}

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(0)}`;
}

export function LaunchpadLeaderboardPanel({ onSimulateLp }: LaunchpadLeaderboardPanelProps) {
  const [data, setData] = useState<LaunchpadLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/launchpads');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load launchpad survival data.');
      setData(json as LaunchpadLeaderboardResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load launchpad leaderboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLeaderboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[0, 1, 2].map((k) => (
            <div key={k} className="h-24 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl bg-[#181818] border border-[#EF4444] p-6 flex items-start gap-3">
        <ShieldWarning size={20} className="text-[#EF4444] shrink-0 mt-0.5" />
        <div className="space-y-2">
          <p className="body-4 text-white">Launchpad scan failed</p>
          <p className="caption-2 text-[#9B9B9B]">{error}</p>
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            className="px-3 py-1.5 rounded-lg bg-white text-black button-sm cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const bestVenue = data.launchpads[0];
  const worstVenue = [...data.launchpads].sort((a, b) => b.drainedRatePct - a.drainedRatePct)[0];
  const totalSampled = data.launchpads.reduce((s, l) => s + l.poolsSampled, 0);

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <RocketLaunch size={18} className="text-[#4ADE80]" />
            <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
              {data.windowLabel}
            </p>
          </div>
          <h2 className="heading-5 text-white mt-1">Solana Launchpad Survival Leaderboard</h2>
          <p className="caption-5 font-mono text-[#9B9B9B] mt-1">{data.outcomeRule}</p>
        </div>
        <div className="flex items-center gap-3">
          <CoinGeckoBadge />
          <button
            type="button"
            onClick={() => void loadLeaderboard()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#000000] border border-[#272727] hover:border-white text-white button-sm cursor-pointer disabled:opacity-50"
          >
            <ArrowClockwise size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 3 Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#181818] border border-[#272727] p-5">
          <div className="flex items-center gap-2 caption-4 font-mono text-[#9B9B9B]">
            <Trophy size={15} className="text-[#4ADE80]" />
            <span>HIGHEST 7D SURVIVAL</span>
          </div>
          <p className="heading-5 text-white mt-1">{bestVenue?.name || '—'}</p>
          <p className="caption-4 font-mono text-[#4ADE80] mt-1">
            {bestVenue ? `${bestVenue.survivalRatePct.toFixed(1)}% survived (${bestVenue.survivorsCount}/${bestVenue.poolsSampled})` : '—'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#181818] border border-[#272727] p-5">
          <div className="flex items-center gap-2 caption-4 font-mono text-[#9B9B9B]">
            <Skull size={15} className="text-[#EF4444]" />
            <span>HIGHEST DRAIN RATE (&lt;$1K)</span>
          </div>
          <p className="heading-5 text-white mt-1">{worstVenue?.name || '—'}</p>
          <p className="caption-4 font-mono text-[#EF4444] mt-1">
            {worstVenue ? `${worstVenue.drainedRatePct.toFixed(1)}% drained (${worstVenue.drainedCount}/${worstVenue.poolsSampled})` : '—'}
          </p>
        </div>

        <div className="rounded-2xl bg-[#181818] border border-[#272727] p-5">
          <p className="caption-4 font-mono text-[#9B9B9B]">COHORT POOLS ANALYZED</p>
          <p className="heading-5 font-mono text-white mt-1">{totalSampled}</p>
          <p className="caption-4 font-mono text-[#9B9B9B] mt-1">
            Across {data.launchpads.length} Solana launch venues
          </p>
        </div>
      </div>

      {/* Venue Comparison Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {data.launchpads.map((lp, idx) => (
          <article
            key={lp.id}
            className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="caption-5 font-mono text-[#9B9B9B]">
                    RANK #{idx + 1} · {lp.poolsSampled} POOLS
                  </span>
                  <h3 className="title-1 text-white mt-0.5">{lp.name}</h3>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg font-mono caption-3 border ${
                    lp.survivalRatePct >= 20
                      ? 'bg-[#000000] border-[#4ADE80] text-[#4ADE80]'
                      : 'bg-[#000000] border-[#EF4444] text-[#EF4444]'
                  }`}
                >
                  {lp.survivalRatePct.toFixed(1)}% survived
                </span>
              </div>

              {/* Survival vs Drained Progress Bar */}
              <div className="space-y-1.5">
                <div className="flex justify-between caption-5 font-mono text-[#9B9B9B]">
                  <span className="text-[#4ADE80]">Survivors: {lp.survivalRatePct.toFixed(1)}%</span>
                  <span className="text-[#EF4444]">Drained &lt;$1K: {lp.drainedRatePct.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[#272727] overflow-hidden flex">
                  <div
                    className="h-full bg-[#4ADE80]"
                    style={{ width: `${Math.min(100, lp.survivalRatePct)}%` }}
                  />
                  <div
                    className="h-full bg-[#EF4444]"
                    style={{ width: `${Math.min(100 - lp.survivalRatePct, lp.drainedRatePct)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#000000] border border-[#272727] p-3">
                  <p className="caption-5 font-mono text-[#9B9B9B]">MEDIAN LIQUIDITY</p>
                  <p className="title-3 font-mono text-white mt-0.5">
                    {formatUsd(lp.medianLiquidityUsd)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#000000] border border-[#272727] p-3">
                  <p className="caption-5 font-mono text-[#9B9B9B]">AVG 24H VOLUME</p>
                  <p className="title-3 font-mono text-white mt-0.5">
                    {formatUsd(lp.avgVolume24hUsd)}
                  </p>
                </div>
              </div>
            </div>

            {lp.topSurvivor && (
              <div className="pt-4 border-t border-[#272727] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <TokenAvatar
                    src={lp.topSurvivor.imageUrl}
                    symbol={lp.topSurvivor.symbol}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="caption-5 font-mono text-[#9B9B9B]">TOP POOL IN COHORT</p>
                    <a
                      href={lp.topSurvivor.gtUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="body-5 text-white hover:underline inline-flex items-center gap-1 truncate"
                    >
                      <span>{lp.topSurvivor.name}</span>
                      <ArrowUpRight size={12} className="text-[#9B9B9B]" />
                    </a>
                    <p className="caption-5 font-mono text-[#4ADE80]">
                      {formatUsd(lp.topSurvivor.reserveUsd)} TVL
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSimulateLp(lp.topSurvivor!.address)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#000000] border border-[#313131] hover:border-white text-white caption-4 cursor-pointer"
                >
                  <Coins size={13} className="text-[#4ADE80]" />
                  <span>Sim LP</span>
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
