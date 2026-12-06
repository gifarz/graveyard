import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, ShieldWarning } from '@phosphor-icons/react';
import { CoinGeckoBadge } from '../components/CoinGeckoBadge';

export function MethodologyPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#000000] text-white pt-32 pb-20 px-4 md:px-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            to="/app"
            className="inline-flex items-center gap-2 caption-1 text-[#9B9B9B] hover:text-white transition-colors duration-300"
          >
            <ArrowLeft size={16} />
            <span>Back to terminal</span>
          </Link>
          <CoinGeckoBadge />
        </div>

        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#181818] border border-[#272727] caption-5 font-mono text-[#4ADE80]">
            <BookOpen size={13} />
            <span>QUANT METHODOLOGY &amp; ASSUMPTIONS</span>
          </div>
          <h1 className="heading-2 text-white">How Graveyard computes real edge</h1>
          <p className="body-3 text-[#9B9B9B] max-w-2xl">
            Every number in Graveyard is computed deterministically from live CoinGecko Onchain API
            responses. Below are the exact cohort rules, execution cost formulas, concentrated LP
            equations, and known limitations.
          </p>
        </div>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
          <h2 className="title-1 text-white">1. Launch anchored cohort sampling</h2>
          <p className="body-6 text-[#9B9B9B]">
            Instead of scanning pools that are trending today, Mode A queries CoinGecko Pro
            Megafilter (<code className="text-white">/onchain/pools/megafilter</code>) across
            historical launch windows (<code className="text-white">pool_created_hour_min</code> to{' '}
            <code className="text-white">pool_created_hour_max</code>) sorted chronologically by{' '}
            <code className="text-white">pool_created_at_desc</code>, paired with same window
            survivors. Entry is anchored to <code className="text-white">pool_created_at + entryDelayHours</code>{' '}
            using 120 hour chronological OHLCV history.
          </p>
        </section>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
          <h2 className="title-1 text-white">2. Explicit survivor vs dead outcome rule</h2>
          <p className="body-6 text-[#9B9B9B]">
            Every pool in the cohort is labeled deterministically at evaluation time:
          </p>
          <div className="rounded-xl bg-[#000000] border border-[#272727] p-4 font-mono caption-2 text-white">
            SURVIVOR ⇔ reserve_in_usd ≥ rugLiquidityFloorUsd AND volume_24h_usd ≥ $500
          </div>
          <p className="body-6 text-[#9B9B9B]">
            Pools that drained below the liquidity floor inside their launch hour and only produced
            zero or one hourly OHLCV candle are recorded explicitly as{' '}
            <code className="text-[#EF4444]">RUG LIQUIDITY</code> exits rather than silently dropped
            (dropping thin dead pools would reintroduce survivorship bias).
          </p>
        </section>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
          <h2 className="title-1 text-white">3. Conservative exit ordering and execution costs</h2>
          <p className="body-6 text-[#9B9B9B]">
            Within each hourly OHLCV candle, Graveyard checks exit triggers in conservative order:{' '}
            <strong className="text-white">Rug collapse (−85%) → Stop loss → Take profit</strong>.
            Net PnL deducts three real world costs from Gross PnL:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 body-6 text-[#9B9B9B]">
            <li>
              <strong className="text-white">Venue round trip fee:</strong> Pump.fun 2.0%, Meteora
              and Orca 0.6%, PumpSwap and Raydium 0.5%.
            </li>
            <li>
              <strong className="text-white">Constant product price impact:</strong>{' '}
              <code className="text-white">size / (reserve / 2 + size)</code> evaluated on both
              entry and exit reserves (capped at 45%).
            </li>
            <li>
              <strong className="text-white">Exit slippage penalty:</strong> +18% on rug exits,
              +3.5% on stop loss exits, +0.5% on normal exits.
            </li>
          </ul>
          <p className="body-6 text-[#9B9B9B]">
            The <strong className="text-white">Survivorship Bias Delta</strong> equals{' '}
            <code className="text-white">Survivors Only Net Return − Graveyard Reality Net Return</code>,
            accompanied by a 400 resample deterministic bootstrap 95% confidence interval.
          </p>
        </section>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
          <h2 className="title-1 text-white">4. Concentrated LP math and Optimal Range Matrix</h2>
          <p className="body-6 text-[#9B9B9B]">
            Mode B computes virtual liquidity <code className="text-white">L</code> around initial
            price <code className="text-white">P0</code> across bounds{' '}
            <code className="text-white">[Pa, Pb]</code> using standard CLMM equations. For each
            historical OHLCV candle:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 body-6 text-[#9B9B9B]">
            <li>
              Fees accrue <strong className="text-white">only</strong> during candles where{' '}
              <code className="text-white">Pa ≤ close ≤ Pb</code>, scaled by pool share and
              capital efficiency multiplier (capped at 12x).
            </li>
            <li>
              Position inventory rebalances continuously along{' '}
              <code className="text-white">√P</code> (100% base token below{' '}
              <code className="text-white">Pa</code>, 100% quote above{' '}
              <code className="text-white">Pb</code>) and is compared against a matching initial
              HODL basket to isolate exact Impermanent Loss.
            </li>
            <li>
              All five range widths (<code className="text-white">±5%, ±10%, ±15%, ±30%, Full</code>)
              are evaluated on the same OHLCV pull with zero extra API calls to surface the optimal
              historical range.
            </li>
          </ul>
        </section>

        <section className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldWarning size={18} className="text-[#EF4444]" />
            <h2 className="title-1 text-white">5. Known limitations</h2>
          </div>
          <ul className="list-disc pl-5 space-y-1.5 body-6 text-[#9B9B9B]">
            <li>
              Cloudflare Pages Functions enforce a 50 subrequest limit per HTTP invocation, so each
              live backtest replays up to 18 interleaved pools (OHLCV + Token Info) per run.
            </li>
            <li>
              Token holder distribution (<code className="text-white">/tokens/&#123;addr&#125;/info</code>)
              reflects current onchain state rather than point in time launch snapshots; treat the
              factor panel as correlative signal rather than strictly lookahead free proof.
            </li>
            <li>
              LP fee simulation assumes constant pool TVL over the lookback window and does not
              model MEV sandwiching or Solana priority fee spikes.
            </li>
          </ul>
        </section>

        <div className="pt-4">
          <Link
            to="/app"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] transition-colors duration-200"
          >
            <span>Open live terminal</span>
            <ArrowRight size={16} weight="bold" />
          </Link>
        </div>
      </div>
    </main>
  );
}
