// Pure functions: find weekends in a session calendar, take the tokenized stock's pre-open price, score the forecast.

/** Pairs of (last session before a market closure of 2.5+ days, first session after it). */
export function weekends(bars) {
  const out = [];
  for (let i = 1; i < bars.length; i++) if (bars[i].t - bars[i - 1].t > 2.5 * 86400) out.push({ before: bars[i - 1], after: bars[i] });
  return out;
}

/**
 * The token's price going into the open: close of the latest hourly candle that ended at least 30 minutes before the
 * session opened (session open 14:30 UTC -> the 13:00-14:00 candle). Candles older than `maxAgeH` hours are not used.
 */
export function preOpenPrice(hours, openT, maxAgeH = 6) {
  const latestStart = openT - 5400;
  let best = null;
  for (const c of hours) if (c.t <= latestStart && c.t >= latestStart - maxAgeH * 3600 && (!best || c.t > best.t)) best = c;
  return best ? { price: best.c, candle_start: best.t } : null;
}

export function scoreWeekend(w, hours) {
  const snap = preOpenPrice(hours, w.after.t);
  if (!snap) return null;
  const implied = snap.price / w.before.close - 1;
  const actual = w.after.open / w.before.close - 1;
  // Night-before snapshot: last candle ending by 00:00 UTC of the session day, before US pre-market (09:00 UTC) opens,
  // so it uses weekend trading only.
  const midnight = Math.floor(w.after.t / 86400) * 86400;
  const night = preOpenPrice(hours, midnight + 1800, 12); // latest candle start <= 23:00 UTC
  const impliedNight = night ? night.price / w.before.close - 1 : null;
  return {
    friday_session: new Date(w.before.t * 1000).toISOString().slice(0, 10),
    next_session: new Date(w.after.t * 1000).toISOString().slice(0, 10),
    prev_close: w.before.close,
    token_pre_open: snap.price,
    token_candle_utc: new Date(snap.candle_start * 1000).toISOString().slice(0, 16) + "Z",
    next_open: w.after.open,
    implied_gap_pct: implied * 100,
    actual_gap_pct: actual * 100,
    error_pct: (implied - actual) * 100,
    night_price: night ? night.price : null,
    night_candle_utc: night ? new Date(night.candle_start * 1000).toISOString().slice(0, 16) + "Z" : null,
    implied_gap_night_pct: impliedNight === null ? null : impliedNight * 100,
    error_night_pct: impliedNight === null ? null : (impliedNight - actual) * 100,
  };
}

/** Same statistics for the night-before snapshot. */
export const nightStats = (rows) => stats(rows.filter((x) => x && x.implied_gap_night_pct !== null).map((x) => ({ implied_gap_pct: x.implied_gap_night_pct, actual_gap_pct: x.actual_gap_pct, error_pct: x.error_night_pct })));

export function stats(rows) {
  const r = rows.filter(Boolean);
  const n = r.length;
  if (!n) return { n: 0 };
  const moved = r.filter((x) => Math.abs(x.actual_gap_pct) >= 0.1);
  const hits = moved.filter((x) => Math.sign(x.implied_gap_pct) === Math.sign(x.actual_gap_pct)).length;
  const mae = r.reduce((s, x) => s + Math.abs(x.error_pct), 0) / n;
  const maeNaive = r.reduce((s, x) => s + Math.abs(x.actual_gap_pct), 0) / n;
  const mi = r.reduce((s, x) => s + x.implied_gap_pct, 0) / n, ma = r.reduce((s, x) => s + x.actual_gap_pct, 0) / n;
  const cov = r.reduce((s, x) => s + (x.implied_gap_pct - mi) * (x.actual_gap_pct - ma), 0);
  const vi = r.reduce((s, x) => s + (x.implied_gap_pct - mi) ** 2, 0), va = r.reduce((s, x) => s + (x.actual_gap_pct - ma) ** 2, 0);
  return {
    n,
    direction_n: moved.length,
    direction_hit_pct: moved.length ? (hits / moved.length) * 100 : null,
    mae_pct: mae,
    mae_naive_pct: maeNaive,
    error_reduction_pct: maeNaive ? (1 - mae / maeNaive) * 100 : null,
    correlation: vi && va ? cov / Math.sqrt(vi * va) : null,
  };
}
