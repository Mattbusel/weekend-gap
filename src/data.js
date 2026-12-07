// Data sources: Coingecko (tokenized stocks, Solana pools, hourly OHLCV), Yahoo Finance chart API (reference sessions),
// Solana RPC (mint accounts). Every fetch is cached under .cache/ for the run so a build is reproducible from its inputs.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cgBase() {
  if (process.env.CG_PRO_API_KEY) return { base: "https://pro-api.coingecko.com/api/v3", h: { "x-cg-pro-api-key": process.env.CG_PRO_API_KEY } };
  if (process.env.CG_DEMO_API_KEY) return { base: "https://api.coingecko.com/api/v3", h: { "x-cg-demo-api-key": process.env.CG_DEMO_API_KEY } };
  throw new Error("Set CG_PRO_API_KEY or CG_DEMO_API_KEY");
}

async function getJson(url, headers = {}, tries = 5) {
  let last;
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 weekend-gap", ...headers } });
    if (r.status === 429 || r.status >= 500) { last = new Error(`${r.status} ${url.split("?")[0]}`); await sleep(1500 * (i + 1)); continue; }
    if (!r.ok) return { status: r.status, body: null };
    return { status: 200, body: await r.json() };
  }
  throw last;
}

export async function cg(path, params = {}) {
  const { base, h } = cgBase();
  const qs = new URLSearchParams(params).toString();
  const r = await getJson(base + path + (qs ? "?" + qs : ""), h);
  return r.body;
}

/** Tokenized stocks Coingecko tracks in a category, with their Solana mint when they have one. */
export async function tokenizedStocks(category = "xstocks-ecosystem", limit = 25) {
  const coins = (await cg("/coins/markets", { vs_currency: "usd", category, per_page: limit, page: 1, order: "market_cap_desc" })) ?? [];
  const out = [];
  for (const c of coins) {
    const d = await cg(`/coins/${c.id}`, { localization: "false", tickers: "false", market_data: "false", community_data: "false", developer_data: "false" });
    const mint = d?.platforms?.solana;
    if (mint) out.push({ id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, mint, cg_price: c.current_price, market_cap: c.market_cap, volume_24h: c.total_volume });
  }
  return out;
}

/** Deepest Solana pool where the token is the base asset. */
export async function deepestPool(mint) {
  const j = await cg(`/onchain/networks/solana/tokens/${mint}/pools`, { page: 1 });
  const ps = (j?.data ?? []).filter((p) => p.relationships?.base_token?.data?.id === `solana_${mint}`)
    .map((p) => ({ address: p.attributes.address, name: p.attributes.name, dex: p.relationships?.dex?.data?.id, reserve_usd: Number(p.attributes.reserve_in_usd ?? 0), price_usd: Number(p.attributes.base_token_price_usd), volume_24h: Number(p.attributes.volume_usd?.h24 ?? 0) }))
    .sort((a, b) => b.reserve_usd - a.reserve_usd);
  return ps[0] ?? null;
}

/** Hourly candles (UTC seconds) for a pool, paging back `pages` x 1000 hours. */
export async function hourly(pool, pages = 2) {
  let before;
  const rows = new Map();
  for (let i = 0; i < pages; i++) {
    const params = { aggregate: 1, limit: 1000, currency: "usd", token: "base" };
    if (before) params.before_timestamp = before;
    const j = await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/hour`, params);
    const list = j?.data?.attributes?.ohlcv_list ?? [];
    if (!list.length) break;
    for (const r of list) rows.set(r[0], { t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] });
    before = Math.min(...list.map((r) => r[0]));
  }
  return [...rows.values()].sort((a, b) => a.t - b.t);
}

/** Regular-session daily bars for a US ticker: [{ t (session open, UTC s), open, close }]. */
export async function sessions(ticker, range = "6mo") {
  const r = await getJson(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=${range}&interval=1d`);
  const res = r.body?.chart?.result?.[0];
  if (!res?.timestamp) return null;
  const q = res.indicators.quote[0];
  const bars = res.timestamp.map((t, i) => ({ t, open: q.open[i], close: q.close[i] })).filter((b) => b.open && b.close);
  return { bars, last_price: res.meta.regularMarketPrice, last_time: res.meta.regularMarketTime, currency: res.meta.currency };
}

/** Token-2022 extensions and authorities of a mint, read from Solana. */
export async function mintAccount(mint) {
  const url = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [mint, { encoding: "jsonParsed" }] }) });
    if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
    const j = await r.json();
    const v = j.result?.value;
    const info = v?.data?.parsed?.info;
    if (!info) return null;
    return {
      program: v.data.program,
      mint_authority: info.mintAuthority ?? null,
      freeze_authority: info.freezeAuthority ?? null,
      extensions: (info.extensions ?? []).map((e) => e.extension).sort(),
      permanent_delegate: (info.extensions ?? []).find((e) => e.extension === "permanentDelegate")?.state?.delegate ?? null,
      pausable: (info.extensions ?? []).some((e) => /pausable/i.test(e.extension)),
      supply: Number(info.supply) / 10 ** info.decimals,
    };
  }
  return null;
}
