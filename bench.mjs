#!/usr/bin/env node
/**
 * edge-bench: Zero-dependency HTTP/Worker latency & throughput profiler.
 * Measures cold-start, warm p50/p95/p99/max latency (ms), req/s, and status codes.
 */
import { performance } from "node:perf_hooks";

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function summarizeLatencies(samplesMs) {
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min_ms: Number((sorted[0] ?? 0).toFixed(2)),
    mean_ms: Number((sorted.length ? sum / sorted.length : 0).toFixed(2)),
    p50_ms: Number(percentile(sorted, 50).toFixed(2)),
    p95_ms: Number(percentile(sorted, 95).toFixed(2)),
    p99_ms: Number(percentile(sorted, 99).toFixed(2)),
    max_ms: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
  };
}

export async function runBenchmark({
  url,
  method = "GET",
  headers = {},
  body = undefined,
  requests = 30,
  concurrency = 5,
  warmup = 2,
  timeoutMs = 10000,
}) {
  const statusCounts = {};
  let totalBytes = 0;
  let errors = 0;

  async function probe() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const t0 = performance.now();
    try {
      const res = await fetch(url, { method, headers, body, signal: controller.signal });
      const buf = await res.arrayBuffer();
      const dt = performance.now() - t0;
      return { ok: res.ok, status: res.status, ms: dt, bytes: buf.byteLength };
    } catch (err) {
      return { ok: false, status: "ERR", ms: performance.now() - t0, bytes: 0, error: String(err.message || err) };
    } finally {
      clearTimeout(timer);
    }
  }

  // Cold-start / warmup probes
  const warmupSamples = [];
  for (let i = 0; i < warmup; i++) {
    warmupSamples.push(await probe());
  }

  // Measured concurrent run
  const samples = [];
  let nextIdx = 0;
  const tStart = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= requests) break;
      const r = await probe();
      samples.push(r.ms);
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      totalBytes += r.bytes;
      if (r.status === "ERR") errors++;
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, requests) }, () => worker());
  await Promise.all(workers);
  const wallMs = performance.now() - tStart;

  const stats = summarizeLatencies(samples);
  const rps = wallMs > 0 ? Number(((requests / wallMs) * 1000).toFixed(2)) : 0;

  return {
    url,
    method,
    requests,
    concurrency,
    warmup,
    cold_first_ms: warmupSamples.length ? Number(warmupSamples[0].ms.toFixed(2)) : null,
    wall_ms: Number(wallMs.toFixed(2)),
    rps,
    avg_bytes: requests > 0 ? Math.round(totalBytes / requests) : 0,
    errors,
    status_counts: statusCounts,
    latency: stats,
  };
}

export function formatMarkdown(report) {
  const l = report.latency;
  return [
    `| Metric | Value |`,
    `|---|---|`,
    `| Target | \`${report.method} ${report.url}\` |`,
    `| Requests / Concurrency | ${report.requests} / ${report.concurrency} |`,
    `| Cold 1st Request | ${report.cold_first_ms ?? "n/a"} ms |`,
    `| p50 / p95 / p99 | **${l.p50_ms} ms** / **${l.p95_ms} ms** / **${l.p99_ms} ms** |`,
    `| Min / Mean / Max | ${l.min_ms} / ${l.mean_ms} / ${l.max_ms} ms |`,
    `| Throughput | **${report.rps} req/s** |`,
    `| Avg Payload | ${report.avg_bytes} B |`,
    `| Status Codes | \`${JSON.stringify(report.status_counts)}\` |`,
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const url = args.find((a) => !a.startsWith("--"));
  if (!url) {
    console.error("Usage: node bench.mjs <url> [--requests=30] [--concurrency=5] [--warmup=2] [--md]");
    process.exit(1);
  }
  const getNum = (flag, def) => {
    const m = args.find((a) => a.startsWith(flag + "="));
    return m ? Number(m.split("=")[1]) : def;
  };
  const report = await runBenchmark({
    url,
    requests: getNum("--requests", 30),
    concurrency: getNum("--concurrency", 5),
    warmup: getNum("--warmup", 2),
  });
  if (args.includes("--md")) {
    console.log(formatMarkdown(report));
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
}
