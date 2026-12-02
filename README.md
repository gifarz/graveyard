<div align="center">

<img src="./public/favicon.svg" alt="Graveyard Logo" width="72" height="72" />

# GRAVEYARD

### Survivorship-Bias-Free Solana DEX Backtester & Concentrated LP Simulator

Built for **The Long Tail Hackathon** (CoinGecko API × Superteam on Solana) — **Trading & Financial Markets** Track

[![Live App](https://img.shields.io/badge/Live%20App-graveyard--sol.pages.dev-4ADE80?style=for-the-badge&logo=cloudflarepages&logoColor=black)](https://graveyard-sol.pages.dev)
[![Terminal](https://img.shields.io/badge/Quant%20Terminal-%2Fapp-FFFFFF?style=for-the-badge)](https://graveyard-sol.pages.dev/app)
[![Powered by CoinGecko API](https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-8DC63F?style=for-the-badge)](https://www.coingecko.com/en/api)
[![Solana](https://img.shields.io/badge/Network-Solana%20Mainnet-9945FF?style=for-the-badge&logo=solana&logoColor=white)](https://solana.com)

</div>

---

## Why Graveyard?

Most Solana DEX backtesters only scan tokens that still have deep liquidity today. In the Solana long tail, the majority of pools drain or collapse within hours. Ignoring those dead pools creates severe **survivorship bias**, making losing strategies appear wildly profitable on paper.

**Graveyard** exposes the real edge before you risk a single SOL by replaying **real CoinGecko Solana pool history** across both surviving and drained pools, simulating exact concentrated LP math, and letting you act immediately via **Jupiter v1** and **Solana Blinks**.

---

## Core Modules

| Module | What It Does | Key Outputs |
| --- | --- | --- |
| **Mode A — Strategy Backtester** | Replays entry/exit rules across real Solana pool cohorts (*active, dying, and drained*) using chronological OHLCV with conservative intrabar ordering (`Rug > Stop Loss > Take Profit`). | **Survivorship Bias Delta**, Dual Equity Curve (*Survivors Only vs. Graveyard Reality*), Win Rate, Profit Factor, Max Drawdown, Per-Pool GeckoTerminal Audit Table |
| **Mode B — LP Position Simulator** | Models concentrated liquidity (`[P_lower, P_upper]` virtual liquidity `L`) on live **Meteora, Raydium, Orca, and PumpSwap** pools candle-by-candle using real OHLCV & volume. | **Estimated Fee APR**, **Impermanent Loss (USD & %)**, **Net vs. HODL**, **% Time in Range**, **Break-Even Fee APR**, LP vs. HODL Curve |
| **Solana Execution & Blinks** | Connects Phantom, Solflare, or Backpack directly inside the terminal for live swaps and social sharing. | Live **Jupiter v1** quotes & routes, 1-click swap drawer, shareable **Solana Actions / Blinks** (`dial.to`) |

---

## System Architecture

```mermaid
flowchart LR
    U[Trader Browser UI<br/>React · Vite · GSAP · Lenis] -->|HTTPS /api/*| CF[Cloudflare Pages Functions<br/>Hono Edge Proxy + Edge Cache]
    CF -->|x-cg-pro-api-key<br/>or Demo/Public fallback| CG[CoinGecko Onchain API<br/>Solana Pools · Tokens · OHLCV]
    CF -->|Quote & Swap v1| JUP[Jupiter Aggregator<br/>Solana Mainnet Routing]
    CF -->|Solana Actions Spec| BLINK[Solana Blinks / dial.to<br/>Shareable X Swap Cards]
    U -->|Wallet Standard| W[Phantom / Solflare / Backpack]
```

---

## How CoinGecko API Is Used

All CoinGecko requests execute **strictly server-side** inside [`functions/lib/coingecko.ts`](./functions/lib/coingecko.ts) using the `COINGECKO_API_KEY` environment secret (never exposed in client bundles) with in-isolate + Cloudflare Edge caching:

| Endpoint | Purpose in Graveyard |
| --- | --- |
| `GET /networks/solana/trending_pools?include=base_token` | Fetches active Solana pools, TVL, 24h volume, and real token logos (`included`) |
| `GET /networks/solana/new_pools?include=base_token` | Pulls newly launched and rapidly decaying/dead Solana pools to eliminate survivorship bias |
| `GET /search/pools?network=solana&include=base_token` | Powers real-time pool search across Meteora, Raydium, Orca, and PumpSwap |
| `GET /networks/solana/pools/{address}?include=base_token` | Retrieves exact pool reserves, DEX venue, token mints, and logo for LP simulation |
| `GET /networks/solana/pools/{address}/ohlcv/{timeframe}` | Supplies chronological minute/hour/day OHLCV candles and candle volume for backtesting & LP math |

- **Automatic Tier Routing:** Uses `https://pro-api.coingecko.com/api/v3/onchain` (`x-cg-pro-api-key`) for Analyst/Pro keys, automatically falls back to `https://api.coingecko.com/api/v3/onchain` (`x-cg-demo-api-key`) for Demo keys, and supports GeckoTerminal's public Solana onchain feed when running locally with no key — **zero fabricated data**.

---

## How Solana Is Used

- **Solana Onchain Pool Intelligence:** Built natively around Solana DEX liquidity pools (Meteora DLMM, Raydium CLMM/AMM, Orca Whirlpools, PumpSwap) and SPL token mints.
- **Browser Wallet Integration:** Direct connection to **Phantom**, **Solflare**, and **Backpack** wallets ([`src/lib/solanaWallet.ts`](./src/lib/solanaWallet.ts)).
- **Jupiter Swap v1 Proxy:** Live quote, price impact, and DEX route inspection via `/api/jupiter/quote` and `/api/jupiter/swap`.
- **Solana Actions & Blinks:** Implements [`/actions.json`](./public/actions.json) and `/api/actions/swap` (`X-Action-Version: 2.1.3`) so any surviving backtested token or LP pair can be shared on X as an executable Blink.

---

## Local Development

### Prerequisites
- Node.js `v20+`
- npm

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.dev.vars` (ignored by git — **never commit real API keys**):
```bash
cp .env.example .dev.vars
```
Edit `.dev.vars`:
```env
COINGECKO_API_KEY=your_coingecko_api_key
COINGECKO_API_TIER=analyst
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

### 3. Build & run locally (Frontend + Cloudflare Pages Functions)
```bash
npm run build
npm run dev:cf
```
Open `http://127.0.0.1:8788`.

---

## Deploying to Cloudflare Pages

```bash
# 1. Authenticate Wrangler
npx wrangler login

# 2. Set your CoinGecko API key as an encrypted production secret
npx wrangler pages secret put COINGECKO_API_KEY --project-name=graveyard-sol

# 3. Build and deploy (secrets activate on the next deployment)
npm run deploy
```

---

## Attribution

Market data, token logos, pool liquidity, and historical OHLCV candles are powered by **[CoinGecko API](https://www.coingecko.com/en/api)**.
Solana swap routing powered by **[Jupiter](https://jup.ag)**.
