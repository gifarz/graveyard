import { ArrowUpRight, Wallet, X } from '@phosphor-icons/react';
import type { DetectedWallet } from '../lib/solanaWallet';

interface WalletPickerModalProps {
  open: boolean;
  wallets: DetectedWallet[];
  connectingId: string | null;
  onSelect: (wallet: DetectedWallet) => void;
  onClose: () => void;
}

export function WalletPickerModal({
  open,
  wallets,
  connectingId,
  onSelect,
  onClose,
}: WalletPickerModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Select Solana wallet"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#181818] border border-[#272727] p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet size={18} className="text-[#4ADE80]" />
            <h2 className="title-2 text-white">Connect Solana wallet</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet picker"
            className="w-8 h-8 rounded-lg bg-[#272727] text-white flex items-center justify-center hover:bg-[#313131] cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {wallets.length > 0 ? (
          <div className="space-y-2">
            {wallets.map((w) => {
              const isBusy = connectingId === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={Boolean(connectingId)}
                  onClick={() => onSelect(w)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#000000] border border-[#272727] hover:border-white text-white transition-colors duration-200 cursor-pointer disabled:opacity-50"
                >
                  <span className="body-4">{w.name}</span>
                  <span className="caption-5 font-mono text-[#4ADE80]">
                    {isBusy ? 'Connecting...' : 'Detected'}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="body-6 text-[#9B9B9B]">
              No Solana browser wallet extension was detected. Install one of these wallets and
              refresh:
            </p>
            <div className="space-y-2">
              {[
                { name: 'Phantom', url: 'https://phantom.app/' },
                { name: 'Solflare', url: 'https://solflare.com/' },
                { name: 'Backpack', url: 'https://backpack.app/' },
              ].map((item) => (
                <a
                  key={item.name}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#000000] border border-[#272727] hover:border-[#313131] text-white body-5"
                >
                  <span>Install {item.name}</span>
                  <ArrowUpRight size={14} className="text-[#9B9B9B]" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
