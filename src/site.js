// Static page from the build result. Every figure shown is in data.json next to it.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const pct = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? "n/a" : (x > 0 ? "+" : "") + x.toFixed(d) + "%");
const usd = (x) => (x >= 1e6 ? "$" + (x / 1e6).toFixed(2) + "M" : x >= 1e3 ? "$" + (x / 1e3).toFixed(0) + "K" : "$" + x.toFixed(2));
const cls = (x) => (x > 0 ? "up" : x < 0 ? "dn" : "");

export function render(d) {
  const live = d.assets.filter((a) => a.live).sort((a, b) => Math.abs(b.live.premium_pct) - Math.abs(a.live.premium_pct));
  const liveRows = live.map((a) => `<tr><td><b>${esc(a.symbol)}</b><br><span class=m>${esc(a.name)}${a.tracking_ok ? "" : "<br>does not track " + esc(a.ticker) + ": excluded"}</span></td><td>$${a.live.token_price.toFixed(2)}<br><span class=m>${esc(a.live.token_candle_utc)}</span></td><td>$${a.live.reference_close.toFixed(2)}<br><span class=m>${esc(a.ticker)} close ${esc(a.live.reference_session)}</span></td><td class="${cls(a.live.premium_pct)}"><b>${pct(a.live.premium_pct)}</b></td><td>${usd(a.pool.reserve_usd)}<br><span class=m>${esc(a.pool.name)} on ${esc(a.pool.dex)}</span></td><td>${a.stats.n ? `${a.stats.direction_hit_pct === null ? "n/a" : a.stats.direction_hit_pct.toFixed(0) + "%"} of ${a.stats.direction_n}` : "n/a"}</td><td class=m>${a.mint_account ? esc(a.mint_account.extensions.join(", ") || "none") : "n/a"}${a.mint_account?.permanent_delegate ? "<br>permanent delegate: " + esc(a.mint_account.permanent_delegate.slice(0, 8)) + "..." : ""}</td></tr>`).join("\n");
  const o = d.overall;
  const bt = d.assets.flatMap((a) => a.weekends.map((w) => ({ ...w, symbol: a.symbol }))).sort((a, b) => (a.next_session < b.next_session ? 1 : a.next_session > b.next_session ? -1 : a.symbol < b.symbol ? -1 : 1));
  const btRows = bt.map((w) => `<tr><td>${esc(w.symbol)}</td><td>${esc(w.friday_session)} &rarr; ${esc(w.next_session)}</td><td>$${w.prev_close.toFixed(2)}</td><td>$${w.token_pre_open.toFixed(2)}<br><span class=m>${esc(w.token_candle_utc)}</span></td><td>$${w.next_open.toFixed(2)}</td><td class="${cls(w.implied_gap_pct)}">${pct(w.implied_gap_pct)}</td><td class="${cls(w.actual_gap_pct)}">${pct(w.actual_gap_pct)}</td><td>${pct(w.error_pct)}</td></tr>`).join("\n");
  const per = d.assets.filter((a) => a.stats.n).map((a) => `<tr><td>${esc(a.symbol)}</td><td>${a.stats.n}</td><td>${a.stats.direction_hit_pct === null ? "n/a" : a.stats.direction_hit_pct.toFixed(0) + "% of " + a.stats.direction_n}</td><td>${a.stats.mae_pct.toFixed(2)}%</td><td>${a.stats.mae_naive_pct.toFixed(2)}%</td><td>${a.stats.correlation === null ? "n/a" : a.stats.correlation.toFixed(2)}</td><td>${a.median_abs_error_pct?.toFixed(2)}%${a.tracking_ok ? "" : " (excluded)"}</td></tr>`).join("\n");
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Weekend Gap: what 24/7 tokenized stocks on Solana say about Monday's open</title>
<style>body{font:15px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;max-width:1150px;margin:24px auto;padding:0 16px;color:#101828}table{border-collapse:collapse;width:100%;font-size:13px;margin:8px 0 24px}td,th{border-bottom:1px solid #eaecf0;padding:6px 8px;text-align:left;vertical-align:top}.m{color:#475467;font-family:ui-monospace,Consolas,monospace;font-size:11px}.up{color:#067647}.dn{color:#b42318}.k{display:inline-block;margin:0 18px 10px 0;padding:10px 14px;border:1px solid #eaecf0;border-radius:8px}.k b{display:block;font-size:22px}</style></head><body>
<h1>Weekend Gap</h1>
<p>US stock markets close for the weekend; tokenized stocks (xStocks) keep trading on Solana. This page measures how far each xStock's Solana DEX price sits from its stock's last regular close, and backtests the question that matters: <b>did the token's price going into Monday's open call the opening gap?</b></p>
<p class=m>Updated ${esc(d.generated_at)} &middot; ${esc(d.method)}</p>
<h2>Track record (all tracking assets, all weekends)</h2>
<div><span class=k><b>${o.n}</b>asset-weekends</span><span class=k><b>${o.direction_hit_pct === null || o.direction_hit_pct === undefined ? "n/a" : o.direction_hit_pct.toFixed(0) + "%"}</b>gap direction called (of ${o.direction_n} gaps of 0.1%+)</span><span class=k><b>${o.mae_pct?.toFixed(2) ?? "n/a"}%</b>mean abs. error (token)</span><span class=k><b>${o.mae_naive_pct?.toFixed(2) ?? "n/a"}%</b>mean abs. error (assume no gap)</span><span class=k><b>${o.correlation?.toFixed(2) ?? "n/a"}</b>correlation</span></div>
${d.assets.some((a) => !a.tracking_ok) ? `<p class=m>Left out of the track record because the token does not track its reference (median miss over 5%): ${d.assets.filter((a) => !a.tracking_ok).map((a) => `${esc(a.symbol)} vs ${esc(a.ticker)} (median miss ${a.median_abs_error_pct?.toFixed(1)}%)`).join(", ")}.</p>` : ""}
<p>Using only weekend trading (the token's price at midnight UTC before the session, ahead of US pre-market): gap direction called ${d.overall_night?.direction_hit_pct === null || d.overall_night?.direction_hit_pct === undefined ? "n/a" : d.overall_night.direction_hit_pct.toFixed(0) + "%"} of ${d.overall_night?.direction_n ?? 0} times, mean abs. error ${d.overall_night?.mae_pct?.toFixed(2) ?? "n/a"}% vs ${d.overall_night?.mae_naive_pct?.toFixed(2) ?? "n/a"}% for "no gap", correlation ${d.overall_night?.correlation?.toFixed(2) ?? "n/a"}.</p>
<h2>Now: token price vs last regular close</h2>
<table><tr><th>xStock</th><th>Solana DEX price</th><th>Reference</th><th>Premium</th><th>Deepest Solana pool</th><th>Gap direction record</th><th>Mint (Token-2022 extensions)</th></tr>${liveRows}</table>
<h2>By asset</h2>
<table><tr><th>xStock</th><th>Weekends</th><th>Direction called</th><th>MAE token</th><th>MAE no-gap</th><th>Correlation</th><th>Median miss</th></tr>${per}</table>
<h2>Every weekend</h2>
<table><tr><th>xStock</th><th>Weekend</th><th>Prev. close</th><th>Token going into open</th><th>Next open</th><th>Implied gap</th><th>Actual gap</th><th>Error</th></tr>${btRows}</table>
<h2>Read this before trading on it</h2>
<ul><li>Pool prices come from Solana DEX pools (deepest pool per token, Coingecko onchain data). Thin weekend liquidity can move them without information; check the pool's liquidity column.</li>
<li>xStock mints are Token-2022 accounts; the extensions column is read from Solana. A permanent delegate can move or burn holders' tokens (used for issuer compliance).</li>
<li>A token premium is not free money: xStocks track the share plus issuer, redemption and DEX costs. This is research, not investment advice.</li></ul>
<p class=m>Raw numbers: <a href="data.json">data.json</a>. Market data provided by <a href="https://www.coingecko.com/en/api">CoinGecko</a>; reference sessions from Yahoo Finance; mint accounts from Solana mainnet. Source: <a href="https://github.com/Mattbusel/weekend-gap">github.com/Mattbusel/weekend-gap</a>. Built by Tensorust.</p>
</body></html>
`;
}
