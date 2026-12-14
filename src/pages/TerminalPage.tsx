import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChartLineUp, Coins, Database, Heartbeat, RocketLaunch, Wallet } from '@phosphor-icons/react';
import { BacktesterPanel } from '../components/BacktesterPanel';
import { JupiterSwapDrawer, type SwapTarget } from '../components/JupiterSwapDrawer';
import { LaunchpadLeaderboardPanel } from '../components/LaunchpadLeaderboardPanel';
import { LiveTickerStrip } from '../components/LiveTickerStrip';
import { LpSimulatorPanel } from '../components/LpSimulatorPanel';
import { WalletAccountModal } from '../components/WalletAccountModal';
import { WalletPickerModal } from '../components/WalletPickerModal';
import { WalletXrayPanel } from '../components/WalletXrayPanel';
import {
  connectWalletProvider,
  detectAllSolanaWallets,
  extractPublicKey,
  shortenAddress,
  type DetectedWallet,
} from '../lib/solanaWallet';

export type TerminalMode = 'backtest' | 'lp' | 'launchpads' | 'xray';

export function TerminalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const modeParam = searchParams.get('mode');
  const mode: TerminalMode =
    modeParam === 'lp' || modeParam === 'launchpads' || modeParam === 'xray'
      ? modeParam
      : 'backtest';
  const poolParam = searchParams.get('pool');

  const [connectedWallet, setConnectedWallet] = useState<DetectedWallet | null>(null);
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [availableWallets, setAvailableWallets] = useState<DetectedWallet[]>([]);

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

  // Detect already-connected wallet on mount so page reloads reflect live wallet state
  useEffect(() => {
    const wallets = detectAllSolanaWallets();
    setAvailableWallets(wallets);
    for (const w of wallets) {
      const existingPk = extractPublicKey(null, w.provider);
      if (w.provider.isConnected && existingPk) {
        setConnectedWallet(w);
        setWalletAddress(existingPk);
        break;
      }
    }
  }, []);

  // Subscribe to account switches / disconnects on the active provider
  useEffect(() => {
    if (!connectedWallet) return;
    const { provider } = connectedWallet;

    const handleDisconnect = () => {
      setConnectedWallet(null);
      setWalletAddress(null);
    };
    const handleAccountChanged = (newPk: unknown) => {
      const pk = extractPublicKey({ publicKey: newPk }, provider);
      if (pk) {
        setWalletAddress(pk);
      } else {
        handleDisconnect();
      }
    };

    provider.on?.('disconnect', handleDisconnect);
    provider.on?.('accountChanged', handleAccountChanged);
    return () => {
      provider.off?.('disconnect', handleDisconnect);
      provider.off?.('accountChanged', handleAccountChanged);
    };
  }, [connectedWallet]);

  const connectSpecificWallet = async (wallet: DetectedWallet) => {
    setWalletError(null);
    setConnectingId(wallet.id);
    try {
      const pubkey = await connectWalletProvider(wallet);
      setConnectedWallet(wallet);
      setWalletAddress(pubkey);
      setPickerOpen(false);
    } catch (err) {
      setWalletError(
        err instanceof Error ? err.message : `${wallet.name} connection was cancelled.`
      );
    } finally {
      setConnectingId(null);
    }
  };

  const handleConnectClick = async () => {
    setWalletError(null);
    const wallets = detectAllSolanaWallets();
    setAvailableWallets(wallets);

    if (wallets.length === 1) {
      await connectSpecificWallet(wallets[0]);
      return;
    }

    // 0 wallets (show install links) or 2+ wallets (let user pick Phantom/Solflare/Backpack)
    setPickerOpen(true);
  };

  const handleDisconnectWallet = async () => {
    if (connectedWallet?.provider.disconnect) {
      await connectedWallet.provider.disconnect().catch(() => {});
    }
    setConnectedWallet(null);
    setWalletAddress(null);
  };

  const setMode = (next: TerminalMode, poolAddress?: string) => {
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
            <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#181818] border border-[#272727] gap-1">
              <button
                type="button"
                onClick={() => setMode('backtest')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'backtest' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <ChartLineUp size={15} />
                <span>Backtester</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('lp')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'lp' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <Coins size={15} />
                <span>LP Sim</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('launchpads')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'launchpads' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <RocketLaunch size={15} />
                <span>Launchpads</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('xray')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg button-sm cursor-pointer transition-colors duration-200 ${
                  mode === 'xray' ? 'bg-white text-black' : 'text-[#9B9B9B] hover:text-white'
                }`}
              >
                <Heartbeat size={15} />
                <span>Wallet X-Ray</span>
              </button>
            </div>

            {/* Solana Wallet Button */}
            {walletAddress ? (
              <button
                type="button"
                title="View wallet balance and options"
                onClick={() => setAccountModalOpen(true)}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#181818] border border-[#4ADE80]/50 text-white button-sm font-mono hover:bg-[#272727] cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-[#4ADE80]" />
                <span>
                  {connectedWallet?.name ? `${connectedWallet.name} · ` : ''}
                  {shortenAddress(walletAddress)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={Boolean(connectingId)}
                onClick={() => void handleConnectClick()}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#181818] border border-[#313131] text-white button-sm hover:bg-[#272727] cursor-pointer disabled:opacity-50"
              >
                <Wallet size={16} />
                <span>{connectingId ? 'Connecting...' : 'Connect Wallet'}</span>
              </button>
            )}
          </div>
        </div>

        {walletError && (
          <div className="rounded-xl bg-[#181818] border border-[#EF4444]/60 px-4 py-3 caption-2 text-[#EF4444]">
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
          ) : mode === 'lp' ? (
            <LpSimulatorPanel
              onOpenSwap={(t) => setSwapTarget(t)}
              initialPoolAddress={poolParam}
            />
          ) : mode === 'launchpads' ? (
            <LaunchpadLeaderboardPanel
              onSimulateLp={(poolAddress) => setMode('lp', poolAddress)}
            />
          ) : (
            <WalletXrayPanel
              walletAddress={walletAddress}
              onConnectWallet={handleConnectClick}
              onOpenSwap={(t) => setSwapTarget(t)}
              onSimulateLp={(poolAddress) => setMode('lp', poolAddress)}
            />
          )}
        </div>
      </div>

      {/* Connected Wallet Account Modal */}
      {walletAddress && (
        <WalletAccountModal
          open={accountModalOpen}
          walletName={connectedWallet?.name || 'Solana Wallet'}
          walletAddress={walletAddress}
          onClose={() => setAccountModalOpen(false)}
          onDisconnect={handleDisconnectWallet}
          onOpenXray={() => setMode('xray')}
        />
      )}

      {/* Wallet Picker Modal */}
      <WalletPickerModal
        open={pickerOpen}
        wallets={availableWallets}
        connectingId={connectingId}
        onSelect={(w) => void connectSpecificWallet(w)}
        onClose={() => setPickerOpen(false)}
      />

      {/* Jupiter Swap & Blink Slide-Over */}
      <JupiterSwapDrawer
        target={swapTarget}
        walletAddress={walletAddress}
        connectedWallet={connectedWallet}
        onConnectWallet={handleConnectClick}
        onClose={() => setSwapTarget(null)}
      />
    </main>
  );
}
