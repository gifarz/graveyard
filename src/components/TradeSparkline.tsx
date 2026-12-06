import type { BacktestTrade } from '../types/quant';

interface TradeSparklineProps {
  trade: BacktestTrade;
  takeProfitPct: number;
  stopLossPct: number;
}

export function TradeSparkline({ trade, takeProfitPct, stopLossPct }: TradeSparklineProps) {
  const path = trade.pricePath && trade.pricePath.length >= 2 ? trade.pricePath : [trade.entryPrice, trade.exitPrice];
  const tpPrice = trade.entryPrice * (1 + takeProfitPct / 100);
  const slPrice = trade.entryPrice * (1 - stopLossPct / 100);

  const allVals = [...path, trade.entryPrice];
  const minVal = Math.min(...allVals) * 0.96;
  const maxVal = Math.max(...allVals) * 1.04;
  const span = Math.max(1e-12, maxVal - minVal);

  const w = 360;
  const h = 86;
  const padX = 8;
  const padY = 10;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const getX = (i: number) => padX + (i / Math.max(1, path.length - 1)) * innerW;
  const getY = (v: number) => padY + innerH - ((v - minVal) / span) * innerH;

  const lineD = path
    .map((v, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(v).toFixed(1)}`)
    .join(' ');

  const entryY = getY(trade.entryPrice);
  const positive = trade.pnlPct >= 0;

  return (
    <div className="bg-[#000000] border-t border-[#272727] px-4 py-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
      {/* Entry-to-Exit Price Path Sparkline */}
      <div className="md:col-span-6 space-y-1.5">
        <div className="flex items-center justify-between caption-5 font-mono text-[#9B9B9B]">
          <span>ENTRY → EXIT REPLAY ({trade.candlesAnalyzed} CANDLES)</span>
          <span>
            ${trade.entryPrice.toPrecision(4)} → ${trade.exitPrice.toPrecision(4)}
          </span>
        </div>
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-20 rounded-lg bg-[#181818] border border-[#272727]"
          role="img"
          aria-label={`Price replay for ${trade.poolName}`}
        >
          {/* Entry baseline */}
          <line
            x1={padX}
            y1={entryY}
            x2={w - padX}
            y2={entryY}
            stroke="#52525B"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          {tpPrice <= maxVal && tpPrice >= minVal && (
            <line
              x1={padX}
              y1={getY(tpPrice)}
              x2={w - padX}
              y2={getY(tpPrice)}
              stroke="#4ADE80"
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}
          {slPrice <= maxVal && slPrice >= minVal && (
            <line
              x1={padX}
              y1={getY(slPrice)}
              x2={w - padX}
              y2={getY(slPrice)}
              stroke="#EF4444"
              strokeOpacity="0.45"
              strokeWidth="1"
              strokeDasharray="2 3"
            />
          )}
          <path
            d={lineD}
            fill="none"
            stroke={positive ? '#4ADE80' : '#EF4444'}
            strokeWidth="2"
          />
          <circle cx={getX(0)} cy={getY(path[0])} r="3" fill="#FFFFFF" />
          <circle
            cx={getX(path.length - 1)}
            cy={getY(path[path.length - 1])}
            r="3.5"
            fill={positive ? '#4ADE80' : '#EF4444'}
          />
        </svg>
      </div>

      {/* Token Security & Cost Breakdown */}
      <div className="md:col-span-6 grid grid-cols-2 sm:grid-cols-3 gap-3 caption-5 font-mono">
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">GT SCORE</span>
          <span className="text-white caption-3">
            {trade.risk?.gtScore !== null && trade.risk?.gtScore !== undefined
              ? `${trade.risk.gtScore} / 100`
              : 'Unscored'}
          </span>
        </div>
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">HOLDERS / TOP 10</span>
          <span className="text-white caption-3">
            {trade.risk?.holdersCount ? trade.risk.holdersCount.toLocaleString() : '—'} ·{' '}
            {trade.risk?.top10HolderPct !== null && trade.risk?.top10HolderPct !== undefined
              ? `${trade.risk.top10HolderPct}%`
              : '—'}
          </span>
        </div>
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">DEV HOLDING</span>
          <span className="text-white caption-3">
            {trade.risk?.devHoldingPct !== null && trade.risk?.devHoldingPct !== undefined
              ? `${trade.risk.devHoldingPct}%`
              : '—'}
          </span>
        </div>
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">MINT / FREEZE</span>
          <span
            className={`caption-3 ${
              trade.risk?.mintAuthority || trade.risk?.freezeAuthority
                ? 'text-[#EF4444]'
                : 'text-[#4ADE80]'
            }`}
          >
            {trade.risk?.mintAuthority || trade.risk?.freezeAuthority ? 'Active' : 'Renounced'}
          </span>
        </div>
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">MAX INTRABAR DD</span>
          <span className="text-[#EF4444] caption-3">−{trade.maxDrawdownPct.toFixed(1)}%</span>
        </div>
        <div className="rounded-lg bg-[#181818] border border-[#272727] p-2.5">
          <span className="text-[#9B9B9B] block">EXEC COST DRAG</span>
          <span className="text-white caption-3">−{trade.executionCostPct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
}
