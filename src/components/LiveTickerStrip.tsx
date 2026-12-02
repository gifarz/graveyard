import { useEffect, useState } from 'react';
import type { PoolSummary } from '../types/quant';
import { TokenAvatar } from './TokenAvatar';

/**
 * Live continuous marquee strip streaming real Solana pool snapshots from CoinGecko Onchain API.
 * Gives the landing page and terminal immediate live market pulse without fake numbers.
 */
export function LiveTickerStrip() {
  const [pools, setPools] = useState<PoolSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/pools?mode=mixed')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.pools)) {
          setPools((data.pools as PoolSummary[]).slice(0, 14));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  if (pools.length === 0) return null;

  const items = [...pools, ...pools];

  return (
    <div
      aria-label="Live Solana pool feed"
      className="w-full overflow-hidden border-t border-b border-[#272727] bg-[#000000] py-2.5"
    >
      <div className="marquee-track flex items-center gap-6 whitespace-nowrap w-max">
        {items.map((p, idx) => {
          const up = p.priceChange24h >= 0;
          return (
            <a
              key={`${p.address}-${idx}`}
              href={p.gtUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2.5 px-3 py-1 rounded-lg bg-[#181818] border border-[#272727] hover:border-[#313131] transition-colors duration-200"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  p.status === 'active'
                    ? 'bg-[#4ADE80]'
                    : p.status === 'dying'
                      ? 'bg-amber-400'
                      : 'bg-[#EF4444]'
                }`}
              />
              <TokenAvatar src={p.baseTokenImageUrl} symbol={p.baseTokenSymbol} size="sm" />
              <span className="caption-3 font-mono text-white">{p.baseTokenSymbol}</span>
              <span className="caption-5 font-mono text-[#9B9B9B] uppercase">{p.dex}</span>
              <span
                className={`caption-4 font-mono ${up ? 'text-[#4ADE80]' : 'text-[#EF4444]'}`}
              >
                {up ? '+' : ''}
                {p.priceChange24h.toFixed(1)}%
              </span>
              <span className="caption-5 font-mono text-[#9B9B9B]">
                ${p.reserveUsd >= 1000 ? `${(p.reserveUsd / 1000).toFixed(0)}K` : p.reserveUsd.toFixed(0)}
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
