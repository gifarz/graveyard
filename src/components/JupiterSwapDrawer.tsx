import { useEffect, useState } from 'react';
import { VersionedTransaction } from '@solana/web3.js';
import {
  ArrowUpRight,
  Check,
  Copy,
  Lightning,
  Swap,
  Wallet,
  X,
} from '@phosphor-icons/react';
import type { JupiterQuoteSummary } from '../types/quant';
import { buildBlinkUrl, detectSolanaProvider, type DetectedWallet } from '../lib/solanaWallet';
import { TokenAvatar } from './TokenAvatar';

export interface SwapTarget {
  symbol: string;
  tokenMint: string;
  poolAddress?: string;
  imageUrl?: string | null;
}

interface JupiterSwapDrawerProps {
  target: SwapTarget | null;
  walletAddress: string | null;
  connectedWallet?: DetectedWallet | null;
  onConnectWallet: () => Promise<void>;
  onClose: () => void;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function JupiterSwapDrawer({
  target,
  walletAddress,
  connectedWallet,
  onConnectWallet,
  onClose,
}: JupiterSwapDrawerProps) {
  const [solAmount, setSolAmount] = useState('0.1');
  const [quote, setQuote] = useState<JupiterQuoteSummary | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedBlink, setCopiedBlink] = useState(false);

  useEffect(() => {
    if (!target || !target.tokenMint) return;
    let cancelled = false;

    const loadQuote = async () => {
      const parsed = Number(solAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) return;

      setLoadingQuote(true);
      setQuoteError(null);
      setTxStatus(null);
      setTxSignature(null);

      try {
        const lamports = Math.floor(parsed * 1_000_000_000);
        const res = await fetch(
          `/api/jupiter/quote?outputMint=${encodeURIComponent(target.tokenMint)}&amount=${lamports}`
        );
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || 'Could not fetch Jupiter quote.');
        }
        if (!cancelled) {
          setQuote(json as JupiterQuoteSummary);
        }
      } catch (err) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(err instanceof Error ? err.message : 'Jupiter quote unavailable.');
        }
      } finally {
        if (!cancelled) setLoadingQuote(false);
      }
    };

    const timer = setTimeout(loadQuote, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [target, solAmount]);

  if (!target) return null;

  const blinkUrl = buildBlinkUrl(target.tokenMint, target.symbol, target.poolAddress);

  const handleCopyBlink = async () => {
    await navigator.clipboard.writeText(blinkUrl).catch(() => {});
    setCopiedBlink(true);
    setTimeout(() => setCopiedBlink(false), 2000);
  };

  const handleExecuteSwap = async () => {
    if (!quote) return;
    if (!walletAddress) {
      await onConnectWallet();
      return;
    }

    const detected = connectedWallet || detectSolanaProvider();
    if (!detected?.provider.signAndSendTransaction) {
      setQuoteError(
        'No compatible Solana wallet extension detected. Install Phantom, Solflare, or Backpack.'
      );
      return;
    }

    setSubmitting(true);
    setQuoteError(null);
    setTxSignature(null);
    setTxStatus('Building VersionedTransaction via Jupiter v1...');

    try {
      const swapRes = await fetch('/api/jupiter/swap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quoteResponse: quote.rawQuote,
          userPublicKey: walletAddress,
        }),
      });
      const swapJson = (await swapRes.json()) as { swapTransaction?: string; error?: string };
      if (!swapRes.ok || !swapJson.swapTransaction) {
        throw new Error(swapJson.error || 'Failed to build Jupiter swap transaction.');
      }

      // Real in-app Solana VersionedTransaction deserialization & wallet signing
      const txBytes = base64ToUint8Array(swapJson.swapTransaction);
      const versionedTx = VersionedTransaction.deserialize(txBytes);

      setTxStatus(`Awaiting signature in ${detected.name}...`);
      const sent = await detected.provider.signAndSendTransaction(versionedTx);
      const sig = typeof sent === 'string' ? sent : sent?.signature;

      if (!sig) {
        throw new Error('Wallet did not return a transaction signature.');
      }

      setTxSignature(sig);
      setTxStatus('Swap transaction broadcast to Solana Mainnet.');
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Swap signing was cancelled or failed.');
      setTxStatus(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#000000]/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Swap SOL for ${target.symbol}`}
    >
      <div className="w-full max-w-md bg-[#181818] border-l border-[#272727] h-full p-6 flex flex-col justify-between overflow-y-auto">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Swap size={20} className="text-[#4ADE80]" />
              <h2 className="title-1 text-white">Jupiter Swap &amp; Blink</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close swap drawer"
              className="w-8 h-8 rounded-lg bg-[#272727] text-white flex items-center justify-center hover:bg-[#313131] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          <div className="rounded-xl bg-[#000000] border border-[#272727] p-4 flex items-center gap-3">
            <TokenAvatar src={target.imageUrl} symbol={target.symbol} size="lg" />
            <div className="min-w-0">
              <p className="caption-5 font-mono text-[#9B9B9B]">TARGET TOKEN</p>
              <p className="title-2 text-white">{target.symbol}</p>
              <p className="caption-5 font-mono text-[#9B9B9B] truncate">{target.tokenMint}</p>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block caption-4 font-mono text-[#9B9B9B]" htmlFor="sol-amount">
              PAY AMOUNT (SOL)
            </label>
            <input
              id="sol-amount"
              type="number"
              min="0.01"
              step="0.05"
              value={solAmount}
              onChange={(e) => setSolAmount(e.target.value)}
              className="w-full rounded-lg bg-[#000000] border border-[#272727] px-3 py-2.5 text-white font-mono title-3 focus:border-white"
            />
            <div className="grid grid-cols-4 gap-2">
              {['0.1', '0.25', '0.5', '1.0'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setSolAmount(amt)}
                  className={`py-1.5 rounded-lg caption-4 font-mono border cursor-pointer transition-colors duration-200 ${
                    solAmount === amt
                      ? 'bg-white text-black border-white'
                      : 'bg-[#1F1F1F] text-[#9B9B9B] border-[#272727] hover:text-white'
                  }`}
                >
                  {amt} SOL
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-[#1F1F1F] border border-[#272727] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="caption-4 font-mono text-[#9B9B9B]">LIVE JUPITER QUOTE</span>
              {loadingQuote && <span className="caption-5 font-mono text-white">Updating...</span>}
            </div>

            {quoteError ? (
              <p className="caption-2 text-[#EF4444]">{quoteError}</p>
            ) : quote ? (
              <div className="space-y-2 caption-2">
                <div className="flex justify-between">
                  <span className="text-[#9B9B9B]">Raw out units</span>
                  <span className="font-mono text-white">
                    {Number(quote.outAmount).toLocaleString()}
                  </span>
                </div>
                {Number(quote.rawQuote?.swapUsdValue) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-[#9B9B9B]">Est. Value</span>
                    <span className="font-mono text-white">
                      ${Number(quote.rawQuote.swapUsdValue).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#9B9B9B]">Price impact</span>
                  <span className="font-mono text-white">
                    {(Number(quote.priceImpactPct) * 100).toFixed(3)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9B9B9B]">Route venues</span>
                  <span className="font-mono text-[#4ADE80] text-right">
                    {quote.routeLabels.slice(0, 2).join(', ') || 'Jupiter'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="h-14 rounded bg-[#272727] animate-pulse" />
            )}
          </div>

          {txStatus && (
            <div className="rounded-lg bg-[#000000] border border-[#313131] p-3 space-y-2">
              <p className="caption-2 text-[#4ADE80]">{txStatus}</p>
              {txSignature && (
                <a
                  href={`https://solscan.io/tx/${txSignature}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 caption-4 font-mono text-white underline underline-offset-4 hover:text-[#4ADE80]"
                >
                  <span>View transaction on Solscan</span>
                  <ArrowUpRight size={13} />
                </a>
              )}
            </div>
          )}

          {/* Solana Blink Share Box */}
          <div className="rounded-xl bg-[#000000] border border-[#272727] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Lightning size={16} className="text-[#4ADE80]" />
              <span className="title-4 text-white">Share as Solana Blink</span>
            </div>
            <p className="caption-2 text-[#9B9B9B]">
              Post this Blink URL on X so traders can execute this verified swap directly from their
              feed.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyBlink}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#1F1F1F] border border-[#313131] text-white button-sm hover:bg-[#272727] cursor-pointer"
              >
                {copiedBlink ? <Check size={15} className="text-[#4ADE80]" /> : <Copy size={15} />}
                <span>{copiedBlink ? 'Blink copied' : 'Copy Blink URL'}</span>
              </button>
              <a
                href={blinkUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#1F1F1F] border border-[#313131] text-white button-sm hover:bg-[#272727]"
              >
                <span>dial.to</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-[#272727] mt-6 space-y-3">
          {!walletAddress ? (
            <button
              type="button"
              onClick={onConnectWallet}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] cursor-pointer"
            >
              <Wallet size={18} />
              <span>Connect Solana wallet to swap</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting || !quote}
              onClick={handleExecuteSwap}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-white text-black button-md hover:bg-[#e5e5e5] disabled:opacity-50 cursor-pointer"
            >
              <Swap size={18} />
              <span>{submitting ? 'Signing in wallet...' : `Sign & Swap ${solAmount} SOL`}</span>
            </button>
          )}

          <a
            href={`https://jup.ag/swap/SOL-${target.tokenMint}`}
            target="_blank"
            rel="noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#000000] border border-[#313131] hover:border-white text-white button-sm transition-colors duration-200"
          >
            <span>Open on Jupiter (jup.ag)</span>
            <ArrowUpRight size={15} />
          </a>

          <p className="caption-5 text-[#9B9B9B] leading-relaxed">
            Note: Wallets such as Phantom automatically warn on unverified free{' '}
            <code className="text-white">*.pages.dev</code> domains during direct signing. Use{' '}
            <strong className="text-white">Open on Jupiter</strong> to execute the exact same route
            on jup.ag directly.
          </p>
        </div>
      </div>
    </div>
  );
}
