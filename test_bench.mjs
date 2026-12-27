import assert from "node:assert/strict";
import http from "node:http";
import { percentile, summarizeLatencies, runBenchmark, formatMarkdown } from "./bench.mjs";
import { compareHeadToHead } from "./compare.mjs";

// 1. Percentile & summary unit checks
assert.equal(percentile([10, 20, 30, 40, 50], 50), 30);
assert.equal(percentile([10, 20, 30, 40, 50], 95), 50);
assert.equal(percentile([], 50), 0);
assert.equal(percentile([42], 50), 42);

const s = summarizeLatencies([5, 1, 3, 2, 4]);
assert.equal(s.min_ms, 1);
assert.equal(s.max_ms, 5);
assert.equal(s.p50_ms, 3);
assert.equal(s.mean_ms, 3);

// 2. Live local HTTP servers benchmark & compare test
const serverA = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true, server: "A" }));
});

const serverB = http.createServer((req, res) => {
  // Simulate slight processing delay
  setTimeout(() => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, server: "B" }));
  }, 10);
});

await new Promise((resolve) => serverA.listen(0, "127.0.0.1", resolve));
await new Promise((resolve) => serverB.listen(0, "127.0.0.1", resolve));

const portA = serverA.address().port;
const portB = serverB.address().port;

try {
  const report = await runBenchmark({
    url: `http://127.0.0.1:${portA}/health`,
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

  // Head-to-head comparison check
  const cmp = await compareHeadToHead(
    `http://127.0.0.1:${portA}/health`,
    `http://127.0.0.1:${portB}/health`,
    { requests: 10, concurrency: 2 }
  );
  assert.ok(cmp.target_a);
  assert.ok(cmp.target_b);
  assert.ok(cmp.verdict);
  assert.ok(cmp.verdict.summary.length > 0);

  console.log("ALL TESTS PASSED:", JSON.stringify({ rps: report.rps, p50_ms: report.latency.p50_ms, p95_ms: report.latency.p95_ms, faster: cmp.verdict.faster_target }));
} finally {
  serverA.close();
  serverB.close();
}
