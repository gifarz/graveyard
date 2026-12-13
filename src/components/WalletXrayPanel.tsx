import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Coins,
  Heartbeat,
  MagnifyingGlass,
  ShieldWarning,
  Swap,
  Wallet,
} from '@phosphor-icons/react';
import type { WalletXrayResponse } from '../types/quant';
import { CoinGeckoBadge } from './CoinGeckoBadge';
import type { SwapTarget } from './JupiterSwapDrawer';
import { TokenAvatar } from './TokenAvatar';

interface WalletXrayPanelProps {
  walletAddress: string | null;
  onConnectWallet: () => Promise<void>;
  onOpenSwap: (target: SwapTarget) => void;
  onSimulateLp: (poolAddress: string) => void;
}

const SAMPLE_PORTFOLIO_ADDRESS = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY';
const SAMPLE_PORTFOLIO_HOLDINGS = [
  { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', amountUi: 420 },
  { mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', amountUi: 18500000 },
  { mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', amountUi: 85 },
  // Dead / illiquid long-tail mint to demonstrate Graveyard detection on real mainnet data
  { mint: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU', amountUi: 120000 },
];

const BROWSER_RPC_ENDPOINTS = [
  'https://solana-rpc.publicnode.com',
  'https://api.mainnet-beta.solana.com',
];

interface BrowserRpcTokenItem {
  account?: {
    data?: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: {
            uiAmount?: number | null;
            uiAmountString?: string;
          };
        };
      };
    };
  };
}

async function browserSolanaRpc<T>(method: string, params: unknown[]): Promise<T> {
  let lastErr: Error = new Error('Solana RPC unreachable from browser');
  for (const rpcUrl of BROWSER_RPC_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
      const json = (await res.json()) as { result?: T; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message || 'Solana RPC error');
      return json.result as T;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function fetchWalletHoldingsFromBrowser(address: string): Promise<{
  solBalance: number;
  holdings: Array<{ mint: string; amountUi: number }>;
}> {
  const [balRes, splRes, token22Res] = await Promise.allSettled([
    browserSolanaRpc<{ value?: number }>('getBalance', [address]),
    browserSolanaRpc<{ value?: BrowserRpcTokenItem[] }>('getTokenAccountsByOwner', [
      address,
      { programId: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' },
      { encoding: 'jsonParsed' },
    ]),
    browserSolanaRpc<{ value?: BrowserRpcTokenItem[] }>('getTokenAccountsByOwner', [
      address,
      { programId: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' },
      { encoding: 'jsonParsed' },
    ]),
  ]);

  if (
    balRes.status === 'rejected' &&
    splRes.status === 'rejected' &&
    token22Res.status === 'rejected'
  ) {
    throw new Error(
      'Unable to read token accounts for this address from public Solana RPC (address may hold thousands of spam accounts or RPC throttled).'
    );
  }

  const lamports = balRes.status === 'fulfilled' ? Number(balRes.value?.value || 0) : 0;
  const solBalance = Math.round((lamports / 1_000_000_000) * 10000) / 10000;

  const map = new Map<string, number>();
  const collect = (items: BrowserRpcTokenItem[] | undefined) => {
    for (const item of items || []) {
      const info = item.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amt = Number(info?.tokenAmount?.uiAmount ?? info?.tokenAmount?.uiAmountString ?? 0);
      if (mint && Number.isFinite(amt) && amt > 0) {
        map.set(mint, (map.get(mint) || 0) + amt);
      }
    }
  };
  if (splRes.status === 'fulfilled') collect(splRes.value?.value);
  if (token22Res.status === 'fulfilled') collect(token22Res.value?.value);

  const holdings = Array.from(map.entries())
    .slice(0, 28)
    .map(([mint, amountUi]) => ({ mint, amountUi }));

  return { solBalance, holdings };
}

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function WalletXrayPanel({
  walletAddress,
  onConnectWallet,
  onOpenSwap,
  onSimulateLp,
}: WalletXrayPanelProps) {
  const [inputAddr, setInputAddr] = useState(walletAddress || SAMPLE_PORTFOLIO_ADDRESS);
  const [isSampleView, setIsSampleView] = useState(!walletAddress);
  const [data, setData] = useState<WalletXrayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSamplePortfolio = async () => {
    setLoading(true);
    setError(null);
    setIsSampleView(true);
    try {
      const res = await fetch('/api/wallet-xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: SAMPLE_PORTFOLIO_ADDRESS,
          solBalance: 12.4,
          holdings: SAMPLE_PORTFOLIO_HOLDINGS,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Sample X-Ray failed.');
      setData(json as WalletXrayResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample portfolio.');
    } finally {
      setLoading(false);
    }
  };

  const scanAddress = async (addr: string) => {
    const clean = addr.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setIsSampleView(false);
    try {
      // Read token accounts directly in the browser (avoids Cloudflare IP blocks on public Solana RPCs),
      // then enrich every mint via CoinGecko Pro on our server.
      const rpcData = await fetchWalletHoldingsFromBrowser(clean);
      const res = await fetch('/api/wallet-xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: clean,
          solBalance: rpcData.solBalance,
          holdings: rpcData.holdings,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Wallet X-Ray enrichment failed.');
      setData(json as WalletXrayResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan wallet.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (walletAddress) {
      setInputAddr(walletAddress);
      void scanAddress(walletAddress);
    } else if (!data) {
      void runSamplePortfolio();
    }
  }, [walletAddress]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void scanAddress(inputAddr);
  };

  return (
    <div className="space-y-6">
      {/* Scanner Input Bar */}
      <div className="rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Heartbeat size={18} className="text-[#4ADE80]" />
              <p className="caption-4 font-mono uppercase tracking-wider text-[#9B9B9B]">
                Live SPL Portfolio Risk Scanner
              </p>
            </div>
            <h2 className="heading-5 text-white mt-1">Wallet Graveyard X-Ray</h2>
          </div>
          <CoinGeckoBadge />
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={inputAddr}
            onChange={(e) => setInputAddr(e.target.value)}
            placeholder="Paste any Solana wallet address..."
            aria-label="Solana wallet address"
            className="flex-1 rounded-xl bg-[#000000] border border-[#272727] px-4 py-2.5 text-white font-mono body-5 placeholder:text-[#71717A]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black button-sm hover:bg-[#e5e5e5] cursor-pointer disabled:opacity-50"
            >
              <MagnifyingGlass size={15} weight="bold" />
              <span>{loading ? 'Scanning...' : 'Scan Wallet'}</span>
            </button>
            {walletAddress ? (
              <button
                type="button"
                onClick={() => {
                  setInputAddr(walletAddress);
                  void scanAddress(walletAddress);
                }}
                className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#000000] border border-[#313131] hover:border-white text-white button-sm cursor-pointer"
              >
                <Wallet size={15} className="text-[#4ADE80]" />
                <span>My Wallet</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onConnectWallet()}
                className="inline-flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#000000] border border-[#313131] hover:border-white text-white button-sm cursor-pointer"
              >
                <Wallet size={15} />
                <span>Connect</span>
              </button>
            )}
          </div>
        </form>

        {isSampleView && (
          <p className="caption-5 font-mono text-[#9B9B9B]">
            Showing Sample Solana Portfolio (real mainnet prices &amp; pool liquidity via CoinGecko
            Pro). Connect your wallet or paste any address above to scan live.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-2xl bg-[#181818] border border-[#EF4444] p-4 flex items-start gap-3">
          <ShieldWarning size={20} className="text-[#EF4444] shrink-0 mt-0.5" />
          <div>
            <p className="body-4 text-white">Wallet scan error</p>
            <p className="caption-2 text-[#9B9B9B] mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="h-24 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-[#181818] border border-[#272727] animate-pulse" />
        </div>
      ) : data ? (
        <>
          {/* Health Score & Breakdown KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
              <p className="caption-4 font-mono text-[#9B9B9B]">HEALTH SCORE</p>
              <p
                className={`heading-4 font-mono mt-1 ${
                  data.healthScore >= 75
                    ? 'text-[#4ADE80]'
                    : data.healthScore >= 45
                      ? 'text-amber-400'
                      : 'text-[#EF4444]'
                }`}
              >
                {data.healthScore} / 100
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                {data.graveyardExposurePct.toFixed(1)}% risky value
              </p>
            </div>

            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
              <p className="caption-4 font-mono text-[#9B9B9B]">PORTFOLIO VALUE</p>
              <p className="heading-5 font-mono text-white mt-1">
                {formatUsd(data.totalPortfolioUsd)}
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                {data.solBalance} SOL ({formatUsd(data.solValueUsd)})
              </p>
            </div>

            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
              <p className="caption-4 font-mono text-[#9B9B9B]">HEALTHY / AT RISK</p>
              <p className="heading-5 font-mono text-[#4ADE80] mt-1">
                {data.healthyCount} <span className="text-[#9B9B9B]">/</span>{' '}
                <span className="text-amber-400">{data.atRiskCount}</span>
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                ≥$25K vs $3K–$25K liq
              </p>
            </div>

            <div className="rounded-2xl bg-[#181818] border border-[#272727] p-4">
              <p className="caption-4 font-mono text-[#9B9B9B]">GRAVEYARD BAGS</p>
              <p className="heading-5 font-mono text-[#EF4444] mt-1">{data.graveyardCount}</p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-1">
                &lt;$3K pool liquidity
              </p>
            </div>
          </div>

          {/* Holdings Audit Table */}
          <div className="rounded-2xl bg-[#181818] border border-[#272727] overflow-hidden">
            <div className="p-4 border-b border-[#272727] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="title-3 text-white">SPL Token Liquidity Audit</h3>
                <span className="caption-5 font-mono text-[#9B9B9B]">
                  Scanned {data.holdings.length} SPL mints via Solana RPC + CoinGecko Multi-Token API
                </span>
              </div>
              <CoinGeckoBadge compact />
            </div>

            {data.holdings.length === 0 ? (
              <div className="p-8 text-center caption-2 text-[#9B9B9B]">
                No non-zero SPL token holdings found for this address.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#272727] caption-4 font-mono text-[#9B9B9B]">
                      <th className="py-3 px-4">Token</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Pool Liquidity</th>
                      <th className="py-3 px-4 text-right">Balance</th>
                      <th className="py-3 px-4 text-right">Value</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#272727] body-6">
                    {data.holdings.map((h) => (
                      <tr
                        key={h.mint}
                        className="hover:bg-[#1F1F1F] transition-colors duration-200"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <TokenAvatar src={h.imageUrl} symbol={h.symbol} size="md" />
                            <div>
                              {h.gtUrl ? (
                                <a
                                  href={h.gtUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="body-4 text-white hover:underline inline-flex items-center gap-1"
                                >
                                  <span>{h.symbol}</span>
                                  <ArrowUpRight size={12} className="text-[#9B9B9B]" />
                                </a>
                              ) : (
                                <span className="body-4 text-white">{h.symbol}</span>
                              )}
                              <p className="caption-5 font-mono text-[#9B9B9B] truncate max-w-[160px]">
                                {h.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded caption-5 font-mono uppercase border border-[#272727] bg-[#000000] ${
                              h.status === 'HEALTHY'
                                ? 'text-[#4ADE80]'
                                : h.status === 'AT_RISK'
                                  ? 'text-amber-400'
                                  : 'text-[#EF4444]'
                            }`}
                          >
                            {h.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono caption-4 text-[#9B9B9B]">
                          {formatUsd(h.totalReserveUsd)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono caption-4 text-white">
                          {h.amountUi >= 1000
                            ? h.amountUi.toLocaleString(undefined, { maximumFractionDigits: 1 })
                            : h.amountUi.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                        </td>
                        <td className="py-3 px-4 text-right font-mono body-5 text-white">
                          {formatUsd(h.valueUsd)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {h.topPoolAddress && h.status === 'HEALTHY' && (
                              <button
                                type="button"
                                onClick={() => onSimulateLp(h.topPoolAddress!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#000000] border border-[#313131] hover:border-white text-white caption-4 cursor-pointer"
                              >
                                <Coins size={13} className="text-[#4ADE80]" />
                                <span>Sim LP</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                onOpenSwap({
                                  symbol: h.symbol,
                                  tokenMint: h.mint,
                                  poolAddress: h.topPoolAddress || undefined,
                                  imageUrl: h.imageUrl,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#272727] hover:bg-[#313131] text-white caption-4 cursor-pointer"
                            >
                              <Swap size={13} />
                              <span>Swap</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
