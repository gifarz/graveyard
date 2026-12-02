import { useEffect, useRef, useState } from 'react';

interface HeroDepthCanvasProps {
  className?: string;
}

/**
 * Framed interactive vertical-slat survival & liquidity depth canvas.
 * Lives cleanly inside the right-hand hero quant stage (never behind body copy),
 * responds smoothly to cursor hover with live bar inspection, and pauses when offscreen.
 */
export function HeroDepthCanvas({ className = '' }: HeroDepthCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    index: number;
    status: 'SURVIVOR' | 'DECAYING' | 'DRAINED';
    retentionPct: number;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let isVisible = true;
    const startTime = performance.now();

    const mouse = { x: -9999, targetX: -9999, active: false };

    const BAR_COUNT = 56;
    const bars = Array.from({ length: BAR_COUNT }, (_, i) => {
      const s = Math.sin((i + 1) * 19.371) * 43758.5453;
      const frac = s - Math.floor(s);
      const norm = i / BAR_COUNT;
      const isSurvivor = norm < 0.2 || (i % 9 === 0 && frac > 0.48);
      const isDead = norm > 0.56 && !isSurvivor;
      const baseH = isSurvivor
        ? 0.45 + frac * 0.42
        : isDead
          ? 0.06 + frac * 0.14
          : 0.18 + frac * 0.28;
      return {
        isSurvivor,
        isDead,
        baseH,
        retentionPct: Math.round(baseH * 100),
        phase: frac * Math.PI * 2,
        speed: 0.0009 + frac * 0.0008,
        delay: i * 12,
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

      const idx = Math.min(BAR_COUNT - 1, Math.max(0, Math.floor((localX / rect.width) * BAR_COUNT)));
      const b = bars[idx];
      if (b) {
        setHoveredInfo({
          index: idx + 1,
          status: b.isSurvivor ? 'SURVIVOR' : b.isDead ? 'DRAINED' : 'DECAYING',
          retentionPct: b.retentionPct,
        });
      }
    };

    const onPointerLeave = () => {
      mouse.active = false;
      mouse.targetX = -9999;
      setHoveredInfo(null);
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

        mouse.x += (mouse.targetX - mouse.x) * 0.18;
        ctx.clearRect(0, 0, w, h);

        // Crisp subtle horizontal gridlines
        ctx.strokeStyle = '#272727';
        ctx.lineWidth = 1;
        for (let g = 1; g <= 3; g++) {
          const y = Math.floor((h * g) / 4) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        const step = w / BAR_COUNT;
        const baseBarW = Math.max(3, step * 0.48);

        for (let i = 0; i < BAR_COUNT; i++) {
          const b = bars[i];
          const progress = reducedMotion
            ? 1
            : Math.min(1, Math.max(0, (elapsed - b.delay) / 950));
          const eased = 1 - Math.pow(1 - progress, 4);

          const xCenter = i * step + step * 0.5;
          let boost = 0;
          if (!reducedMotion && mouse.active) {
            const dist = Math.abs(xCenter - mouse.x);
            if (dist < 75) {
              boost = Math.pow(1 - dist / 75, 2) * 0.16;
            }
          }

          const wave = reducedMotion ? 0 : Math.sin(now * b.speed + b.phase) * 0.025;
          const normH = Math.max(0.04, Math.min(0.92, (b.baseH + wave + boost) * eased));
          const barH = normH * (h - 20);
          const x = xCenter - baseBarW * 0.5;
          const y = h - barH - 4;

          if (boost > 0.06) {
            ctx.fillStyle = b.isDead ? '#EF4444' : '#4ADE80';
          } else if (b.isSurvivor) {
            ctx.fillStyle = i < 6 ? '#FFFFFF' : '#4ADE80';
          } else if (b.isDead) {
            ctx.fillStyle = '#7F1D1D';
          } else {
            ctx.fillStyle = '#313131';
          }

          ctx.fillRect(x, y, baseBarW, barH);

          // Crisp top cap
          ctx.fillStyle = b.isDead
            ? '#EF4444'
            : b.isSurvivor
              ? '#FFFFFF'
              : '#71717A';
          ctx.fillRect(x, y, baseBarW, 2);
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
  }, []);

  return (
    <div className={`relative w-full h-full flex flex-col ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-3 caption-5 font-mono text-[#9B9B9B]">
        <span>
          {hoveredInfo
            ? `POOL #${String(hoveredInfo.index).padStart(2, '0')} · ${hoveredInfo.status} · ${hoveredInfo.retentionPct}% LIQ`
            : 'HOVER BARS TO INSPECT COHORT SURVIVAL'}
        </span>
        <span className="text-white">56 SOLANA POOLS</span>
      </div>
      <div className="relative flex-1 min-h-[220px]">
        <canvas
          ref={canvasRef}
          aria-label="Interactive Solana long tail pool survival chart"
          className="block w-full h-full cursor-crosshair"
        />
      </div>
    </div>
  );
}
