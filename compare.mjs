import { runBenchmark } from "./bench.mjs";

/**
 * Compare two endpoints head-to-head and calculate mathematical speedup & SLA jitter.
 */
export async function compareHeadToHead(urlA, urlB, options = {}) {
  const requests = options.requests || 20;
  const concurrency = options.concurrency || 4;

  const [resA, resB] = await Promise.all([
    runBenchmark({ url: urlA, requests, concurrency }),
    runBenchmark({ url: urlB, requests, concurrency })
  ]);

  let faster = "tie";
  let speedup_pct = 0;

  if (resA.latency.p50_ms && resB.latency.p50_ms) {
    if (resA.latency.p50_ms < resB.latency.p50_ms) {
      faster = "A";
      speedup_pct = Number((((resB.latency.p50_ms - resA.latency.p50_ms) / resB.latency.p50_ms) * 100).toFixed(1));
    } else if (resB.latency.p50_ms < resA.latency.p50_ms) {
      faster = "B";
      speedup_pct = Number((((resA.latency.p50_ms - resB.latency.p50_ms) / resA.latency.p50_ms) * 100).toFixed(1));
    }
  }

  return {
    target_a: { url: urlA, p50_ms: resA.latency.p50_ms, rps: resA.rps, errors: resA.errors },
    target_b: { url: urlB, p50_ms: resB.latency.p50_ms, rps: resB.rps, errors: resB.errors },
    verdict: {
      faster_target: faster === "A" ? urlA : (faster === "B" ? urlB : "tie"),
      speedup_pct,
      summary: faster === "tie"
        ? "Both targets have equivalent p50 latency."
        : `${faster === "A" ? urlA : urlB} is ${speedup_pct}% faster (p50).`
    }
  };
}
