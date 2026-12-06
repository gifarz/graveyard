import { Link } from 'react-router-dom';
import { ArrowUpRight } from '@phosphor-icons/react';

export function Footer() {
  return (
    <footer className="border-t border-[#272727] bg-[#000000] px-4 md:px-8 py-12">
      <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <img src="/favicon.svg" alt="Graveyard mark" className="w-6 h-6 rounded" />
            <span className="title-3 text-white">Graveyard</span>
          </div>
          <p className="caption-2 text-[#9B9B9B] max-w-md">
            Solana long tail strategy backtester and concentrated LP simulator built for The Long Tail Hackathon.
          </p>
          <p className="caption-4 text-[#9B9B9B]">
            Market and onchain pool data powered by{' '}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-white underline underline-offset-4 hover:text-[#4ADE80] transition-colors duration-300"
            >
              CoinGecko API
            </a>
            . Swaps routed via Jupiter on Solana.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 caption-1 text-[#9B9B9B]">
          <Link to="/app?mode=backtest" className="hover:text-white transition-colors duration-300">
            Backtester
          </Link>
          <Link to="/app?mode=lp" className="hover:text-white transition-colors duration-300">
            LP Simulator
          </Link>
          <Link to="/methodology" className="hover:text-white transition-colors duration-300">
            Methodology
          </Link>
          <a
            href="https://www.coingecko.com/en/api/documentation"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-white transition-colors duration-300"
          >
            <span>CoinGecko Docs</span>
            <ArrowUpRight size={14} />
          </a>
          <Link to="/legal" className="hover:text-white transition-colors duration-300">
            Terms &amp; Privacy
          </Link>
        </div>
      </div>
    </footer>
  );
}
