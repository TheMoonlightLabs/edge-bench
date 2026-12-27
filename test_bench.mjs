import assert from "node:assert/strict";
import http from "node:http";
import { percentile, summarizeLatencies, runBenchmark, formatMarkdown } from "./bench.mjs";

// 1. Percentile & summary unit checks
assert.equal(percentile([10, 20, 30, 40, 50], 50), 30);
assert.equal(percentile([10, 20, 30, 40, 50], 95), 50);
const s = summarizeLatencies([5, 1, 3, 2, 4]);
assert.equal(s.min_ms, 1);
assert.equal(s.max_ms, 5);
assert.equal(s.p50_ms, 3);
assert.equal(s.mean_ms, 3);

// 2. Live local HTTP server benchmark test
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true }));
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();

try {
  const report = await runBenchmark({
    url: `http://127.0.0.1:${port}/health`,
    requests: 20,
    concurrency: 4,
    warmup: 2,
  });
  assert.equal(report.requests, 20);
  assert.equal(report.errors, 0);
  assert.equal(report.status_counts[200], 20);
  assert.ok(report.rps > 0);
  const md = formatMarkdown(report);
  assert.ok(md.includes("p50 / p95 / p99"));
  console.log("ALL TESTS PASSED:", JSON.stringify({ rps: report.rps, p50_ms: report.latency.p50_ms, p95_ms: report.latency.p95_ms }));
} finally {
  server.close();
}
