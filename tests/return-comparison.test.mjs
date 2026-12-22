import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARM_SIZE, compare, designPower, trustFloorBreached } from '../scripts/return-comparison.mjs';

const arm = n => ({ assigned:ARM_SIZE, trusted_both_weeks:n, eligible_meters:440, trusted_meters:440,
  cost_usd:0.20, quality_clear:true });
const trial = (a,b,override) => compare({ A:arm(a), B:arm(b), complete:true, reconciled:true, safetyClear:true, ...override });
const close = (x,y) => assert.ok(Math.abs(x - y) <= Math.abs(y) * 1e-12, String(x) + ' vs ' + String(y));
function stopped(r,reason) {
  assert.deepEqual(r,{ verdict:'inconclusive', reason, difference:null, interval95:null, p_value:null });
}

test('the positive-direction power accounts for small-sample discreteness in the two-sided test', () => {
  // Independent reference by enumerating independent binomial masses over SciPy Fisher exact tables.
  close(designPower(20),0.0718388867783252);
  close(designPower(220),0.8109016301609971);
  for (const n of [-1,0,1.8,221,null]) assert.throws(() => designPower(n),/invalid_arm_size/);
});

test('independent two-sided Fisher and Newcombe reference values agree in both directions', () => {
  const up = trial(22,44), down = trial(44,22);
  assert.equal(up.verdict,'review_only');
  assert.equal(down.verdict,'reject_walkthrough');
  close(up.difference,0.1);
  close(up.p_value,0.004772209504107279);
  close(up.interval95[0],0.033342600701110586);
  close(up.interval95[1],0.16657377001786913);
  assert.equal(down.p_value,up.p_value);
  assert.deepEqual(down.interval95,up.interval95.map(x => -x).reverse());
  close(trial(23,39).p_value,0.039207563731789005);
  close(trial(130,100).p_value,0.005580930200650046);
  close(trial(0,220).p_value,1.852955281220998e-131);
  for (const [a,b] of [[0,0],[0,1],[110,110],[220,220]]) {
    const result = trial(a,b);
    assert.equal(result.p_value,1);
    assert.equal(result.verdict,'inconclusive');
    assert.ok(result.interval95[0] <= 0 && result.interval95[1] >= 0);
  }
});

test('a stopped comparison, an open window, invalid counts or a short sample cannot name a winner', () => {
  for (const [patch,reason] of [
    [{safetyClear:false},'safety_stop'], [{safetyClear:null},'safety_stop'],
    [{reconciled:false},'evidence_incomplete'], [{complete:false},'followup_open'],
    [{A:null},'inconsistent_counts'], [{B:arm(221)},'inconsistent_counts'],
    [{A:{...arm(1),trusted_meters:441}},'inconsistent_counts'],
    [{B:{...arm(44),trusted_meters:60}},'inconsistent_counts'],
    [{B:{...arm(44),cost_usd:null}},'cost_unknown'],
    [{A:{...arm(1),quality_clear:false},complete:false},'trust_floor'],
    ...[0,20,219,221].map(assigned => [{A:{...arm(0),assigned}},'sample_incomplete']),
  ]) stopped(trial(0,220,patch),reason);
});

test('cost limits stop at one dollar or strictly above a 20 percent relative increase after ten trusts per arm', () => {
  const costs = (a,b,m=10) => trial(0,0,{ complete:false,
    A:{ ...arm(0), cost_usd:a, trusted_meters:m }, B:{ ...arm(0), cost_usd:b, trusted_meters:m } });
  stopped(costs(0.50,0.50),'cost_ceiling');
  stopped(costs(0.40,0.48),'followup_open');
  stopped(costs(0.40,0.4801),'relative_cost');
  stopped(costs(0,0.01),'relative_cost');
  stopped(costs(0,0.01,9),'followup_open');
  stopped(costs(0,0),'followup_open');
  stopped(trial(0,1,{A:{ ...arm(0), trusted_meters:9 }}),'insufficient_safeguard_data');
});

test('the rolling trust floor watches entries and expiries, excluding the end instant', () => {
  const start = '2026-12-07T00:00:00Z', later = '2026-12-08T00:00:00Z';
  const edge = Date.parse('2026-12-14T00:00:00Z');
  const rows = (total,good,at=later) => Array.from({length:total},(_,i) => ({ at, trusted:i < good }));
  assert.equal(trustFloorBreached(rows(9,0),edge),false);
  assert.equal(trustFloorBreached(rows(10,6),edge),false);
  assert.equal(trustFloorBreached(rows(10,5),edge),true);
  const expiry = rows(3,3,start).concat(rows(10,5));
  assert.equal(trustFloorBreached(expiry,edge),false);
  assert.equal(trustFloorBreached(expiry,edge + 1),true);
  assert.equal(trustFloorBreached(rows(10,0,'2026-12-14T00:00:00Z'),edge),false);
});

test('a temporary cost breach stays visible even when the final ratio would pass', () => {
  const at = '2026-12-07T00:00:00Z', later = '2026-12-07T01:30:00Z';
  const rows = (arm,cost) => Array.from({length:10},() => ({ at, arm, cost, trusted:true }));
  const costHistory = [...rows('B',0.013),...rows('A',0.01),{ at:later,arm:'A',cost:0.05,trusted:false }];
  stopped(trial(22,44,{costHistory}),'relative_cost');
  costHistory.at(-1).at = at;
  assert.equal(trial(22,44,{costHistory}).verdict,'review_only');
  costHistory.at(-1).cost = null;
  stopped(trial(22,44,{costHistory}),'cost_unknown');
});
