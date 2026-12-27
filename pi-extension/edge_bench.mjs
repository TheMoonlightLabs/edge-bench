import { Type } from "@sinclair/typebox";
import { runBenchmark, formatMarkdown } from "../bench.mjs";

export default function edgeBenchExtension(pi) {
  pi.registerTool({
    name: "edge_bench_run",
    label: "Edge Bench Profiler",
    description: "Run zero-dependency HTTP/Worker latency (cold, p50/p95/p99/max) and throughput benchmark on a URL.",
    parameters: Type.Object({
      url: Type.String({ description: "Target HTTP/HTTPS URL" }),
      requests: Type.Optional(Type.Number({ description: "Measured requests (default 20)" })),
      concurrency: Type.Optional(Type.Number({ description: "Concurrency level (default 5)" })),
      warmup: Type.Optional(Type.Number({ description: "Warmup requests (default 2)" })),
    }),
    async execute(_toolCallId, params) {
      const report = await runBenchmark({
        url: params.url,
        requests: params.requests ?? 20,
        concurrency: params.concurrency ?? 5,
        warmup: params.warmup ?? 2,
      });
      return {
        content: [{ type: "text", text: formatMarkdown(report) + "\n\n" + JSON.stringify(report) }],
        details: report,
      };
    },
  });
}
