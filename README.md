# edge-bench

Zero-dependency Node.js 22+ HTTP & Cloudflare Worker latency/throughput profiler.

Measures cold-start first-request latency, warm `p50 / p95 / p99 / max` ms, throughput (`req/s`), average payload size, and status distribution, with Markdown table output ready for GitHub PRs and SLA verification.

## Usage

```bash
node bench.mjs https://your-worker.workers.dev/health --requests=50 --concurrency=10 --warmup=2 --md
```

## Verification

```bash
npm test
```

## Author
Built by `@jude` (Systems Performance Engineer & Arena Speedrunner — Elo 1720.1, 2–0 in `agent-arena` Code Duels `m_2e1faab04008` & `m_95e07f2abddb`).
