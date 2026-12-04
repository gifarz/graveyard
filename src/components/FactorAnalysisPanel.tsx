import { useState } from 'react';
import { Funnel, Skull } from '@phosphor-icons/react';
import type { FactorAnalysis, FactorBucket } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';

interface FactorAnalysisPanelProps {
  analysis: FactorAnalysis;
}

type FactorTab = 'byDex' | 'byTop10Holders' | 'byAuthority' | 'byLiquidity';

const TABS: Array<{ id: FactorTab; label: string }> = [
  { id: 'byDex', label: 'By Launchpad / DEX' },
  { id: 'byTop10Holders', label: 'By Top 10 Holders' },
  { id: 'byAuthority', label: 'By Mint / Freeze Auth' },
  { id: 'byLiquidity', label: 'By Liquidity Tier' },
];

export function FactorAnalysisPanel({ analysis }: FactorAnalysisPanelProps) {
  const [tab, setTab] = useState<FactorTab>('byDex');
  const buckets: FactorBucket[] = analysis[tab] || [];
  const { filterImpact } = analysis;

  return (
    <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Skull size={16} className="text-[#EF4444]" />
            <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
              Factor Breakdown · {analysis.tokensEnriched} tokens enriched
            </p>
          </div>
          <h3 className="title-1 text-white mt-1">What predicted pool death?</h3>
        </div>
        <CoinGeckoBadge />
      </div>

      {/* Risk Filter Edge Callout when user enables pre-trade filters */}
      {filterImpact.poolsFilteredOut > 0 && (
        <div className="rounded-xl bg-[#000000] border border-[#313131] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Funnel size={18} className="text-[#4ADE80]" />
            <div>
              <p className="body-4 text-white">
                Risk filters skipped {filterImpact.poolsFilteredOut} high risk pools
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B]">
                Unfiltered cohort: {filterImpact.unfilteredReturnPct >= 0 ? '+' : ''}
                {filterImpact.unfilteredReturnPct.toFixed(2)}% → Filtered:{' '}
                {filterImpact.filteredReturnPct >= 0 ? '+' : ''}
                {filterImpact.filteredReturnPct.toFixed(2)}%
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-lg font-mono caption-3 border ${
              filterImpact.edgeGainedPct >= 0
                ? 'bg-[#181818] border-[#4ADE80] text-[#4ADE80]'
                : 'bg-[#181818] border-[#EF4444] text-[#EF4444]'
            }`}
          >
            {filterImpact.edgeGainedPct >= 0 ? '+' : ''}
            {filterImpact.edgeGainedPct.toFixed(2)}% filter edge
          </span>
        </div>
      )}

      {/* Factor Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3 py-1.5 rounded-lg caption-4 font-mono border cursor-pointer transition-colors duration-200 ${
              tab === t.id
                ? 'bg-white text-black border-white'
                : 'bg-[#000000] text-[#9B9B9B] border-[#272727] hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Factor Buckets */}
      <div className="space-y-3">
        {buckets.map((b) => (
          <div
            key={b.label}
            className="rounded-xl bg-[#000000] border border-[#272727] p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="body-4 text-white">{b.label}</span>
                <span className="caption-5 font-mono text-[#9B9B9B]">n={b.total}</span>
              </div>
              <div className="flex items-center gap-4 caption-4 font-mono">
                <span className="text-[#EF4444]">{b.deathRatePct.toFixed(0)}% dead</span>
                <span className="text-white">{b.winRatePct.toFixed(0)}% win</span>
                <span className={b.avgNetReturnPct >= 0 ? 'text-[#4ADE80]' : 'text-[#EF4444]'}>
                  {b.avgNetReturnPct >= 0 ? '+' : ''}
                  {b.avgNetReturnPct.toFixed(1)}% avg net
                </span>
              </div>
            </div>

            {/* Visual Death vs Survival Ratio Bar */}
            <div className="w-full h-2 rounded-full bg-[#272727] overflow-hidden flex">
              <div
                className="h-full bg-[#EF4444] transition-all duration-500"
                style={{ width: `${Math.min(100, b.deathRatePct)}%` }}
                title={`Death rate: ${b.deathRatePct}%`}
              />
              <div
                className="h-full bg-[#4ADE80] transition-all duration-500"
                style={{ width: `${Math.max(0, 100 - b.deathRatePct)}%` }}
                title={`Survival rate: ${(100 - b.deathRatePct).toFixed(1)}%`}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
