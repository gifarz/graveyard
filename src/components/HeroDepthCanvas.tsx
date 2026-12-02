import { useEffect, useRef } from 'react';

interface HeroDepthCanvasProps {
  className?: string;
}

/**
 * Full-bleed reactive vertical-slat orderbook & pool survival canvas.
 * Inspired by motionsites.ai vertical-slat contrast sweeps:
 * 120 vertical bars sweep in on load, react smoothly to cursor X/Y proximity,
 * and pause automatically via IntersectionObserver when offscreen.
 */
export function HeroDepthCanvas({ className = '' }: HeroDepthCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let isVisible = true;
    const startTime = performance.now();

    const mouse = { x: -9999, y: -9999, targetX: -9999, active: false };

    const BAR_COUNT = 108;
    const bars = Array.from({ length: BAR_COUNT }, (_, i) => {
      const s = Math.sin((i + 1) * 19.371) * 43758.5453;
      const frac = s - Math.floor(s);
      const norm = i / BAR_COUNT;
      // Left-to-right survival decay distribution with occasional breakout spikes
      const isSurvivor = norm < 0.22 || (i % 11 === 0 && frac > 0.42);
      const isDead = norm > 0.62 && !isSurvivor;
      const baseH = isSurvivor
        ? 0.34 + frac * 0.48
        : isDead
          ? 0.05 + frac * 0.14
          : 0.14 + frac * 0.28;
      return {
        isSurvivor,
        isDead,
        baseH,
        phase: frac * Math.PI * 2,
        speed: 0.0008 + frac * 0.001,
        delay: i * 9,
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
      mouse.targetX = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
      mouse.active =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: '20% 0px' }
    );
    observer.observe(canvas);

    const draw = (now: number) => {
      if (isVisible) {
        const rect = canvas.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        const elapsed = now - startTime;

        mouse.x += (mouse.targetX - mouse.x) * 0.12;
        ctx.clearRect(0, 0, w, h);

        // Architectural subtle grid lines
        ctx.strokeStyle = 'rgba(49, 49, 49, 0.38)';
        ctx.lineWidth = 1;
        for (let g = 1; g <= 4; g++) {
          const y = Math.floor((h * g) / 5) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        const step = w / BAR_COUNT;
        const baseBarW = Math.max(1.5, step * 0.36);

        for (let i = 0; i < BAR_COUNT; i++) {
          const b = bars[i];
          const progress = reducedMotion
            ? 1
            : Math.min(1, Math.max(0, (elapsed - b.delay) / 1100));
          const eased = 1 - Math.pow(1 - progress, 4);

          const xCenter = i * step + step * 0.5;
          let pointerBoost = 0;
          if (!reducedMotion && mouse.active) {
            const dist = Math.abs(xCenter - mouse.x);
            if (dist < 140) {
              pointerBoost = Math.pow(1 - dist / 140, 2) * 0.24;
            }
          }

          const wave = reducedMotion ? 0 : Math.sin(now * b.speed + b.phase) * 0.04;
          const totalNorm = Math.max(0.025, Math.min(0.94, (b.baseH + wave + pointerBoost) * eased));
          const barH = totalNorm * (h * 0.88);
          const barW = baseBarW * (1 + pointerBoost * 1.4);
          const x = xCenter - barW * 0.5;
          const y = h - barH;

          if (pointerBoost > 0.08) {
            ctx.fillStyle = b.isDead ? '#EF4444' : '#4ADE80';
          } else if (b.isSurvivor) {
            ctx.fillStyle = i < 10 ? 'rgba(255,255,255,0.82)' : 'rgba(74,222,128,0.68)';
          } else if (b.isDead) {
            ctx.fillStyle = 'rgba(239,68,68,0.48)';
          } else {
            ctx.fillStyle = 'rgba(63,63,70,0.42)';
          }

          ctx.fillRect(x, y, barW, barH);

          // Crisp cap tick at top of each vertical bar
          ctx.fillStyle = b.isDead
            ? 'rgba(239,68,68,0.9)'
            : b.isSurvivor
              ? '#FFFFFF'
              : 'rgba(155,155,155,0.5)';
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
      window.removeEventListener('pointermove', onPointerMove);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full h-full pointer-events-none ${className}`}
    />
  );
}
