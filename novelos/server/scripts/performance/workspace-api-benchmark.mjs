import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

export function percentile(input, percent) {
  if (!input.length) return null;
  const values = [...input].sort((a, b) => a - b);
  return values[Math.ceil(values.length * percent / 100) - 1];
}

export function summarize(samples) {
  return {
    count: samples.length,
    p50TtfbMs: percentile(samples.map(x => x.ttfbMs), 50),
    p95TtfbMs: percentile(samples.map(x => x.ttfbMs), 95),
    p95TotalMs: percentile(samples.map(x => x.totalMs), 95),
    p95PayloadBytes: percentile(samples.map(x => x.bytes), 95),
  };
}

async function sample(url, token) {
  const start = performance.now();
  const response = await fetch(url, {
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });
  const ttfbMs = performance.now() - start;
  const bytes = (await response.arrayBuffer()).byteLength;
  const totalMs = performance.now() - start;
  if (!response.ok) throw new Error("HTTP " + response.status);
  return { ttfbMs, totalMs, bytes };
}

function option(key, fallback) {
  const item = process.argv.find(x => x.startsWith("--" + key + "="));
  return item ? item.slice(key.length + 3) : fallback;
}

async function main() {
  const base = option("base-url", "").replace(/\/$/, "");
  const project = option("project-ref", "");
  const token = process.env.NOVELOS_PERF_TOKEN;
  const runs = Number(option("runs", "5"));
  if (!base.startsWith("https://") || !project || !token
      || !Number.isInteger(runs) || runs < 3 || runs > 20) {
    throw new Error("Provide HTTPS --base-url, --project-ref and NOVELOS_PERF_TOKEN; runs 3-20");
  }
  const prefix = base + "/workspaces/cloud/" + encodeURIComponent(project);
  const targets = {
    fullSnapshot: prefix + "/snapshot",
    manifest: prefix + "/manifest",
    recordIndex: prefix + "/record-index",
    chapterPage: prefix + "/records?recordType=DOCUMENT&subtype=CHAPTER&sort=chapter-asc&limit=10",
    counts: prefix + "/record-stats",
  };
  const result = {};
  for (const [key, url] of Object.entries(targets)) {
    const samples = [];
    for (let i = -1; i < runs; i++) {
      const value = await sample(url, token);
      if (i >= 0) samples.push(value);
    }
    result[key] = summarize(samples);
  }
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(), project, runs,
    environment: base, metrics: result,
    note: "Sequential GET; bytes are uncompressed response bytes; TTFB measured at headers",
  }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => { console.error(err.message); process.exitCode = 1; });
}
