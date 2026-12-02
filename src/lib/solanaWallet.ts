export interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58(): string; toString(): string };
  connect: () => Promise<{ publicKey: { toBase58(): string; toString(): string } }>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (tx: unknown) => Promise<{ signature: string } | string>;
}

declare global {
  interface Window {
    solana?: SolanaProvider;
    phantom?: { solana?: SolanaProvider };
    solflare?: SolanaProvider;
    backpack?: { solana?: SolanaProvider };
  }
}

export function detectSolanaProvider(): { name: string; provider: SolanaProvider } | null {
  if (typeof window === 'undefined') return null;
  if (window.phantom?.solana) return { name: 'Phantom', provider: window.phantom.solana };
  if (window.solflare) return { name: 'Solflare', provider: window.solflare };
  if (window.backpack?.solana) return { name: 'Backpack', provider: window.backpack.solana };
  if (window.solana) return { name: 'Solana Wallet', provider: window.solana };
  return null;
}

export function shortenAddress(addr: string): string {
  if (addr.length <= 10) return addr;
  return `${addr.slice(0, 4)}...${addr.slice(-4)}`;
}

export function buildBlinkUrl(tokenMint: string, symbol: string, poolAddress?: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://graveyard-sol.pages.dev';
  const params = new URLSearchParams({ token: tokenMint, symbol });
  if (poolAddress) params.set('pool', poolAddress);
  const actionUrl = `${origin}/api/actions/swap?${params.toString()}`;
  return `https://dial.to/?action=${encodeURIComponent(`solana-action:${actionUrl}`)}`;
}
