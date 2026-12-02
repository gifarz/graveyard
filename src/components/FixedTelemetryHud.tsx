import { useEffect, useState } from 'react';

/**
 * Fixed bottom-left telemetry equalizer & scroll progress indicator inspired by motionsites.ai.
 * Updates via rAF-throttled scroll listener and hides gracefully on small mobile viewports.
 */
export function FixedTelemetryHud() {
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    let rafPending = false;

    const update = () => {
      rafPending = false;
      const doc = document.documentElement;
      const max = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
      setScrollPct(pct);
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
      className="hidden md:flex fixed bottom-5 left-5 z-30 items-center gap-3 px-3 py-2 rounded-xl bg-[#181818]/90 backdrop-blur-md border border-[#272727] pointer-events-none"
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
