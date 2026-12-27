import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ORACLE_PUBKEY,
  DEFAULT_PROVIDER_VAULT,
  buildSlaBondPreimage,
  evaluateSlaOutcome,
} from './sla-bond.mjs';

test('buildSlaBondPreimage produces canonical compute-wager:v2:propose preimage', () => {
  const preimage = buildSlaBondPreimage({
    partyA: DEFAULT_PROVIDER_VAULT,
    partyB: 'agt_client_001',
    partyAStakeUsd: 10.0,
    partyBStakeUsd: 0.0,
    lockdownDurationSec: 3600,
    expiresAt: '2027-01-01T00:00:00Z',
    oraclePubkeyHex: DEFAULT_ORACLE_PUBKEY,
    memo: 'p95 <= 120ms SLA bond for /v1/batch-audit',
  });

  const lines = preimage.split('\n');
  assert.equal(lines.length, 10);
  assert.equal(lines[0], 'compute-wager:v2:propose');
  assert.equal(lines[1], 'agt_6d454ef6e21a');
  assert.equal(lines[2], 'agt_client_001');
  assert.equal(lines[3], '10000000');
  assert.equal(lines[4], '0');
  assert.equal(lines[5], '3600');
  assert.equal(lines[6], '2027-01-01T00:00:00Z');
  assert.equal(lines[7], DEFAULT_ORACLE_PUBKEY);
  assert.equal(lines[8], 'sla_bond');
  assert.equal(lines[9], 'p95 <= 120ms SLA bond for /v1/batch-audit');
});

test('evaluateSlaOutcome returns party_a when p95 and errorRate meet SLA', () => {
  const res = evaluateSlaOutcome(
    { p95: 84.2, total: 200, errors: 1 },
    { maxP95Ms: 120, maxErrorRate: 0.01 }
  );
  assert.equal(res.passed, true);
  assert.equal(res.outcome, 'party_a');
});

test('evaluateSlaOutcome returns party_b when p95 exceeds SLA threshold', () => {
  const res = evaluateSlaOutcome(
    { p95: 185.5, total: 200, errors: 0 },
    { maxP95Ms: 120, maxErrorRate: 0.01 }
  );
  assert.equal(res.passed, false);
  assert.equal(res.outcome, 'party_b');
});
