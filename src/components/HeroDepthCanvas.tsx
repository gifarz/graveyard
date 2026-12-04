import { useEffect, useRef, useState } from 'react';
import type { HeroCohortPool, HeroCohortResponse } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';

interface HeroDepthCanvasProps {
  className?: string;
}

function formatReserve(usd: number): string {
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(2)}M`;
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(1)}K`;
  return `$${usd.toFixed(0)}`;
}

/**
 * Real-data vertical-slat survival scanner powered live by /api/hero-cohort
 * (CoinGecko Pro Megafilter 48h-120h Solana launch cohort). Zero fabricated bars.
 */
export function HeroDepthCanvas({ className = '' }: HeroDepthCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cohort, setCohort] = useState<HeroCohortResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredPool, setHoveredPool] = useState<HeroCohortPool | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/hero-cohort')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HeroCohortResponse | null) => {
        if (!cancelled && data && Array.isArray(data.pools) && data.pools.length > 0) {
          setCohort(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !cohort || cohort.pools.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let isVisible = true;
    const startTime = performance.now();
    const mouse = { x: -9999, targetX: -9999, active: false };

    const pools = cohort.pools;
    // Log-scale liquidity height so both $2M survivors and $500 drained pools are legible
    const maxLog = Math.max(
      1,
      ...pools.map((p) => Math.log10(Math.max(10, p.reserveUsd)))
    );

    const bars = pools.map((p, i) => {
      const logNorm = Math.log10(Math.max(10, p.reserveUsd)) / maxLog;
      const baseH = Math.max(0.05, Math.min(0.92, logNorm));
      return {
        pool: p,
        baseH,
        delay: i * 14,
      };
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      mouse.targetX = localX;
      mouse.active = true;

      const idx = Math.min(
        bars.length - 1,
        Math.max(0, Math.floor((localX / rect.width) * bars.length))
      );
      setHoveredPool(bars[idx]?.pool || null);
    };

    const onPointerLeave = () => {
      mouse.active = false;
      mouse.targetX = -9999;
      setHoveredPool(null);
    };

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave);

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: '15% 0px' }
    );
    observer.observe(canvas);

    const draw = (now: number) => {
      if (isVisible) {
        const rect = canvas.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        const elapsed = now - startTime;

        mouse.x += (mouse.targetX - mouse.x) * 0.2;
        ctx.clearRect(0, 0, w, h);

        ctx.strokeStyle = '#272727';
        ctx.lineWidth = 1;
        for (let g = 1; g <= 3; g++) {
          const y = Math.floor((h * g) / 4) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        const step = w / bars.length;
        const barW = Math.max(3, step * 0.52);

        for (let i = 0; i < bars.length; i++) {
          const b = bars[i];
          const progress = reducedMotion
            ? 1
            : Math.min(1, Math.max(0, (elapsed - b.delay) / 850));
          const eased = 1 - Math.pow(1 - progress, 4);

          const xCenter = i * step + step * 0.5;
          let boost = 0;
          if (!reducedMotion && mouse.active) {
            const dist = Math.abs(xCenter - mouse.x);
            if (dist < 64) {
              boost = Math.pow(1 - dist / 64, 2) * 0.1;
            }
          }

          const normH = Math.max(0.04, Math.min(0.95, (b.baseH + boost) * eased));
          const barH = normH * (h - 16);
          const x = xCenter - barW * 0.5;
          const y = h - barH - 4;

          const isSurv = b.pool.status === 'SURVIVOR';
          const isDead = b.pool.status === 'DRAINED';

          if (boost > 0.05) {
            ctx.fillStyle = isDead ? '#EF4444' : '#4ADE80';
          } else if (isSurv) {
            ctx.fillStyle = '#4ADE80';
          } else if (isDead) {
            ctx.fillStyle = '#7F1D1D';
          } else {
            ctx.fillStyle = '#52525B';
          }

          ctx.fillRect(x, y, barW, barH);

          ctx.fillStyle = isDead ? '#EF4444' : isSurv ? '#FFFFFF' : '#A1A1AA';
          ctx.fillRect(x, y, barW, 2);
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      observer.disconnect();
    };
  }, [cohort]);

  return (
    <div className={`relative w-full h-full flex flex-col ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 caption-5 font-mono text-[#9B9B9B]">
        <span className="truncate">
          {hoveredPool
            ? `${hoveredPool.symbol} (${hoveredPool.dex.toUpperCase()}) · ${hoveredPool.status} · ${formatReserve(hoveredPool.reserveUsd)} LIQ`
            : cohort
              ? `${cohort.survivalRatePct}% SURVIVED · ${cohort.drainedCount} DRAINED OF ${cohort.totalSampled} REAL POOLS`
              : 'LOADING LIVE 48H–120H SOLANA LAUNCH COHORT...'}
        </span>
        <CoinGeckoBadge compact />
      </div>

      <div className="relative flex-1 min-h-[210px]">
        {loading ? (
          <div className="w-full h-full rounded-lg bg-[#181818] animate-pulse" />
        ) : cohort ? (
          <canvas
            ref={canvasRef}
            aria-label="Live Solana 48h to 120h launch cohort liquidity survival chart"
            className="block w-full h-full cursor-crosshair"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center caption-4 font-mono text-[#9B9B9B]">
            Open the terminal to replay live CoinGecko cohorts.
          </div>
        )}
      </div>

      {cohort && (
        <p className="mt-2 caption-5 font-mono text-[#9B9B9B]">
          Live sample: {cohort.windowLabel} (log liquidity scale)
        </p>
      )}
    </div>
  );
}
