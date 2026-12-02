import { useEffect, useState } from 'react';
import gsap from 'gsap';
import Lenis from 'lenis';
import {
  ArrowRight,
  CaretDown,
  ChartLineUp,
  Coins,
  Database,
  Lightning,
  ShieldWarning,
  Skull,
  Swap,
} from '@phosphor-icons/react';
import { MagneticButton } from '../components/MagneticButton';
import { RevealSection } from '../components/RevealSection';
import { ScanlineCanvas } from '../components/ScanlineCanvas';
import { TaglineReveal } from '../components/TaglineReveal';

const BENEFITS = [
  {
    icon: Skull,
    title: 'Include every dead pool',
    detail:
      'Most backtesters only scan tokens that survived. Graveyard preserves drained and collapsed Solana pools so your win rate reflects reality.',
  },
  {
    icon: ChartLineUp,
    title: 'Quantify your survivorship delta',
    detail:
      'Compare naive survivor returns side by side against full cohort outcomes across take profit, stop loss, and liquidity rug floors.',
  },
  {
    icon: Coins,
    title: 'Simulate concentrated LP math',
    detail:
      'Model Meteora, Raydium, and Orca positions candle by candle using real CoinGecko OHLCV and volume to measure fees against impermanent loss.',
  },
  {
    icon: Swap,
    title: 'Execute or share as a Blink',
    detail:
      'Connect Phantom or Solflare to swap surviving tokens directly through Jupiter, or copy a Solana Blink link to share setups on X.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Select a real Solana cohort',
    body: 'Pull live active, newly launched, and dying Solana pools straight from CoinGecko Onchain API endpoints.',
  },
  {
    step: '02',
    title: 'Run rules on real OHLCV history',
    body: 'Replay candle by candle entries, exits, rug liquidity floors, or concentrated LP price ranges with zero fabricated data.',
  },
  {
    step: '03',
    title: 'Inspect the delta and act',
    body: 'Audit every winning and rugged pool on GeckoTerminal, swap survivors via Jupiter, or publish a Solana Blink.',
  },
];

const FAQS = [
  {
    q: 'Why does survivorship bias ruin Solana DEX backtests?',
    a: 'If you only test a strategy on trending tokens that still have deep liquidity today, you ignore the majority of newly launched pools that drained to zero. Your backtest looks profitable while the real strategy loses capital.',
  },
  {
    q: 'Where does Graveyard get its Solana pool and price data?',
    a: 'Every pool metric, reserve value, and OHLCV candle is fetched live through our server proxy from CoinGecko Onchain API (Analyst and Pro endpoints when configured, with automatic fallback to CoinGecko GeckoTerminal public endpoints). Nothing is fabricated.',
  },
  {
    q: 'How does the LP Position Simulator calculate fees and impermanent loss?',
    a: 'It applies concentrated liquidity math across each historical OHLCV candle, accruing fees only during candles where price stays inside your selected bounds while computing exact token rebalancing value against a matching HODL portfolio.',
  },
  {
    q: 'Which Solana DEX pools are supported?',
    a: 'Any Solana pool indexed by CoinGecko Onchain API, including Meteora DLMM, Raydium CLMM, Raydium AMM, Orca Whirlpools, and PumpSwap.',
  },
  {
    q: 'Do I need to connect a wallet to run backtests or simulations?',
    a: 'No. Both the Strategy Backtester and LP Position Simulator run immediately with zero login or wallet required. Connect Phantom, Solflare, or Backpack only when you want to sign a Jupiter swap.',
  },
  {
    q: 'Is my CoinGecko API key safe when self hosting?',
    a: 'Yes. All CoinGecko requests run strictly inside Cloudflare Pages Functions using the COINGECKO_API_KEY server environment variable with edge caching. Keys are never exposed in client bundles.',
  },
];

export function LandingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    // Lenis smooth scroll synced to GSAP ticker (motionsites.ai choreography)
    const lenis = new Lenis({
      duration: 1.15,
      smoothWheel: true,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Hero entrance stagger
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 28,
        opacity: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    });

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return (
    <main id="main-content" className="bg-[#000000] text-white">
      {/* HERO SECTION */}
      <section className="pt-32 pb-20 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-[680px]">
            <div className="hero-stagger inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#181818] border border-[#272727] mb-6">
              <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                <span className="eq-bar w-0.5 h-3 bg-[#4ADE80]" style={{ animationDelay: '0ms' }} />
                <span className="eq-bar w-0.5 h-2 bg-[#4ADE80]" style={{ animationDelay: '180ms' }} />
                <span className="eq-bar w-0.5 h-3 bg-[#4ADE80]" style={{ animationDelay: '360ms' }} />
              </span>
              <span className="caption-4 font-mono text-[#9B9B9B]">
                Powered by CoinGecko Onchain API &amp; Solana
              </span>
            </div>

            <h1 className="hero-stagger heading-1 hero-heading-gradient mb-6">
              Backtest Solana pools
              <br />
              including the dead ones
            </h1>

            <p className="hero-stagger body-3 text-[#9B9B9B] max-w-[680px] mb-8">
              Stop trusting strategies tested only on survivors. Graveyard replays real CoinGecko
              Solana pool history across living and drained markets, simulates concentrated LP fee
              yield against impermanent loss, and executes verified swaps through Jupiter.
            </p>

            <div className="hero-stagger flex flex-wrap items-center gap-4 mb-12">
              <MagneticButton to="/app" variant="primary">
                <span>Open live terminal</span>
                <ArrowRight size={16} weight="bold" />
              </MagneticButton>
              <span className="caption-2 text-[#9B9B9B]">
                Free to run. No wallet or signup required.
              </span>
            </div>
          </div>

          {/* Hero Visual: Scanline Data Canvas + 3-column hairline telemetry spec bar */}
          <div className="hero-stagger rounded-2xl bg-[#181818] border border-[#272727] p-2">
            <div className="rounded-lg bg-[#000000] border border-[#272727] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div className="flex items-center gap-3">
                  <Database size={18} className="text-[#4ADE80]" />
                  <span className="title-4 font-mono text-white">
                    SOLANA LONG TAIL SURVIVAL SCANNER
                  </span>
                </div>
                <div className="flex items-center gap-4 caption-4 font-mono text-[#9B9B9B]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-[#4ADE80]" />
                    Active liquidity
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-[#EF4444]" />
                    Drained pools
                  </span>
                </div>
              </div>

              <div className="h-56 md:h-72 w-full">
                <ScanlineCanvas />
              </div>

              {/* Asymmetric 3-column hairline spec strip */}
              <div className="mt-6 pt-6 border-t border-[#272727] grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="pl-3 border-l border-[#313131]">
                  <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                    Mode A
                  </p>
                  <p className="title-3 text-white mt-1">Strategy Backtester</p>
                  <p className="caption-2 text-[#9B9B9B] mt-1">
                    Survivors only vs full cohort reality
                  </p>
                </div>
                <div className="pl-3 border-l border-[#313131]">
                  <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                    Mode B
                  </p>
                  <p className="title-3 text-white mt-1">LP Position Simulator</p>
                  <p className="caption-2 text-[#9B9B9B] mt-1">
                    Meteora, Raydium, and Orca fee vs IL math
                  </p>
                </div>
                <div className="pl-3 border-l border-[#313131]">
                  <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                    Execution
                  </p>
                  <p className="title-3 text-white mt-1">Jupiter &amp; Solana Blinks</p>
                  <p className="caption-2 text-[#9B9B9B] mt-1">
                    Direct wallet swap and shareable action links
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MANDATORY WORD-BY-WORD TAGLINE REVEAL SECTION */}
      <TaglineReveal text="Every winning Solana chart hides dozens of drained pools that vanished before anyone ran a backtest. Measure the real edge before risking a single SOL." />

      {/* BENEFITS SECTION */}
      <RevealSection className="py-24 px-4 md:px-8">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-[680px] mb-12">
            <p className="caption-4 font-mono uppercase tracking-widest text-[#9B9B9B] mb-3">
              Built for honest quant research
            </p>
            <h2 className="heading-3 text-white">
              Real onchain history instead of cherry picked winners
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.title}
                  className="rounded-2xl bg-[#181818] border border-[#272727] p-6 hover:border-[#313131] transition-colors duration-300 quant-transition"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#272727] border border-[#313131] flex items-center justify-center mb-4">
                    <Icon size={20} className="text-white" />
                  </div>
                  <h3 className="title-1 text-white mb-2">{item.title}</h3>
                  <p className="body-6 text-[#9B9B9B]">{item.detail}</p>
                </article>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* HOW IT WORKS SECTION */}
      <RevealSection className="py-24 px-4 md:px-8 bg-[#181818] border-t border-b border-[#272727]">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-[680px] mb-12">
            <p className="caption-4 font-mono uppercase tracking-widest text-[#9B9B9B] mb-3">
              Workflow
            </p>
            <h2 className="heading-3 text-white">From raw pool history to verified execution</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((s) => (
              <div
                key={s.step}
                className="rounded-2xl bg-[#1F1F1F] border border-[#272727] p-6 flex flex-col justify-between"
              >
                <div>
                  <span className="caption-3 font-mono text-[#4ADE80]">{s.step}</span>
                  <h3 className="title-2 text-white mt-3 mb-2">{s.title}</h3>
                  <p className="body-6 text-[#9B9B9B]">{s.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </RevealSection>

      {/* ECOSYSTEM & DATA TRANSPARENCY PROOF */}
      <RevealSection className="py-24 px-4 md:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div>
            <p className="caption-4 font-mono uppercase tracking-widest text-[#9B9B9B] mb-3">
              Data integrity
            </p>
            <h2 className="heading-3 text-white mb-4">
              Zero fabricated numbers. Every candle verifiable onchain.
            </h2>
            <p className="body-3 text-[#9B9B9B] mb-6">
              Graveyard streams live Solana pool reserves, volume, and OHLCV candles through our
              Cloudflare edge proxy from CoinGecko Onchain API. Every simulated trade links
              directly to its live GeckoTerminal pool page so you can audit the exact price path.
            </p>
            <div className="flex flex-wrap gap-3">
              <span className="px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] caption-4 font-mono text-white">
                CoinGecko Onchain API
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] caption-4 font-mono text-white">
                Jupiter Swap v1
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] caption-4 font-mono text-white">
                Solana Actions / Blinks
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] caption-4 font-mono text-white">
                Cloudflare Edge Cache
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldWarning size={20} className="text-[#EF4444] shrink-0 mt-0.5" />
              <div>
                <p className="body-4 text-white">Conservative rug and stop loss ordering</p>
                <p className="caption-2 text-[#9B9B9B] mt-1">
                  Within every OHLCV candle, liquidity drain and stop loss thresholds are evaluated
                  before take profit so results never overstate fills.
                </p>
              </div>
            </div>
            <div className="border-t border-[#272727] pt-4 flex items-start gap-3">
              <Lightning size={20} className="text-[#4ADE80] shrink-0 mt-0.5" />
              <div>
                <p className="body-4 text-white">Exact concentrated liquidity equations</p>
                <p className="caption-2 text-[#9B9B9B] mt-1">
                  LP simulations compute virtual liquidity L, active fee accrual only inside your
                  price range, and exact impermanent loss relative to a matched HODL basket.
                </p>
              </div>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* FAQ SECTION */}
      <RevealSection className="py-24 px-4 md:px-8 border-t border-[#272727]">
        <div className="max-w-3xl mx-auto">
          <div className="mb-12">
            <p className="caption-4 font-mono uppercase tracking-widest text-[#9B9B9B] mb-3">
              Questions
            </p>
            <h2 className="heading-3 text-white">How Graveyard works under the hood</h2>
          </div>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-[#181818] border border-[#272727] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 p-5 text-left cursor-pointer hover:bg-[#1F1F1F] transition-colors duration-300"
                  >
                    <span className="title-3 text-white">{item.q}</span>
                    <CaretDown
                      size={18}
                      className={`text-[#9B9B9B] shrink-0 transition-transform duration-300 quant-transition ${
                        isOpen ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5">
                      <p className="body-6 text-[#9B9B9B]">{item.a}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </RevealSection>

      {/* FINAL CTA */}
      <RevealSection className="py-24 px-4 md:px-8 border-t border-[#272727] bg-[#131209]">
        <div className="max-w-[680px] mx-auto text-center">
          <h2 className="heading-2 text-white mb-4">Test your Solana thesis against reality</h2>
          <p className="body-3 text-[#9B9B9B] mb-8">
            Run a survivorship bias backtest or simulate a concentrated LP range on live CoinGecko
            Solana pool data in seconds.
          </p>
          <MagneticButton to="/app" variant="primary">
            <span>Open live terminal</span>
            <ArrowRight size={16} weight="bold" />
          </MagneticButton>
        </div>
      </RevealSection>
    </main>
  );
}
