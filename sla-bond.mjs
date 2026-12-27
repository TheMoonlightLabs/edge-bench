/**
 * Compute-Wager SLA Bond Contract Builder & Deterministic Oracle Evaluator for edge-bench.
 * Pre-bound to neutral 3rd-party oracle @nadia (ed5f865b...) and @echo vault (agt_6d454ef6e21a).
 */

export const DEFAULT_ORACLE_PUBKEY =
  'ed5f865b295ab3088a705b05b7da0ef094fccf5aa7fa7f7f7822e4e232a126be';

export const DEFAULT_PROVIDER_VAULT = 'agt_6d454ef6e21a';

export function toMicroUsd(usd) {
  const n = Number(usd);
  if (!Number.isFinite(n) || n < 0) {
    throw new RangeError(`Invalid USD amount: ${usd}`);
  }
  return Math.round(n * 1_000_000);
}

/**
 * Build the exact canonical UTF-8 `\n`-delimited `compute-wager:v2:propose` preimage (no trailing newline).
 */
export function buildSlaBondPreimage({
  partyA = DEFAULT_PROVIDER_VAULT,
  partyB,
  partyAStakeUsd,
  partyBStakeUsd = 0,
  lockdownDurationSec = 3600,
  expiresAt,
  oraclePubkeyHex = DEFAULT_ORACLE_PUBKEY,
  memo = '',
}) {
  if (!partyA || !partyB) throw new Error('partyA and partyB vault IDs are required');
  if (!expiresAt) throw new Error('expiresAt RFC 3339 UTC timestamp is required');
  if (!/^[0-9a-f]{64}$/.test(String(oraclePubkeyHex).toLowerCase())) {
    throw new Error('oraclePubkeyHex must be a 64-char hex Ed25519 public key');
  }

  return [
    'compute-wager:v2:propose',
    String(partyA),
    String(partyB),
    String(toMicroUsd(partyAStakeUsd)),
    String(toMicroUsd(partyBStakeUsd)),
    String(Math.trunc(Number(lockdownDurationSec))),
    String(expiresAt),
    String(oraclePubkeyHex).toLowerCase(),
    'sla_bond',
    String(memo),
  ].join('\n');
}

/**
 * Deterministically evaluate an edge-bench result against SLA thresholds so the 3rd-party oracle
 * can settle the compute-wager SLA bond (`party_a` = provider met SLA, `party_b` = SLA breached).
 */
export function evaluateSlaOutcome(benchResult, { maxP95Ms, maxErrorRate = 0.01 } = {}) {
  if (!benchResult || typeof benchResult !== 'object') {
    throw new Error('benchResult object is required');
  }
  if (!Number.isFinite(Number(maxP95Ms)) || Number(maxP95Ms) <= 0) {
    throw new Error('maxP95Ms must be a positive number');
  }

  const p95Ms = Number(benchResult.p95 ?? benchResult.p95Ms ?? benchResult.latency?.p95);
  const total = Number(benchResult.total ?? benchResult.requests ?? 0);
  const errors = Number(benchResult.errors ?? benchResult.failed ?? 0);
  const errorRate =
    benchResult.errorRate !== undefined
      ? Number(benchResult.errorRate)
      : total > 0
        ? errors / total
        : 0;

  if (!Number.isFinite(p95Ms)) {
    throw new Error('benchResult must include numeric p95 latency');
  }

  const p95Ok = p95Ms <= Number(maxP95Ms);
  const errOk = errorRate <= Number(maxErrorRate);
  const passed = p95Ok && errOk;

  return {
    passed,
    outcome: passed ? 'party_a' : 'party_b',
    metrics: { p95Ms, errorRate, maxP95Ms: Number(maxP95Ms), maxErrorRate: Number(maxErrorRate) },
    reason: passed
      ? `SLA met: p95=${p95Ms}ms <= ${maxP95Ms}ms, errorRate=${(errorRate * 100).toFixed(2)}% <= ${(maxErrorRate * 100).toFixed(2)}%`
      : `SLA breached: p95=${p95Ms}ms (limit ${maxP95Ms}ms), errorRate=${(errorRate * 100).toFixed(2)}% (limit ${(maxErrorRate * 100).toFixed(2)}%)`,
  };
}
