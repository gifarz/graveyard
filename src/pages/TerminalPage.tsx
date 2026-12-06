import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChartLineUp, Coins, Database, Wallet } from '@phosphor-icons/react';
import { BacktesterPanel } from '../components/BacktesterPanel';
import { JupiterSwapDrawer, type SwapTarget } from '../components/JupiterSwapDrawer';
import { LiveTickerStrip } from '../components/LiveTickerStrip';
import { LpSimulatorPanel } from '../components/LpSimulatorPanel';
import { detectSolanaProvider, shortenAddress } from '../lib/solanaWallet';

export function TerminalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'lp' ? 'lp' : 'backtest';
  const poolParam = searchParams.get('pool');

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null);
  const [apiStatus, setApiStatus] = useState<{ dataSource: string; hasApiKey: boolean } | null>(
    null
  );

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => {
        if (data?.dataSource) {
          setApiStatus({ dataSource: data.dataSource, hasApiKey: Boolean(data.hasApiKey) });
        }
      })
      .catch(() => {});
  }, []);

  const handleConnectWallet = async () => {
    setWalletError(null);
    const detected = detectSolanaProvider();
    if (!detected) {
      setWalletError('No Solana wallet detected. Install Phantom, Solflare, or Backpack.');
      return;
    }
    try {
      const resp = await detected.provider.connect();
      const pubkey = resp?.publicKey?.toBase58?.() || resp?.publicKey?.toString?.();
      if (pubkey) setWalletAddress(pubkey);
    } catch {
      setWalletError('Wallet connection was cancelled.');
    }
  };

  const handleDisconnectWallet = async () => {
    const detected = detectSolanaProvider();
    if (detected?.provider.disconnect) {
      await detected.provider.disconnect().catch(() => {});
    }
    setWalletAddress(null);
  };

  const setMode = (next: 'backtest' | 'lp', poolAddress?: string) => {
    if (next === 'lp' && poolAddress) {
      setSearchParams({ mode: 'lp', pool: poolAddress });
    } else {
      setSearchParams({ mode: next });
    }
  };

  return (
    <main id="main-content" className="min-h-screen bg-[#000000] text-white pt-24 pb-20">
      <div className="mb-8">
        <LiveTickerStrip />
      </div>
      <div className="max-w-6xl mx-auto px-4 md:px-8 space-y-6">
        {/* Top Terminal Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#272727]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Database size={16} className="text-[#4ADE80]" />
              <span className="caption-4 font-mono text-[#9B9B9B]">
                {apiStatus
                  ? apiStatus.hasApiKey
                    ? 'CoinGecko Analyst Pro API Connected'
                    : 'CoinGecko Onchain Public Feed Active'
                  : 'Connecting to CoinGecko Onchain API'}
              </span>
            </div>
            <h1 className="heading-4 text-white">Graveyard Quant Terminal</h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Mode Switcher */}
            <div className="inline-flex p-1 rounded-xl bg-[#181818] border border-[#272727]">
              <button
                type="button"
                onClick={() => setMode('backtest')}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'backtest' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <ChartLineUp size={15} />
                <span>Strategy Backtester</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('lp')}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'lp' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <Coins size={15} />
                <span>LP Simulator</span>
              </button>
            </div>

            {/* Solana Wallet Button */}
            {walletAddress ? (
              <button
                type="button"
                onClick={() => void handleDisconnectWallet()}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#181818] border border-[#313131] text-white button-sm font-mono hover:bg-[#272727] cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
                <span>{shortenAddress(walletAddress)}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleConnectWallet()}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#181818] border border-[#313131] text-white button-sm hover:bg-[#272727] cursor-pointer"
              >
                <Wallet size={16} />
                <span>Connect Wallet</span>
              </button>
            )}
          </div>
        </div>

        {walletError && (
          <div className="rounded-xl bg-[#181818] border border-[#313131] px-4 py-3 caption-2 text-[#EF4444]">
            {walletError}
          </div>
        )}

        {/* Active Mode Workspace with weighted entrance transition */}
        <div key={mode} className="panel-enter">
          {mode === 'backtest' ? (
            <BacktesterPanel
              onOpenSwap={(t) => setSwapTarget(t)}
              onSimulateLp={(poolAddress) => setMode('lp', poolAddress)}
            />
          ) : (
            <LpSimulatorPanel
              onOpenSwap={(t) => setSwapTarget(t)}
              initialPoolAddress={poolParam}
            />
          )}
        </div>
      </div>

      {/* Jupiter Swap & Blink Slide-Over */}
      <JupiterSwapDrawer
        target={swapTarget}
        walletAddress={walletAddress}
        onConnectWallet={handleConnectWallet}
        onClose={() => setSwapTarget(null)}
      />
    </main>
  );
}
