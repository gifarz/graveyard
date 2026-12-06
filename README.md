<div align="center">

<img src="./public/favicon.svg" alt="Graveyard Logo" width="72" height="72" />

# GRAVEYARD

### Survivorship-Bias-Free Solana DEX Backtester & Concentrated LP Simulator

Built for **The Long Tail Hackathon** (CoinGecko API × Superteam on Solana) — **Trading & Financial Markets** Track

[![Live App](https://img.shields.io/badge/Live%20App-graveyard--sol.pages.dev-4ADE80?style=for-the-badge&logo=cloudflarepages&logoColor=black)](https://graveyard-sol.pages.dev)
[![Terminal](https://img.shields.io/badge/Quant%20Terminal-%2Fapp-FFFFFF?style=for-the-badge)](https://graveyard-sol.pages.dev/app)
[![Methodology](https://img.shields.io/badge/Methodology-%2Fmethodology-9B9B9B?style=for-the-badge)](https://graveyard-sol.pages.dev/methodology)
[![Powered by CoinGecko API](https://img.shields.io/badge/Data-CoinGecko%20Onchain%20API-8DC63F?style=for-the-badge)](https://www.coingecko.com/en/api)
[![Solana](https://img.shields.io/badge/Network-Solana%20Mainnet-9945FF?style=for-the-badge&logo=solana&logoColor=white)](https://solana.com)

</div>

---

## Why Graveyard?

Most Solana DEX backtesters only scan tokens that still have deep liquidity today. In the Solana long tail, the majority of pools drain or collapse within hours. Ignoring those dead pools creates severe **survivorship bias**, making losing strategies appear wildly profitable on paper.

**Graveyard** exposes the real edge before you risk a single SOL by replaying **launch-anchored CoinGecko Solana pool history** across both surviving and drained pools (net of venue fees, constant-product price impact, and rug slippage), breaking down **what predicted pool death**, simulating **5-width Optimal LP Ranges**, and letting traders sign swaps directly in-app via **Jupiter v1** and **Solana Blinks**.

---

## Live Screenshots

### 1. Live Launch Cohort Survival Scanner (`/`)
*Powered live by `/api/hero-cohort` (48 real Solana pools launched 48h–120h ago via CoinGecko Pro Megafilter).*

![Graveyard Live Hero Survival Scanner](./docs/screenshots/hero-scanner.png)

### 2. Mode A — Survivorship Bias Delta & Net Execution Costs (`/app`)
*Compares naive Survivors-Only return against full Graveyard Reality net of AMM impact, venue fees, and rug slippage, with 95% bootstrap confidence intervals.*

![Graveyard Survivorship Bias Delta](./docs/screenshots/backtester-delta.png)

### 3. Inline Entry → Exit Trade Replay & Token Risk Inspector (`/app`)
*Click any trade row to inspect its chronological price path alongside GT Score, holder concentration, dev holding %, and mint/freeze authority flags, or click **Sim LP** on any survivor to jump directly to Mode B.*

![Graveyard Inline Trade Replay Sparkline](./docs/screenshots/trade-replay-sparkline.png)

### 4. Mode B — Concentrated LP Simulator & 5-Width Optimal Range Matrix (`/app?mode=lp`)
*Evaluates `±5%`, `±10%`, `±15%`, `±30%`, and `Full` ranges simultaneously on real CoinGecko OHLCV & volume to highlight the optimal historical range against HODL.*

![Graveyard LP Optimal Range Matrix](./docs/screenshots/lp-optimal-range.png)

---

## Core Modules

| Module | What It Does | Key Outputs |
| --- | --- | --- |
| **Mode A — Strategy Backtester** | Replays launch-anchored cohorts (`36h–72h`, `48h–120h`, `4d–7d`, `Graduated DEXs`) with `Rug > Stop Loss > Take Profit` ordering, round-trip venue fees, constant-product impact, and pre-trade risk filters. | **Survivorship Bias Delta + 95% Bootstrap CI**, Dual Equity Curve, **What Predicted Pool Death?** Factor Panel, Inline Entry→Exit Sparkline, Shareable `?cfg=` Permalinks |
| **Mode B — LP Position Simulator** | Models concentrated liquidity (`[Pa, Pb]` virtual liquidity `L`) on live **Meteora, Raydium, Orca, and PumpSwap** pools candle-by-candle using real OHLCV & volume. | **5-Width Optimal Range Matrix** (`±5%` to `Full`), **Estimated Fee APR**, **Impermanent Loss (USD & %)**, **Net vs. HODL**, **% Time in Range**, **Break-Even Fee APR** |
| **Solana Execution & Blinks** | Connects Phantom, Solflare, or Backpack directly inside the terminal for in-app swap signing and X Blink sharing. | Live **Jupiter v1** quotes & routes, in-app `@solana/web3.js` `VersionedTransaction` signing + Solscan link, spec-compliant **Solana Actions / Blinks** (`2.1.3`) |

---

## System Architecture

```mermaid
flowchart LR
    U[Trader Browser UI<br/>React · Vite · GSAP · Lenis] -->|HTTPS /api/*| CF[Cloudflare Pages Functions<br/>Hono Edge Proxy + Edge Cache]
    CF -->|x-cg-pro-api-key<br/>Megafilter · OHLCV · Token Info| CG[CoinGecko Onchain API<br/>Solana Pools · Risk · OHLCV]
    CF -->|Quote & Swap v1| JUP[Jupiter Aggregator<br/>Solana Mainnet Routing]
    CF -->|Solana Actions 2.1.3| BLINK[Solana Blinks / dial.to<br/>Shareable X Swap Cards]
    U -->|VersionedTransaction Sign| W[Phantom / Solflare / Backpack]
```

---

## How CoinGecko API Is Used

All CoinGecko requests execute **strictly server-side** inside [`functions/lib/coingecko.ts`](./functions/lib/coingecko.ts) using the `COINGECKO_API_KEY` environment secret (never exposed in client bundles) with in-isolate + Cloudflare Edge caching:

| Endpoint | Purpose in Graveyard |
| --- | --- |
| `GET /onchain/pools/megafilter` | Pulls unbiased launch-anchored Solana cohorts (`pool_created_hour_min`/`max`, `sort=pool_created_at_desc`, `dexes`, `include=base_token`) including dead/drained pools and same-window survivors |
| `GET /onchain/networks/solana/tokens/{address}/info` | Enriches every cohort token with `gt_score`, `holders.distribution_percentage.top_10`, `developer_holding_percentage`, `mint_authority`, and `freeze_authority` for Factor Analysis and Pre-Trade Risk Filters |
| `GET /onchain/networks/solana/pools/{address}/ohlcv/{timeframe}` | Supplies 120-hour chronological OHLCV candles and volume for launch-anchored trade replay, inline sparklines, and concentrated LP fee vs. IL simulation |
| `GET /onchain/networks/solana/trending_pools` & `new_pools` | Powers the live Solana marquee ticker and Mode B quick-pick pool list with real token logos |
| `GET /onchain/search/pools?network=solana` | Enables instant search across Meteora, Raydium, Orca, and PumpSwap pools |

- **Automatic Tier Routing:** Uses `https://pro-api.coingecko.com/api/v3/onchain` (`x-cg-pro-api-key`) for Analyst/Pro keys, automatically falls back to `https://api.coingecko.com/api/v3/onchain` (`x-cg-demo-api-key`) for Demo keys, and supports GeckoTerminal's public Solana onchain feed locally — **zero fabricated data**.
- **Full Quant Documentation:** See [`/methodology`](https://graveyard-sol.pages.dev/methodology) for exact outcome rules, cost formulas, CLMM math, and known limitations.

---

## How Solana Is Used

- **Solana Onchain Pool Intelligence:** Built natively around Solana DEX liquidity pools (Pump.fun, PumpSwap, Meteora DLMM/DAMM, Raydium CLMM/AMM, Orca Whirlpools) and SPL token mints.
- **In-App Transaction Signing:** Deserializes Jupiter `VersionedTransaction` payloads via `@solana/web3.js` and calls `provider.signAndSendTransaction()` directly in Phantom, Solflare, or Backpack with live Solscan transaction links ([`src/components/JupiterSwapDrawer.tsx`](./src/components/JupiterSwapDrawer.tsx)).
- **Solana Actions & Blinks:** Implements [`/actions.json`](./public/actions.json) and `/api/actions/swap` with `X-Action-Version: 2.1.3`, `X-Blockchain-Ids`, and exposed CORS headers so any surviving backtested token can be shared on X via `dial.to`.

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

Market data, token logos, security/holder metrics, pool liquidity, and historical OHLCV candles are powered by **[CoinGecko API](https://www.coingecko.com/en/api)**.
Solana swap routing powered by **[Jupiter](https://jup.ag)**.
