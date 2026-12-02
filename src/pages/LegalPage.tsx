import { Link } from 'react-router-dom';
import { ArrowLeft } from '@phosphor-icons/react';

export function LegalPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] text-white pt-32 pb-20 px-4 md:px-8">
      <div className="max-w-3xl mx-auto space-y-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2 caption-1 text-[#9B9B9B] hover:text-white transition-colors duration-300"
        >
          <ArrowLeft size={16} />
          <span>Back to overview</span>
        </Link>

        <h1 className="heading-2 text-white">Terms and Privacy</h1>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-4">
          <h2 className="title-1 text-white">Research tool disclaimer</h2>
          <p className="body-6 text-[#9B9B9B]">
            Graveyard is an experimental quantitative research and simulation interface built for
            The Long Tail Hackathon on Solana. Backtests and liquidity pool simulations rely on
            historical onchain OHLCV candles from CoinGecko API and do not guarantee future trading
            or LP returns. Nothing displayed constitutes financial advice.
          </p>
        </section>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-4">
          <h2 className="title-1 text-white">Privacy and wallet security</h2>
          <p className="body-6 text-[#9B9B9B]">
            Graveyard does not store private keys, seed phrases, or personal accounts. When you
            connect a Solana wallet to execute a Jupiter swap, transactions are constructed via
            Jupiter public routing and signed directly inside your browser wallet extension.
          </p>
        </section>
      </div>
    </main>
  );
}
