import { test } from "node:test";
import assert from "node:assert/strict";
import { weekends, preOpenPrice, scoreWeekend, stats } from "../src/gap.js";
import { tickerOf } from "../src/build.js";

const day = 86400, open = (d) => Date.UTC(2026, 10, d, 14, 30) / 1000; // Nov 2026, 14:30 UTC opens
const bars = [{ t: open(19), open: 10, close: 10 }, { t: open(20), open: 10, close: 100 }, { t: open(23), open: 103, close: 104 }, { t: open(24), open: 104, close: 104 }];

test("finds the weekend between Friday and Monday sessions only", () => {
  const w = weekends(bars);
  assert.equal(w.length, 1);
  assert.equal(w[0].before.close, 100);
  assert.equal(w[0].after.open, 103);
});

test("pre-open price is the hourly candle ending at least 30 minutes before the open", () => {
  const t = open(23);
  const hours = [{ t: t - 5400 - 3600, c: 101 }, { t: t - 5400, c: 102 }, { t: t - 1800, c: 999 }];
  assert.deepEqual(preOpenPrice(hours, t), { price: 102, candle_start: t - 5400 });
  assert.equal(preOpenPrice([{ t: t - 5400 - 7 * 3600, c: 1 }], t), null);
});

test("scores implied vs actual gap", () => {
  const w = weekends(bars)[0];
  const r = scoreWeekend(w, [{ t: open(23) - 5400, c: 102 }]);
  assert.ok(Math.abs(r.implied_gap_pct - 2) < 1e-9);
  assert.ok(Math.abs(r.actual_gap_pct - 3) < 1e-9);
  assert.ok(Math.abs(r.error_pct + 1) < 1e-9);
});

test("stats: direction hits, error vs a no-gap guess", () => {
  const s = stats([{ implied_gap_pct: 2, actual_gap_pct: 3, error_pct: -1 }, { implied_gap_pct: -1, actual_gap_pct: -2, error_pct: 1 }, { implied_gap_pct: 1, actual_gap_pct: -1, error_pct: 2 }]);
  assert.equal(s.n, 3);
  assert.equal(Math.round(s.direction_hit_pct), 67);
  assert.equal(s.mae_pct, 4 / 3);
  assert.equal(s.mae_naive_pct, 2);
});

test("ticker mapping drops the trailing x", () => {
  assert.equal(tickerOf("NVDAX"), "NVDA");
  assert.equal(tickerOf("GOOGLX"), "GOOGL");
});

test("night-before snapshot uses the candle ending by midnight UTC", () => {
  const w = weekends(bars)[0];
  const mid = Math.floor(w.after.t / 86400) * 86400;
  const r = scoreWeekend(w, [{ t: mid - 3600, c: 101 }, { t: mid, c: 150 }, { t: w.after.t - 5400, c: 102 }]);
  assert.equal(r.night_price, 101);
  assert.ok(Math.abs(r.implied_gap_night_pct - 1) < 1e-9);
});
