import { useEffect, useRef } from 'react';

interface ScanlineCanvasProps {
  className?: string;
}

/**
 * Data-driven vertical scanline / slat bar canvas inspired by editorial motion design.
 * Visualizes Solana long tail pool survival vs liquidity decay as crisp vertical bars
 * that sweep in via threshold contrast on load and pause automatically when offscreen.
 */
export function ScanlineCanvas({ className = '' }: ScanlineCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let isVisible = true;
    let startTime = performance.now();

    // Deterministic seeded bars representing living vs dead Solana long tail pools
    const BAR_COUNT = 72;
    const bars = Array.from({ length: BAR_COUNT }, (_, i) => {
      const seed = Math.sin((i + 1) * 12.9898) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const isSurvivor = i < 14 || (i % 7 === 0 && frac > 0.45);
      const targetHeight = isSurvivor
        ? 0.42 + frac * 0.48
        : 0.08 + frac * 0.24 * Math.max(0.2, 1 - i / BAR_COUNT);
      const decayPhase = frac * Math.PI * 2;
      return { isSurvivor, targetHeight, decayPhase, delay: i * 14 };
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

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

        ctx.clearRect(0, 0, w, h);

        // Subtle horizontal baseline grid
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
        const barW = Math.max(2, step * 0.46);

        for (let i = 0; i < BAR_COUNT; i++) {
          const b = bars[i];
          const progress = reducedMotion
            ? 1
            : Math.min(1, Math.max(0, (elapsed - b.delay) / 900));
          // Weighted deceleration curve approximation
          const eased = 1 - Math.pow(1 - progress, 4);

          const ambient = reducedMotion
            ? 0
            : Math.sin(now * 0.0012 + b.decayPhase) * 0.035;

          const normH = Math.max(0.03, Math.min(0.95, (b.targetHeight + ambient) * eased));
          const barH = normH * (h - 24);
          const x = i * step + (step - barW) * 0.5;
          const y = h - barH - 8;

          if (b.isSurvivor) {
            ctx.fillStyle = i < 8 ? '#FFFFFF' : '#4ADE80';
          } else {
            ctx.fillStyle = i > BAR_COUNT * 0.65 ? '#EF4444' : '#313131';
          }

          ctx.fillRect(x, y, barW, barH);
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
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Solana long tail liquidity survival scanline visualization"
      className={`block w-full h-full ${className}`}
    />
  );
}
