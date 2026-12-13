export interface SolanaPublicKeyLike {
  toBase58?: () => string;
  toString?: () => string;
}

export interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  isConnected?: boolean;
  publicKey?: SolanaPublicKeyLike | string | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<unknown>;
  disconnect?: () => Promise<void>;
  signAndSendTransaction?: (tx: unknown) => Promise<{ signature: string } | string>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
  off?: (event: string, cb: (...args: unknown[]) => void) => void;
}

export interface DetectedWallet {
  id: string;
  name: string;
  provider: SolanaProvider;
}

declare global {
  interface Window {
    solana?: SolanaProvider;
    phantom?: { solana?: SolanaProvider };
    solflare?: SolanaProvider;
    backpack?: { solana?: SolanaProvider };
    okxwallet?: { solana?: SolanaProvider };
    coinbaseSolana?: SolanaProvider;
  }
}

export function extractPublicKey(resp: unknown, provider?: SolanaProvider | null): string | null {
  const candidates: unknown[] = [
    (resp as { publicKey?: unknown } | null)?.publicKey,
    provider?.publicKey,
  ];

  for (const pk of candidates) {
    if (!pk) continue;
    if (typeof pk === 'string' && pk.length >= 32) return pk;
    const obj = pk as SolanaPublicKeyLike;
    if (typeof obj.toBase58 === 'function') {
      const b58 = obj.toBase58();
      if (b58 && b58.length >= 32) return b58;
    }
    if (typeof obj.toString === 'function') {
      const str = obj.toString();
      if (str && str.length >= 32 && str !== '[object Object]') return str;
    }
  }
  return null;
}

export function detectAllSolanaWallets(): DetectedWallet[] {
  if (typeof window === 'undefined') return [];
  const found: DetectedWallet[] = [];
  const seenProviders = new Set<SolanaProvider>();

  const push = (id: string, name: string, provider?: SolanaProvider) => {
    if (!provider || typeof provider.connect !== 'function') return;
    if (seenProviders.has(provider)) return;
    seenProviders.add(provider);
    found.push({ id, name, provider });
  };

  push('phantom', 'Phantom', window.phantom?.solana);
  push('solflare', 'Solflare', window.solflare);
  push('backpack', 'Backpack', window.backpack?.solana);
  push('okx', 'OKX Wallet', window.okxwallet?.solana);
  push('coinbase', 'Coinbase Wallet', window.coinbaseSolana);

  // Fallback generic window.solana (e.g. Brave, Glow, Jupiter Wallet) if not already added
  if (window.solana && !seenProviders.has(window.solana)) {
    const label = window.solana.isPhantom
      ? 'Phantom'
      : window.solana.isSolflare
        ? 'Solflare'
        : window.solana.isBackpack
          ? 'Backpack'
          : 'Solana Wallet';
    push('solana-default', label, window.solana);
  }

  return found;
}

export function detectSolanaProvider(): DetectedWallet | null {
  const all = detectAllSolanaWallets();
  return all[0] || null;
}

/**
 * Connects a Solana wallet reliably across Phantom (returns { publicKey }),
 * Solflare (returns boolean true and sets provider.publicKey), and Backpack.
 */
export async function connectWalletProvider(wallet: DetectedWallet): Promise<string> {
  const { provider } = wallet;

  // Already connected with a valid public key
  const existing = extractPublicKey(null, provider);
  if (provider.isConnected && existing) {
    return existing;
  }

  // Listen for async 'connect' event in case the extension resolves connect() before populating publicKey
  let eventPubkey: string | null = null;
  const onConnect = (pk: unknown) => {
    eventPubkey = extractPublicKey({ publicKey: pk }, provider);
  };
  provider.on?.('connect', onConnect);

  try {
    const resp = await provider.connect();
    let pubkey = extractPublicKey(resp, provider) || eventPubkey;

    // Some extensions (e.g. Solflare) populate provider.publicKey on the next microtask/frame
    if (!pubkey) {
      await new Promise((r) => setTimeout(r, 150));
      pubkey = extractPublicKey(resp, provider) || eventPubkey;
    }

    if (!pubkey) {
      throw new Error(
        `${wallet.name} approved connection but did not expose a public key. Unlock ${wallet.name} and try again.`
      );
    }

    return pubkey;
  } finally {
    provider.off?.('connect', onConnect);
  }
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
