import { useEffect, useState } from 'react';
import gsap from 'gsap';

/**
 * Fast, authoritative preloader curtain inspired by editorial motion sites.
 * Runs once per session (skipped under prefers-reduced-motion) so repeat visits stay instant.
 */
export function PreloaderSweep() {
  const [done, setDone] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    return sessionStorage.getItem('graveyard_intro_seen') === '1';
  });
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (done) return;

    const obj = { val: 0 };
    const tl = gsap.timeline({
      onComplete: () => {
        sessionStorage.setItem('graveyard_intro_seen', '1');
        setDone(true);
      },
    });

    tl.to(obj, {
      val: 100,
      duration: 0.75,
      ease: 'power3.out',
      onUpdate: () => setPct(Math.round(obj.val)),
    }).to('.preloader-curtain', {
      yPercent: -100,
      duration: 0.75,
      ease: 'power4.inOut',
    });

    return () => {
      tl.kill();
    };
  }, [done]);

  if (done) return null;

  return (
    <div
      aria-hidden="true"
      className="preloader-curtain fixed inset-0 z-50 bg-[#000000] border-b border-[#272727] flex flex-col justify-between p-6 md:p-10 pointer-events-none"
    >
      <div className="flex items-center justify-between caption-4 font-mono text-[#9B9B9B]">
        <span>GRAVEYARD // SOLANA QUANT ENGINE</span>
        <span>COINGECKO ONCHAIN FEED</span>
      </div>

      <div className="flex items-end justify-between">
        <div className="space-y-1">
          <p className="caption-4 font-mono text-[#4ADE80]">INDEXING LONG TAIL POOLS</p>
          <p className="heading-4 font-mono text-white">GRAVEYARD</p>
        </div>
        <span className="heading-1 font-mono text-white tabular-nums">
          {String(pct).padStart(3, '0')}%
        </span>
      </div>
    </div>
  );
}
