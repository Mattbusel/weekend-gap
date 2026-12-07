#!/usr/bin/env node
// weekend-gap build [--out docs] [--limit 25] [--min-reserve 100000] [--pages 3]   build data.json + index.html
// weekend-gap now                                                                 print live premiums only
import { parseArgs } from "node:util";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
if (existsSync(".env")) for (const l of readFileSync(".env", "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2]; }
const { build } = await import("../src/build.js");
const { render } = await import("../src/site.js");
const { values: o, positionals: [cmd] } = parseArgs({ allowPositionals: true, options: { out: { type: "string", default: "docs" }, limit: { type: "string", default: "25" }, "min-reserve": { type: "string", default: "100000" }, pages: { type: "string", default: "3" } } });

const d = await build({ limit: Number(o.limit), minReserveUsd: Number(o["min-reserve"]), pages: Number(o.pages) });
if (cmd === "build") {
  mkdirSync(o.out, { recursive: true });
  writeFileSync(join(o.out, "data.json"), JSON.stringify(d, null, 1));
  writeFileSync(join(o.out, "index.html"), render(d));
  console.log(JSON.stringify({ assets: d.assets.length, overall: d.overall }, null, 1));
} else {
  for (const a of d.assets) if (a.live) console.log(`${a.symbol.padEnd(8)} token $${a.live.token_price.toFixed(2).padStart(9)}  ${a.ticker} close $${a.live.reference_close.toFixed(2).padStart(9)}  premium ${a.live.premium_pct.toFixed(2).padStart(7)}%  record ${a.stats.direction_hit_pct?.toFixed(0) ?? "n/a"}% of ${a.stats.direction_n ?? 0}`);
}
