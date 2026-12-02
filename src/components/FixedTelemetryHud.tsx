import { useEffect, useState } from 'react';

/**
 * Fixed bottom-right telemetry equalizer & scroll progress indicator.
 * Appears only after scrolling past the hero so it never overlaps hero controls.
 */
export function FixedTelemetryHud() {
  const [scrollPct, setScrollPct] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafPending = false;

    const update = () => {
      rafPending = false;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const y = window.scrollY;
      setScrollPct(Math.min(100, Math.max(0, Math.round((y / max) * 100))));
      setVisible(y > 140);
    };

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`hidden md:flex fixed bottom-5 right-5 z-30 items-center gap-3 px-3 py-2 rounded-xl bg-[#181818]/90 backdrop-blur-md border border-[#272727] pointer-events-none transition-all duration-500 quant-transition ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      }`}
    >
      <span className="flex items-end gap-0.5 h-3.5">
        <span className="eq-bar w-0.5 h-3.5 bg-[#4ADE80]" style={{ animationDelay: '0ms' }} />
        <span className="eq-bar w-0.5 h-2.5 bg-white" style={{ animationDelay: '150ms' }} />
        <span className="eq-bar w-0.5 h-3 bg-[#4ADE80]" style={{ animationDelay: '300ms' }} />
        <span className="eq-bar w-0.5 h-2 bg-[#9B9B9B]" style={{ animationDelay: '450ms' }} />
        <span className="eq-bar w-0.5 h-3 bg-[#EF4444]" style={{ animationDelay: '600ms' }} />
      </span>
      <span className="caption-5 font-mono text-[#9B9B9B] tabular-nums">
        SOLANA ONCHAIN · {String(scrollPct).padStart(2, '0')}%
      </span>
    </div>
  );
}
