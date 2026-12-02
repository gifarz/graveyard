import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowUpRight,
  ChartLineUp,
  Coins,
  Skull,
  Swap,
} from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

gsap.registerPlugin(ScrollTrigger);

const CARDS = [
  {
    index: '01',
    tag: 'MODE A // SURVIVORSHIP',
    icon: Skull,
    accent: '#EF4444',
    title: 'Include every dead pool',
    body: 'Most backtesters only scan tokens that survived. Graveyard preserves drained and collapsed Solana pools so your win rate reflects reality.',
    metricLabel: 'Biased vs Reality',
    metricVal: 'Live Cohort Delta',
    to: '/app?mode=backtest',
  },
  {
    index: '02',
    tag: 'MODE A // OHLCV ENGINE',
    icon: ChartLineUp,
    accent: '#4ADE80',
    title: 'Quantify your true edge',
    body: 'Replay take profit, stop loss, and rug liquidity floors candle by candle with conservative intrabar ordering on CoinGecko Onchain history.',
    metricLabel: 'Execution Order',
    metricVal: 'Rug > SL > TP',
    to: '/app?mode=backtest',
  },
  {
    index: '03',
    tag: 'MODE B // CLMM & DLMM',
    icon: Coins,
    accent: '#FFFFFF',
    title: 'Simulate concentrated LP math',
    body: 'Model Meteora, Raydium, and Orca positions using real volume and OHLCV to weigh active fee accrual directly against impermanent loss.',
    metricLabel: 'Supported Venues',
    metricVal: 'Meteora · Raydium · Orca',
    to: '/app?mode=lp',
  },
  {
    index: '04',
    tag: 'SOLANA // EXECUTION',
    icon: Swap,
    accent: '#4ADE80',
    title: 'Execute or share as a Blink',
    body: 'Connect Phantom, Solflare, or Backpack to swap surviving tokens via Jupiter v1, or copy a Solana Blink link to share setups directly on X.',
    metricLabel: 'Action Protocol',
    metricVal: 'Jupiter v1 + Blinks',
    to: '/app?mode=backtest',
  },
];

/**
 * Scroll-pinned editorial card fly-in stage inspired by motionsites.ai Section 3.
 * On desktop, pins the viewport while cards fly in sequentially with subtle seeded rotation
 * and settle into a crisp 2x2 quant matrix with interactive 3D tilt on hover.
 */
export function ScrollCardStage() {
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const el = stageRef.current;
    if (!el) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.fly-card', el);
      const heading = el.querySelector('.stage-heading');

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: el,
          start: 'top top',
          end: '+=190%',
          pin: true,
          scrub: 0.7,
          anticipatePin: 1,
        },
      });

      if (heading) {
        tl.fromTo(
          heading,
          { scale: 0.92, opacity: 0.35, y: 24 },
          { scale: 1, opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' },
          0
        );
      }

      const rotations = [-6, 5, -4, 6];
      cards.forEach((card, i) => {
        tl.fromTo(
          card,
          {
            xPercent: 45 + i * 10,
            yPercent: 35,
            rotate: rotations[i % rotations.length],
            opacity: 0,
            scale: 0.92,
          },
          {
            xPercent: 0,
            yPercent: 0,
            rotate: 0,
            opacity: 1,
            scale: 1,
            duration: 0.65,
            ease: 'power3.out',
          },
          0.18 + i * 0.24
        );
      });

      // Short final hold so user reads the settled grid before unpinning
      tl.to({}, { duration: 0.35 });
    });

    mm.add('(max-width: 1023px)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.fly-card', el);
      cards.forEach((card) => {
        gsap.fromTo(
          card,
          { y: 36, opacity: 0, scale: 0.96 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.7,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: card,
              start: 'top 85%',
              once: true,
            },
          }
        );
      });
    });

    return () => mm.revert();
  }, []);

  const handleCardMove = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: hover)').matches) return;
    const card = e.currentTarget;
    const rect = card.getBoundingClientRect();
    const rx = ((e.clientY - rect.top) / rect.height - 0.5) * -6;
    const ry = ((e.clientX - rect.left) / rect.width - 0.5) * 6;
    card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
  };

  const handleCardLeave = (e: React.MouseEvent<HTMLElement>) => {
    e.currentTarget.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px)';
  };

  return (
    <section
      ref={stageRef}
      aria-label="Core quant capabilities"
      className="min-h-screen bg-[#181818] px-4 md:px-8 py-20 flex flex-col justify-center overflow-hidden"
    >
      <div className="max-w-6xl mx-auto w-full">
        <div className="stage-heading max-w-[680px] mb-10">
          <p className="caption-4 font-mono uppercase tracking-widest text-[#9B9B9B] mb-3">
            Built for honest quant research
          </p>
          <h2 className="heading-2 text-white">
            Real onchain history instead of cherry picked winners
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.index}
                onMouseMove={handleCardMove}
                onMouseLeave={handleCardLeave}
                className="fly-card group rounded-2xl bg-[#000000] border border-[#272727] hover:border-[#313131] p-6 flex flex-col justify-between transition-transform duration-300 quant-transition will-change-transform"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <span className="caption-4 font-mono text-[#9B9B9B]">{card.tag}</span>
                    <div className="w-9 h-9 rounded-lg bg-[#181818] border border-[#272727] flex items-center justify-center">
                      <Icon size={18} style={{ color: card.accent }} />
                    </div>
                  </div>
                  <h3 className="title-1 text-white mb-2">{card.title}</h3>
                  <p className="body-6 text-[#9B9B9B]">{card.body}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-[#272727] flex items-center justify-between">
                  <div>
                    <p className="caption-5 font-mono text-[#9B9B9B] uppercase">{card.metricLabel}</p>
                    <p className="caption-3 font-mono text-white mt-0.5">{card.metricVal}</p>
                  </div>
                  <Link
                    to={card.to}
                    aria-label={`Open ${card.title} in terminal`}
                    className="w-9 h-9 rounded-full border border-[#313131] bg-[#181818] group-hover:bg-white group-hover:text-black text-white flex items-center justify-center transition-colors duration-300 quant-transition"
                  >
                    <ArrowUpRight size={16} weight="bold" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
