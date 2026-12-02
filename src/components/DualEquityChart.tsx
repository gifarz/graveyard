import { useState } from 'react';
import type { EquityPoint } from '../types/quant';

interface DualEquityChartProps {
  data: EquityPoint[];
}

export function DualEquityChart({ data }: DualEquityChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length < 2) {
    return (
      <div className="h-64 flex items-center justify-center rounded-lg bg-[#000000] border border-[#272727] caption-2 text-[#9B9B9B]">
        Not enough trades to plot an equity curve.
      </div>
    );
  }

  const width = 760;
  const height = 260;
  const padX = 48;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const allVals = data.flatMap((d) => [d.realityEquity, d.survivorEquity]);
  const minVal = Math.min(...allVals) * 0.985;
  const maxVal = Math.max(...allVals) * 1.015;
  const span = Math.max(1, maxVal - minVal);

  const getX = (idx: number) => padX + (idx / (data.length - 1)) * innerW;
  const getY = (val: number) => padY + innerH - ((val - minVal) / span) * innerH;

  const realityPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.realityEquity).toFixed(1)}`)
    .join(' ');

  const survivorPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.survivorEquity).toFixed(1)}`)
    .join(' ');

  const last = data[data.length - 1];
  const realityPositive = last.realityEquity >= data[0].realityEquity;
  const activePoint = hoverIdx !== null ? data[hoverIdx] : last;

  return (
    <div className="rounded-xl bg-[#000000] border border-[#272727] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-4 caption-4 font-mono">
          <span className="inline-flex items-center gap-2 text-white">
            <span
              className="w-3 h-0.5"
              style={{ backgroundColor: realityPositive ? '#4ADE80' : '#EF4444' }}
            />
            Graveyard Reality: ${activePoint.realityEquity.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-2 text-[#9B9B9B]">
            <span className="w-3 h-0.5 bg-white opacity-70" />
            Survivors Only: ${activePoint.survivorEquity.toLocaleString()}
          </span>
        </div>
        <span className="caption-4 font-mono text-[#9B9B9B]">
          Step {activePoint.step} · {activePoint.label}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 md:h-64 overflow-visible"
        role="img"
        aria-label="Comparison chart of Graveyard Reality equity versus Survivors Only equity"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padY + innerH * t;
          const val = maxVal - span * t;
          return (
            <g key={t}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#272727" strokeWidth="1" />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                fill="#9B9B9B"
                fontSize="10"
                fontFamily="Geist Mono, monospace"
              >
                ${Math.round(val).toLocaleString()}
              </text>
            </g>
          );
        })}

        {/* Survivors Only dashed curve */}
        <path
          d={survivorPath}
          fill="none"
          stroke="#9B9B9B"
          strokeWidth="2"
          strokeDasharray="5 5"
        />

        {/* Graveyard Reality solid curve */}
        <path
          d={realityPath}
          fill="none"
          stroke={realityPositive ? '#4ADE80' : '#EF4444'}
          strokeWidth="2.5"
        />

        {/* Interactive hover hit zones */}
        {data.map((d, i) => {
          const x = getX(i);
          const colW = innerW / data.length;
          return (
            <g key={`${d.label}-${i}`}>
              {hoverIdx === i && (
                <>
                  <line x1={x} y1={padY} x2={x} y2={height - padY} stroke="#313131" strokeWidth="1" />
                  <circle
                    cx={x}
                    cy={getY(d.realityEquity)}
                    r="4"
                    fill={realityPositive ? '#4ADE80' : '#EF4444'}
                  />
                  <circle cx={x} cy={getY(d.survivorEquity)} r="3.5" fill="#FFFFFF" />
                </>
              )}
              <rect
                x={x - colW / 2}
                y={padY}
                width={colW}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
