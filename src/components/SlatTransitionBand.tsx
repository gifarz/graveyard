import { useEffect, useRef } from 'react';

interface SlatTransitionBandProps {
  fromColor?: string;
  toColor?: string;
  invert?: boolean;
}

/**
 * Seamless wavy vertical-slat transition strip inspired by motionsites.ai's 26vh slat band.
 * Replaces hard horizontal seams between chapters with 120 vertical bars whose widths thicken
 * organically as the band scrolls through the viewport.
 */
export function SlatTransitionBand({
  fromColor = '#000000',
  toColor = '#181818',
  invert = false,
}: SlatTransitionBandProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let isVisible = false;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (time: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      ctx.fillStyle = fromColor;
      ctx.fillRect(0, 0, w, h);

      const cols = 96;
      const rows = 18;
      const colW = w / cols;
      const rowH = h / rows;

      ctx.fillStyle = toColor;
      for (let c = 0; c < cols; c++) {
        const wave = Math.sin(c * 0.22 + (reduced ? 0 : time * 0.0007)) * 0.14;
        for (let r = 0; r < rows; r++) {
          const yNorm = invert ? 1 - r / rows : r / rows;
          const density = Math.min(1, Math.max(0, yNorm + wave));
          const barW = colW * density;
          if (barW > 0.35) {
            ctx.fillRect(c * colW + (colW - barW) * 0.5, r * rowH, barW, rowH + 0.6);
          }
        }
      }
    };

    resize();
    drawFrame(0);
    window.addEventListener('resize', resize);

    const observer = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? false;
      },
      { rootMargin: '15% 0px' }
    );
    observer.observe(canvas);

    const loop = (t: number) => {
      if (isVisible) drawFrame(t);
      if (!reduced) rafId = requestAnimationFrame(loop);
    };

    if (!reduced) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      observer.disconnect();
    };
  }, [fromColor, toColor, invert]);

  return (
    <div aria-hidden="true" className="w-full h-24 md:h-32 overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
