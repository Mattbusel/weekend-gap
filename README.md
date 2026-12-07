# Weekend Gap

**What 24/7 tokenized stocks on Solana say about Monday's open.**

US stock markets close from Friday 4 pm to Monday 9:30 am ET. Tokenized stocks (xStocks) keep trading on Solana DEXes all weekend. Weekend Gap measures, for every liquid xStock on Solana:

- **Now:** how far the token's Solana DEX price sits from its stock's last regular close (the gap the token is pricing in), with the pool's liquidity and the mint's Token-2022 controls next to it.
- **Track record:** weekend by weekend, whether the token's price going into the open called the opening gap, compared with the "no gap" guess.

Live page (rebuilt hourly on weekends by GitHub Actions): **https://mattbusel.github.io/weekend-gap/**

Built for Long Tail, the Coingecko API x Superteam Solana hackathon (Trading & Financial Markets track). All code was written during the hackathon (repo created December 7, 2026).

## Result at the time of writing (December 7, 2026)

16 xStocks with a Solana pool of $100K+ liquidity, 281 asset-weekends over the last ~4 months:

| Snapshot | Gap direction called | Mean abs. error | Mean abs. error of "no gap" | Correlation |
|---|---|---|---|---|
| Token price going into the open (last hourly candle ending 30+ min before 9:30 ET) | 85.9% of 255 gaps of 0.1%+ | 0.69% | 1.81% | 0.96 |
| Weekend trading only (last candle ending by 00:00 UTC, before US pre-market) | 65.5% of 255 | 1.53% | 1.81% | 0.69 |

The live page recomputes these numbers on every build; `docs/data.json` holds every row behind them. One asset (STRCx vs STRC) is left out of the totals because its token does not track the reference (median miss over 5%); the page shows it and why.

![Track record and live premiums](docs/img/top.png)
![Every weekend, scored](docs/img/weekends.png)

## How it works

1. **Universe** (Coingecko): `GET /coins/markets?category=xstocks-ecosystem` for the tokenized stocks Coingecko tracks, `GET /coins/{id}` for each one's Solana mint.
2. **Deepest Solana pool** (Coingecko onchain): `GET /onchain/networks/solana/tokens/{mint}/pools`, keeping pools where the xStock is the base token; pools under $100K of liquidity are skipped.
3. **Hourly history** (Coingecko onchain): `GET /onchain/networks/solana/pools/{pool}/ohlcv/hour`, paged back with `before_timestamp` (3,000 hours).
4. **Reference sessions**: regular-session daily bars of the underlying ticker (Yahoo Finance chart API): each bar's timestamp is the session open, so the pre-open snapshot lines up with the real open time in summer and winter.
5. **Weekends**: any gap of 2.5+ days between sessions (weekends and long weekends). For each one:
   - implied gap = token price going into the open / previous regular close - 1
   - actual gap = next regular open / previous regular close - 1
   - also the same with the token price at midnight UTC (weekend trading only)
6. **Mint controls** (Solana RPC): `getAccountInfo` on each xStock mint: token program, mint/freeze authority and Token-2022 extensions (permanent delegate, pausable, transfer hook, scaled UI amount...), shown next to the live premium so the risk is visible.

`src/gap.js` holds the scoring as pure functions with tests (`npm test`).

## How Coingecko API is used

Coingecko is the market data behind every number on the page except the reference stock sessions: the xStocks universe and their Solana mints (`/coins/markets` with the `xstocks-ecosystem` category, `/coins/{id}`), the Solana pools per token and their liquidity (`/onchain/networks/solana/tokens/{mint}/pools`), and the hourly price history of the deepest pool going back about four months (`/onchain/networks/solana/pools/{pool}/ohlcv/hour` with `before_timestamp`). Coingecko's aggregated price is kept in `data.json` next to the Solana pool price. Coingecko data is attributed on the page.

## How Solana is used

The whole signal is Solana on-chain trading: the prices are Solana DEX pools (Raydium, Meteora, Orca...) trading xStock SPL Token-2022 mints while the stock market is closed. The tool also reads each xStock mint account from Solana mainnet to show its token program, authorities and Token-2022 extensions (xStocks carry a permanent delegate and a pausable config), which a trader should know before acting on a premium.

## Run it

```
git clone https://github.com/Mattbusel/weekend-gap && cd weekend-gap
cp .env.example .env    # CG_PRO_API_KEY (hackathon Analyst key) or CG_DEMO_API_KEY
node bin/weekend-gap.js now                 # live premiums in the terminal
node bin/weekend-gap.js build --out docs    # data.json + index.html
npm test
```

No dependencies beyond Node.js 20+.

## Limits

- The Solana pool price can move on thin weekend liquidity; the page shows each pool's liquidity.
- Yahoo's daily bars are split-adjusted; the scoring compares same-day bars, so a split inside a weekend would show as an outlier.
- A premium is not an arbitrage: xStocks track the share plus issuer, mint/redeem and DEX costs. This is research, not investment advice.

Market data provided by [CoinGecko](https://www.coingecko.com/en/api). Built by Tensorust.

## License

MIT. Copyright (c) 2026 Tensorust LLC.
