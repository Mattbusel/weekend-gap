// Build the dataset: every Solana-listed xStock with a liquid pool and a US reference ticker.
import { tokenizedStocks, deepestPool, hourly, sessions, mintAccount } from "./data.js";
import { weekends, scoreWeekend, stats, nightStats } from "./gap.js";

export const tickerOf = (symbol) => symbol.replace(/X$/i, "").toUpperCase();

export async function build({ category = "xstocks-ecosystem", limit = 25, minReserveUsd = 100000, pages = 3, log = console.error } = {}) {
  const generated_at = new Date().toISOString();
  const universe = await tokenizedStocks(category, limit);
  const assets = [];
  for (const u of universe) {
    const ticker = tickerOf(u.symbol);
    const ref = await sessions(ticker);
    if (!ref || !ref.bars.length) { log(`skip ${u.symbol}: no reference ticker ${ticker}`); continue; }
    const pool = await deepestPool(u.mint);
    if (!pool || pool.reserve_usd < minReserveUsd) { log(`skip ${u.symbol}: deepest Solana pool liquidity $${Math.round(pool?.reserve_usd ?? 0)}`); continue; }
    const hours = await hourly(pool.address, pages);
    const mint = await mintAccount(u.mint);
    const rows = weekends(ref.bars).map((w) => scoreWeekend(w, hours)).filter(Boolean);
    const last = hours[hours.length - 1];
    const lastClose = ref.bars[ref.bars.length - 1];
    const live = last ? {
      token_price: last.c,
      token_candle_utc: new Date(last.t * 1000).toISOString().slice(0, 16) + "Z",
      reference_close: lastClose.close,
      reference_session: new Date(lastClose.t * 1000).toISOString().slice(0, 10),
      premium_pct: (last.c / lastClose.close - 1) * 100,
      cg_aggregate_price: u.cg_price,
      solana_vs_aggregate_pct: u.cg_price ? (pool.price_usd / u.cg_price - 1) * 100 : null,
    } : null;
    assets.push({ ...u, ticker, pool, mint_account: mint, live, weekends: rows, stats: stats(rows), hours_loaded: hours.length });
    log(`${u.symbol} (${ticker}): ${rows.length} weekends, live premium ${live ? live.premium_pct.toFixed(2) + "%" : "n/a"}`);
  }
  // Tracking check: an xStock whose pre-open price misses the open by more than 5% on a typical weekend does not track
  // its reference closely enough for gap calls (e.g. a different share class or a persistent issuer premium).
  for (const a of assets) {
    const errs = a.weekends.map((w) => Math.abs(w.error_pct)).sort((x, y) => x - y);
    a.median_abs_error_pct = errs.length ? errs[Math.floor((errs.length - 1) / 2)] : null;
    a.tracking_ok = a.median_abs_error_pct !== null && a.median_abs_error_pct <= 5;
  }
  const all = assets.filter((a) => a.tracking_ok).flatMap((a) => a.weekends);
  return { generated_at, source: "Coingecko API (onchain Solana pools, xStocks category) + Yahoo Finance chart API (regular sessions) + Solana RPC (mint accounts)", method: "implied gap = token close of the last hourly candle ending >= 30 min before the next regular open / previous regular close - 1; actual gap = next regular open / previous regular close - 1", assets, overall: stats(all), overall_night: nightStats(all) };
}
