import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import {
  ArrowDown,
  ArrowRight,
  CaretDown,
  Database,
  Lightning,
  ShieldWarning,
} from '@phosphor-icons/react';
import { FixedTelemetryHud } from '../components/FixedTelemetryHud';
import { HeroDepthCanvas } from '../components/HeroDepthCanvas';
import { LiveTickerStrip } from '../components/LiveTickerStrip';
import { MagneticButton } from '../components/MagneticButton';
import { PreloaderSweep } from '../components/PreloaderSweep';
import { RevealSection } from '../components/RevealSection';
import { ScrollCardStage } from '../components/ScrollCardStage';
import { SlatTransitionBand } from '../components/SlatTransitionBand';
import { TaglineReveal } from '../components/TaglineReveal';

gsap.registerPlugin(ScrollTrigger);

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
  const heroTriggerRef = useRef<HTMLDivElement | null>(null);
  const heroFrameRef = useRef<HTMLDivElement | null>(null);
  const stepsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    // Lenis smooth scroll wired directly to GSAP ticker & ScrollTrigger (motionsites.ai architecture)
    const lenis = new Lenis({
      duration: 1.2,
      smoothWheel: true,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    });

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Staggered editorial hero entrance
      gsap.from('.hero-word', {
        yPercent: 110,
        opacity: 0,
        duration: 1.05,
        stagger: 0.08,
        delay: 0.25,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.from('.hero-fade', {
        y: 26,
        opacity: 0,
        duration: 0.95,
        stagger: 0.1,
        delay: 0.45,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.from('.hero-orbit-cta', {
        scale: 0,
        rotate: -24,
        opacity: 0,
        duration: 1.0,
        delay: 0.65,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      // Sticky Hero Viewport Compression on desktop (motionsites.ai Section 1 choreography)
      if (heroTriggerRef.current && heroFrameRef.current && window.innerWidth >= 1024) {
        const heroTl = gsap.timeline({
          scrollTrigger: {
            trigger: heroTriggerRef.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.6,
          },
        });

        heroTl
          .to(
            '.hero-copy-block',
            {
              yPercent: -24,
              opacity: 0.25,
              ease: 'none',
            },
            0
          )
          .to(
            heroFrameRef.current,
            {
              scale: 0.88,
              borderRadius: '28px',
              ease: 'power2.out',
            },
            0.2
          );
      }

      // Staggered 3-step cards entrance
      if (stepsRef.current) {
        gsap.from('.step-card', {
          y: 40,
          opacity: 0,
          duration: 0.85,
          stagger: 0.14,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: stepsRef.current,
            start: 'top 80%',
            once: true,
          },
        });
      }
    });

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return (
    <main id="main-content" className="bg-[#000000] text-white">
      <PreloaderSweep />
      <FixedTelemetryHud />

      {/* CHAPTER 1: STICKY VIEWPORT-COMPRESSING HERO WITH REACTIVE VERTICAL SLAT CANVAS */}
      <div ref={heroTriggerRef} className="relative lg:h-[165vh] bg-[#131209]">
        <div className="lg:sticky lg:top-0 lg:h-screen flex items-center justify-center overflow-hidden">
          <div
            ref={heroFrameRef}
            className="relative w-full min-h-screen lg:h-full bg-[#000000] border border-[#272727] overflow-hidden flex flex-col justify-between pt-28 pb-10 px-4 md:px-10 will-change-transform"
          >
            {/* Full-bleed reactive vertical-bar depth canvas */}
            <div className="absolute inset-0 z-0 opacity-80">
              <HeroDepthCanvas />
            </div>

            {/* Foreground editorial content */}
            <div className="relative z-10 max-w-6xl mx-auto w-full flex-1 flex flex-col justify-between">
              <div className="max-w-[680px] hero-copy-block pt-4 md:pt-10">
                <div className="hero-fade inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#181818]/90 backdrop-blur-md border border-[#272727] mb-6">
                  <Database size={14} className="text-[#4ADE80]" />
                  <span className="caption-4 font-mono text-[#9B9B9B]">
                    SOLANA LONG TAIL QUANT ENGINE · COINGECKO ONCHAIN API
                  </span>
                </div>

                <h1 className="heading-1 hero-heading-gradient mb-6">
                  <span className="block overflow-hidden pb-1">
                    <span className="hero-word inline-block">Backtest Solana pools</span>
                  </span>
                  <span className="block overflow-hidden pb-1">
                    <span className="hero-word inline-block">including the dead ones</span>
                  </span>
                </h1>

                <p className="hero-fade body-3 text-[#9B9B9B] max-w-[580px] mb-8">
                  Stop trusting strategies tested only on survivors. Graveyard replays real
                  CoinGecko Solana pool history across living and drained markets, models
                  concentrated LP fees against impermanent loss, and executes verified swaps through
                  Jupiter.
                </p>

                <div className="hero-fade flex flex-wrap items-center gap-4">
                  <MagneticButton to="/app" variant="primary">
                    <span>Open live terminal</span>
                    <ArrowRight size={16} weight="bold" />
                  </MagneticButton>
                  <span className="caption-2 text-[#9B9B9B]">
                    Free to run. No wallet or signup required.
                  </span>
                </div>
              </div>

              {/* Bottom Editorial Spec Bar (motionsites.ai asymmetric 3-column hairline bar) */}
              <div className="hero-fade mt-12 pt-6 border-t border-[#272727] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="hidden lg:flex items-center gap-3">
                  <a
                    href="#thesis"
                    aria-label="Scroll to thesis"
                    className="hero-orbit-cta w-12 h-12 rounded-full bg-[#181818]/90 border border-[#313131] hover:bg-white hover:text-black text-white flex items-center justify-center transition-colors duration-300 quant-transition"
                  >
                    <ArrowDown size={18} weight="bold" />
                  </a>
                  <span className="caption-4 font-mono text-[#9B9B9B] uppercase tracking-wider">
                    Scroll to explore
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 bg-[#000000]/80 backdrop-blur-md rounded-xl p-4 border border-[#272727]">
                  <div className="pl-3 border-l border-[#313131]">
                    <p className="caption-5 font-mono uppercase tracking-wider text-[#9B9B9B]">
                      Mode A
                    </p>
                    <p className="title-4 text-white mt-0.5">Strategy Backtester</p>
                    <p className="caption-5 text-[#9B9B9B] mt-0.5">
                      Survivors vs full cohort delta
                    </p>
                  </div>
                  <div className="pl-3 border-l border-[#313131]">
                    <p className="caption-5 font-mono uppercase tracking-wider text-[#9B9B9B]">
                      Mode B
                    </p>
                    <p className="title-4 text-white mt-0.5">LP Position Simulator</p>
                    <p className="caption-5 text-[#9B9B9B] mt-0.5">
                      Meteora, Raydium, Orca math
                    </p>
                  </div>
                  <div className="pl-3 border-l border-[#313131]">
                    <p className="caption-5 font-mono uppercase tracking-wider text-[#9B9B9B]">
                      Execution
                    </p>
                    <p className="title-4 text-white mt-0.5">Jupiter &amp; Blinks</p>
                    <p className="caption-5 text-[#9B9B9B] mt-0.5">
                      Wallet swap &amp; X action links
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LIVE SOLANA POOL TICKER MARQUEE */}
      <LiveTickerStrip />

      {/* CHAPTER 2: MANDATORY WORD-BY-WORD SCROLL-SCRUBBED TAGLINE REVEAL */}
      <div id="thesis">
        <TaglineReveal text="Every winning Solana chart hides dozens of drained pools that vanished before anyone ran a backtest. Measure the real edge before risking a single SOL." />
      </div>

      {/* SEAMLESS WAVY VERTICAL-SLAT TRANSITION BAND */}
      <SlatTransitionBand fromColor="#000000" toColor="#181818" />

      {/* CHAPTER 3: PINNED SCROLL-SCRUBBED QUANT CARD FLY-IN STAGE */}
      <ScrollCardStage />

      {/* SEAMLESS WAVY VERTICAL-SLAT TRANSITION BAND (INVERTED) */}
      <SlatTransitionBand fromColor="#000000" toColor="#181818" invert />

      {/* CHAPTER 4: HOW IT WORKS (STAGGERED SCROLL REVEAL) */}
      <section className="py-24 px-4 md:px-8 bg-[#000000]">
        <div ref={stepsRef} className="max-w-6xl mx-auto">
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
                className="step-card rounded-2xl bg-[#181818] border border-[#272727] hover:border-[#313131] p-6 flex flex-col justify-between transition-colors duration-300"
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
      </section>

      {/* DATA INTEGRITY & PARTNER PROOF */}
      <RevealSection className="py-24 px-4 md:px-8 border-t border-[#272727] bg-[#000000]">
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
