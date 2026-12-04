import { ArrowUpRight } from '@phosphor-icons/react';

interface CoinGeckoBadgeProps {
  compact?: boolean;
}

export function CoinGeckoBadge({ compact = false }: CoinGeckoBadgeProps) {
  return (
    <a
      href="https://www.coingecko.com/en/api"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#000000] border border-[#272727] hover:border-[#4ADE80] caption-5 font-mono text-[#9B9B9B] hover:text-white transition-colors duration-200"
    >
      <span className="w-2 h-2 rounded-full bg-[#8DC63F]" aria-hidden="true" />
      <span>{compact ? 'CoinGecko API' : 'Data by CoinGecko'}</span>
      <ArrowUpRight size={11} />
    </a>
  );
}
