import { useEffect, useRef, useState } from 'react';

interface TaglineRevealProps {
  text: string;
}

/**
 * Mandatory scroll-scrubbed word-by-word tagline reveal (B11 + motionsites.ai Section 2 pattern).
 * Words start at 28% opacity and illuminate sequentially to 100% white in reading order
 * using rAF-throttled scroll tracking, with full instant visibility under prefers-reduced-motion.
 */
export function TaglineReveal({ text }: TaglineRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const words = text.split(' ');
  const [activeCount, setActiveCount] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setReduced(true);
      setActiveCount(words.length);
      return;
    }

    let rafPending = false;

    const updateProgress = () => {
      rafPending = false;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const start = vh * 0.85;
      const end = vh * 0.32;
      const raw = (start - rect.top) / (start - end);
      const clamped = Math.min(1, Math.max(0, raw));
      setActiveCount(Math.round(clamped * words.length));
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [words.length]);

  return (
    <section
      ref={containerRef}
      aria-label="Core thesis"
      className="py-24 px-4 md:px-8 border-t border-b border-[#272727] bg-[#000000]"
    >
      <div className="max-w-[680px] mx-auto">
        <p className="caption-4 uppercase tracking-widest text-[#9B9B9B] mb-6 font-mono">
          The survivorship trap
        </p>
        <h2 className="heading-3 leading-snug">
          {words.map((word, idx) => {
            const isLit = reduced || idx < activeCount;
            return (
              <span
                key={`${word}-${idx}`}
                className="inline-block mr-[0.28em] transition-opacity duration-500 quant-transition"
                style={{ opacity: isLit ? 1 : 0.28 }}
              >
                {word}
              </span>
            );
          })}
        </h2>
      </div>
    </section>
  );
}
