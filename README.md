# Graveyard — Survivorship-Bias-Free Solana Backtester & LP Simulator

Built for **The Long Tail Hackathon** (CoinGecko API × Superteam on Solana) — **Trading & Financial Markets** track.

Live target: `https://graveyard-sol.pages.dev`

## What Graveyard Solves

Most Solana DEX backtesters only evaluate tokens that still have deep liquidity today. In the Solana long tail, the majority of pools drain or collapse within hours or days. Ignoring those dead pools creates massive **survivorship bias**, making losing strategies look profitable on paper.

Graveyard eliminates that blind spot with two live quantitative tools powered by **CoinGecko Onchain API**:

1. **Mode A — Survivorship-Bias-Free Strategy Backtester**
   - Pulls real cohorts of active, newly launched, and dying/dead Solana pools.
   - Replays chronological OHLCV candles with conservative intra-candle ordering (rug liquidity drain and stop loss checked before take profit).
   - Computes the **Survivorship Bias Delta**: side-by-side comparison of *Survivors-Only Returns* vs. *Graveyard Reality* (including dead/dying pools), dual equity curve, profit factor, max drawdown, and a per-pool audit table linking directly to GeckoTerminal.

2. **Mode B — Concentrated LP Position Simulator**
   - Searches and loads any live Solana pool across Meteora, Raydium, Orca, and PumpSwap.
   - Simulates exact concentrated liquidity math (`[P_lower, P_upper]` virtual liquidity `L`) candle-by-candle on real CoinGecko OHLCV and volume.
   - Outputs **Estimated Fee APR**, **Impermanent Loss (USD & %)**, **Net vs. HODL**, **% Time in Range**, and **Break-Even Fee APR**.

---

## How CoinGecko API Is Used

All market and onchain data is fetched server-side inside Cloudflare Pages Functions ([`functions/lib/coingecko.ts`](./functions/lib/coingecko.ts)) with edge caching (`caches.default`) so API keys are never exposed in client bundles:

- **Analyst / Pro Tier (`COINGECKO_API_KEY`):** Connects to `https://pro-api.coingecko.com/api/v3/onchain` using `x-cg-pro-api-key`.
- **Zero-Config Real Data Fallback:** When `COINGECKO_API_KEY` is omitted during local evaluation, Graveyard automatically queries CoinGecko's public GeckoTerminal onchain v2 endpoints (`https://api.geckoterminal.com/api/v2`) using the exact same JSON:API schema — **100% real live Solana pool & OHLCV data, zero fabricated numbers**.
- **Endpoints Used:**
  - `/networks/solana/trending_pools` & `/networks/solana/new_pools` (cohort construction including dying/dead pools)
  - `/search/pools?network=solana` (live LP pool search across Meteora, Raydium, Orca)
  - `/networks/solana/pools/{address}` (pool reserves, volume, DEX metadata, token mints)
  - `/networks/solana/pools/{address}/ohlcv/{timeframe}` (chronological historical OHLCV candles & volume)

> Market and onchain pool data powered by [CoinGecko API](https://www.coingecko.com/en/api).

---

## How Solana Is Used

- **Solana Onchain Pool Analytics:** Native support for Solana DEX pools (Meteora DLMM, Raydium CLMM/AMM, Orca Whirlpools, PumpSwap) and SPL token mints.
- **Solana Wallet Connection:** Connects directly to Phantom, Solflare, and Backpack browser wallets.
- **1-Click Jupiter Swap Routing:** Server-side proxy (`/api/jupiter/quote` and `/api/jupiter/swap`) fetches live Jupiter v1 quotes, price impact, and route venues for any surviving token or LP pair.
- **Solana Actions / Blinks:** Full Solana Actions spec (`/actions.json` + `/api/actions/swap`) allowing traders to copy and share verified backtested token swaps on X via `dial.to`.

---

## Local Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.dev.vars` (for Cloudflare Pages local runtime):
```bash
cp .env.example .dev.vars
```
Set your CoinGecko Analyst/Pro API key inside `.dev.vars` (never commit real keys):
```env
COINGECKO_API_KEY=your_coingecko_analyst_api_key
COINGECKO_API_TIER=analyst
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```
*(You can also leave `COINGECKO_API_KEY` empty to test immediately against CoinGecko's public onchain feed.)*

### 3. Build and run locally with Cloudflare Pages Functions
```bash
npm run build
npm run dev:cf
```
Open `http://127.0.0.1:8788`.

---

## Deploy to Cloudflare Pages (`graveyard-sol.pages.dev`)

```bash
npm run deploy
```
Then add `COINGECKO_API_KEY` as a secret environment variable in the Cloudflare Pages dashboard for `graveyard-sol` (Settings → Environment variables).
