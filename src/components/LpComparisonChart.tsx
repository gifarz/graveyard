import { useState } from 'react';
import type { LpSimPoint } from '../types/quant';

interface LpComparisonChartProps {
  data: LpSimPoint[];
}

export function LpComparisonChart({ data }: LpComparisonChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (data.length < 2) {
    return (
      <div className="h-64 flex items-center justify-center rounded-lg bg-[#000000] border border-[#272727] caption-2 text-[#9B9B9B]">
        Not enough OHLCV points to plot LP simulation.
      </div>
    );
  }

  const width = 760;
  const height = 260;
  const padX = 52;
  const padY = 24;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const vals = data.flatMap((d) => [d.lpValueUsd, d.hodlValueUsd]);
  const minVal = Math.min(...vals) * 0.985;
  const maxVal = Math.max(...vals) * 1.015;
  const span = Math.max(1, maxVal - minVal);

  const getX = (idx: number) => padX + (idx / (data.length - 1)) * innerW;
  const getY = (val: number) => padY + innerH - ((val - minVal) / span) * innerH;

  const lpPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.lpValueUsd).toFixed(1)}`)
    .join(' ');
  const hodlPath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.hodlValueUsd).toFixed(1)}`)
    .join(' ');

  const active = hoverIdx !== null ? data[hoverIdx] : data[data.length - 1];
  const beatsHodl = active.lpValueUsd >= active.hodlValueUsd;

  return (
    <div className="rounded-xl bg-[#000000] border border-[#272727] p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-4 caption-4 font-mono">
          <span className="inline-flex items-center gap-2 text-white">
            <span
              className="w-3 h-0.5"
              style={{ backgroundColor: beatsHodl ? '#4ADE80' : '#EF4444' }}
            />
            LP + Fees: ${active.lpValueUsd.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-2 text-[#9B9B9B]">
            <span className="w-3 h-0.5 bg-white opacity-70" />
            HODL: ${active.hodlValueUsd.toLocaleString()}
          </span>
          <span className="text-[#4ADE80]">Fees: +${active.cumulativeFeesUsd.toLocaleString()}</span>
        </div>
        <div className="flex items-center gap-2 caption-4 font-mono">
          <span
            className={`px-2 py-0.5 rounded ${
              active.inRange ? 'bg-[#181818] text-[#4ADE80]' : 'bg-[#181818] text-[#EF4444]'
            }`}
          >
            {active.inRange ? 'IN RANGE' : 'OUT OF RANGE'}
          </span>
          <span className="text-[#9B9B9B]">{active.dateLabel}</span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 md:h-64 overflow-visible"
        role="img"
        aria-label="LP position value with fees versus HODL portfolio value over time"
      >
        {/* In-range status band at bottom */}
        {data.map((d, i) => {
          const x = getX(i);
          const w = innerW / Math.max(1, data.length - 1);
          return (
            <rect
              key={`band-${i}`}
              x={x - w / 2}
              y={height - 10}
              width={Math.max(2, w)}
              height={4}
              fill={d.inRange ? '#4ADE80' : '#EF4444'}
              opacity={0.75}
            />
          );
        })}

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

        <path d={hodlPath} fill="none" stroke="#9B9B9B" strokeWidth="2" strokeDasharray="5 5" />
        <path
          d={lpPath}
          fill="none"
          stroke={beatsHodl ? '#4ADE80' : '#EF4444'}
          strokeWidth="2.5"
        />

        {data.map((d, i) => {
          const x = getX(i);
          const colW = innerW / data.length;
          return (
            <g key={`pt-${i}`}>
              {hoverIdx === i && (
                <>
                  <line x1={x} y1={padY} x2={x} y2={height - padY} stroke="#313131" strokeWidth="1" />
                  <circle
                    cx={x}
                    cy={getY(d.lpValueUsd)}
                    r="4"
                    fill={beatsHodl ? '#4ADE80' : '#EF4444'}
                  />
                  <circle cx={x} cy={getY(d.hodlValueUsd)} r="3.5" fill="#FFFFFF" />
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
