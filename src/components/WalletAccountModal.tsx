import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Heartbeat,
  SignOut,
  Wallet,
  X,
} from '@phosphor-icons/react';
import type { WalletXrayResponse } from '../types/quant';

interface WalletAccountModalProps {
  open: boolean;
  walletName: string;
  walletAddress: string;
  onClose: () => void;
  onDisconnect: () => Promise<void>;
  onOpenXray: () => void;
}

function formatUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function WalletAccountModal({
  open,
  walletName,
  walletAddress,
  onClose,
  onDisconnect,
  onOpenXray,
}: WalletAccountModalProps) {
  const [summary, setSummary] = useState<WalletXrayResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    if (!open || !walletAddress) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/wallet-xray?address=${encodeURIComponent(walletAddress)}`)
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error || 'Could not load wallet balance.');
        return json as WalletXrayResponse;
      })
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to fetch balance.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, walletAddress]);

  if (!open) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(walletAddress).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDisconnectClick = async () => {
    setDisconnecting(true);
    try {
      await onDisconnect();
      onClose();
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Connected Solana wallet account"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4ADE80]" />
            <Wallet size={18} className="text-white" />
            <h2 className="title-2 text-white">{walletName} Connected</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet modal"
            className="w-8 h-8 rounded-lg bg-[#272727] text-white flex items-center justify-center hover:bg-[#313131] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Address Card */}
        <div className="rounded-xl bg-[#000000] border border-[#272727] p-4 space-y-3">
          <p className="caption-5 font-mono text-[#9B9B9B]">SOLANA ADDRESS</p>
          <p className="caption-3 font-mono text-white break-all">{walletAddress}</p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] hover:border-white text-white caption-4 font-mono cursor-pointer"
            >
              {copied ? <Check size={13} className="text-[#4ADE80]" /> : <Copy size={13} />}
              <span>{copied ? 'Copied' : 'Copy Address'}</span>
            </button>
            <a
              href={`https://solscan.io/account/${walletAddress}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181818] border border-[#272727] hover:border-white text-white caption-4 font-mono"
            >
              <span>Solscan</span>
              <ArrowUpRight size={13} />
            </a>
          </div>
        </div>

        {/* Live Balances */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="h-20 rounded-xl bg-[#000000] border border-[#272727] animate-pulse" />
            <div className="h-20 rounded-xl bg-[#000000] border border-[#272727] animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-xl bg-[#000000] border border-[#EF4444]/60 p-3 caption-2 text-[#EF4444]">
            {error}
          </div>
        ) : summary ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#000000] border border-[#272727] p-4">
              <p className="caption-5 font-mono text-[#9B9B9B]">SOL BALANCE</p>
              <p className="title-1 font-mono text-white mt-1">
                {summary.solBalance.toLocaleString(undefined, { maximumFractionDigits: 4 })} SOL
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-0.5">
                {formatUsd(summary.solValueUsd)}
              </p>
            </div>
            <div className="rounded-xl bg-[#000000] border border-[#272727] p-4">
              <p className="caption-5 font-mono text-[#9B9B9B]">PORTFOLIO TOTAL</p>
              <p className="title-1 font-mono text-[#4ADE80] mt-1">
                {formatUsd(summary.totalPortfolioUsd)}
              </p>
              <p className="caption-5 font-mono text-[#9B9B9B] mt-0.5">
                {summary.holdings.length} SPL tokens · Score {summary.healthScore}/100
              </p>
            </div>
          </div>
        ) : null}

        {/* Actions */}
        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenXray();
            }}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-black button-sm hover:bg-[#e5e5e5] cursor-pointer"
          >
            <Heartbeat size={16} weight="bold" />
            <span>Open in Wallet X-Ray</span>
          </button>

          <button
            type="button"
            disabled={disconnecting}
            onClick={() => void handleDisconnectClick()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#000000] border border-[#EF4444]/60 hover:border-[#EF4444] text-[#EF4444] button-sm cursor-pointer disabled:opacity-50"
          >
            <SignOut size={16} />
            <span>{disconnecting ? 'Disconnecting...' : 'Disconnect Wallet'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
