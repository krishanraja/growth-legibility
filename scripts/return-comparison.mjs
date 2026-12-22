// Offline design checks only. No assignment, spend, publication or promotion path.
export const ARM_SIZE = 220;
const ALPHA = 0.05;
const Z = 1.959963984540054;
const count = n => Number.isSafeInteger(n) && n >= 0;
export const dollars = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n * 1e8))
  && Math.round(n * 1e8) / 1e8 === n;

// For equal arm sizes, the conditional hypergeometric distribution is symmetric.
// Exact integer weights keep extreme tables stable. Only the final ratio is rounded.
const combinations = n => {
  const row = [1n];
  for (let i = 1; i <= n; i++) row.push(row[i - 1] * BigInt(n - i + 1) / BigInt(i));
  return row;
};
function fisherTable(n) {
  if (!count(n) || n === 0 || n > ARM_SIZE) throw Error('invalid_arm_size');
  const one = combinations(n), both = combinations(2 * n);
  const p = Array.from({ length:n + 1 }, () => []);
  for (let total = 0; total <= 2 * n; total++) {
    let tail = 0n;
    for (let a = Math.max(0,total - n); a <= total / 2; a++) {
      const b = total - a;
      tail += one[a] * one[b];
      p[a][b] = p[b][a] = Math.min(1, Number(2n * tail) / Number(both[total]));
    }
  }
  return p;
}
const fisher = fisherTable(ARM_SIZE);

// Probability of detecting an improvement, with a two-sided test and the planned positive direction.
export function designPower(n) {
  const table = n === ARM_SIZE ? fisher : fisherTable(n);
  const distribution = p => combinations(n).map((ways,k) => Number(ways) * p ** k * (1 - p) ** (n - k));
  const control = distribution(0.10), walkthrough = distribution(0.20);
  let power = 0;
  for (let a = 0; a < n; a++) for (let b = a + 1; b <= n; b++) {
    if (table[a][b] < ALPHA) power += control[a] * walkthrough[b];
  }
  return power;
}

function wilson(p) {
  const scale = 1 + Z ** 2 / ARM_SIZE;
  const center = p + Z ** 2 / (2 * ARM_SIZE);
  const radius = Z * Math.sqrt((p * (1 - p) + Z ** 2 / (4 * ARM_SIZE)) / ARM_SIZE);
  return [(center - radius) / scale, (center + radius) / scale];
}
function interval(a, b) {
  const [al, ah] = wilson(a), [bl, bh] = wilson(b);
  return [b - a - Math.hypot(b - bl, ah - a), b - a + Math.hypot(bh - b, a - al)];
}

// Check the rolling quality floor on arrivals and expiries. Group identical timestamps.
export function trustFloorBreached(rows, through) {
  const changes = new Map();
  for (const { at, trusted } of rows) {
    const start = Date.parse(at);
    for (const [instant,delta] of [[start,1],[start + 7 * 86400000,-1]]) {
      if (instant >= through) continue;
      const count = changes.get(instant) ?? [0,0];
      count[0] += delta;
      if (trusted) count[1] += delta;
      changes.set(instant,count);
    }
  }
  let meters = 0, hits = 0;
  for (const [, [volume,success]] of [...changes].sort(([a],[b]) => a - b)) {
    meters += volume;
    hits += success;
    if (meters >= 10 && hits * 5 < meters * 3) return true;
  }
  return false;
}

function costStop(A,B) {
  if (A.cost_usd + B.cost_usd >= 1) return 'cost_ceiling';
  if (Math.min(A.trusted_meters, B.trusted_meters) < 10) return null;
  const units = arm => BigInt(Math.round(arm.cost_usd * 1e8));
  return 5n * units(B) * BigInt(A.trusted_meters) > 6n * units(A) * BigInt(B.trusted_meters) ? 'relative_cost' : null;
}

// Once tripped the limit stays tripped, even if later reads would improve the ratio.
export function firstCostStop(calls) {
  const arms = { A:{ cost_usd:0, trusted_meters:0 }, B:{ cost_usd:0, trusted_meters:0 } };
  const ordered = [...calls].sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
  for (const [i,row] of ordered.entries()) {
    if (!dollars(row.cost)) return 'cost_unknown';
    const arm = arms[row.arm];
    arm.cost_usd = Math.round((arm.cost_usd + row.cost) * 1e8) / 1e8;
    if (row.trusted) arm.trusted_meters++;
    if (Date.parse(row.at) === Date.parse(ordered[i+1]?.at)) continue;
    const reason = costStop(arms.A,arms.B);
    if (reason) return reason;
  }
  return null;
}

// Safety stops apply even during follow-up. Efficacy requires closed weeks and the full sample.
export function compare({ A, B, complete, reconciled, safetyClear, costHistory = [] }) {
  const stop = reason => ({ verdict:'inconclusive', reason, difference:null, interval95:null, p_value:null });
  if (safetyClear !== true) return stop('safety_stop');
  if (reconciled !== true) return stop('evidence_incomplete');
  for (const arm of [A,B]) {
    if (!arm || !count(arm.assigned) || !count(arm.eligible_meters) || !count(arm.trusted_meters)
      || arm.trusted_meters > arm.eligible_meters || arm.quality_clear === undefined) return stop('inconsistent_counts');
    if (!dollars(arm.cost_usd)) return stop('cost_unknown');
    if (arm.quality_clear !== true) return stop('trust_floor');
  }
  if (complete === true && A.assigned === ARM_SIZE && B.assigned === ARM_SIZE) {
    for (const arm of [A,B]) {
      if (!count(arm.trusted_both_weeks) || arm.trusted_both_weeks > arm.assigned
        || arm.trusted_meters < 2 * arm.trusted_both_weeks) return stop('inconsistent_counts');
    }
  }
  const cost = firstCostStop(costHistory) ?? costStop(A,B);
  if (cost) return stop(cost);
  if (complete !== true) return stop('followup_open');
  if (A.assigned !== ARM_SIZE || B.assigned !== ARM_SIZE) return stop('sample_incomplete');
  if (Math.min(A.trusted_meters, B.trusted_meters) < 10) return stop('insufficient_safeguard_data');
  const a = A.trusted_both_weeks / ARM_SIZE, b = B.trusted_both_weeks / ARM_SIZE;
  const p = fisher[A.trusted_both_weeks][B.trusted_both_weeks];
  return { verdict:p >= ALPHA ? 'inconclusive' : b > a ? 'review_only' : 'reject_walkthrough',
    reason:p >= ALPHA ? 'no_clear_difference' : 'fixed_sample', difference:b - a, interval95:interval(a,b), p_value:p };
}
