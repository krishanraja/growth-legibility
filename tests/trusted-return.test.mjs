import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fixture, observe, probe, verifyCohort } from '../scripts/check-trusted-return.mjs';

const SUN0 = '2026-12-13T12:00:00Z', SUN1 = '2026-12-20T12:00:00Z';
const MON2 = '2026-12-21T00:00:00Z';
const meter = (f,id) => f.snapshot.reads.find(r => r.id === id);
const attempt = (f,id) => f.owner.attempts.find(a => a.id === id);
const assign = f => f.owner.assignments[0];
const value = (f,name,at = SUN1) => probe(f,at).metrics[name].value;
function move(f, id, at) {
  const a = attempt(f,id);
  a.at = meter(f,a.meter).occurred_at = at;
}
function pair(f,attemptId,ref) {
  const a = attempt(f,attemptId);
  a.key_ref = ref;
  if (a.meter) meter(f,a.meter).key_id = f.owner.key_refs.find(k => k.ref === ref).key_id;
}

test('one builder, two deployments and a retry have separate owner, meter and payment totals', () => {
  const f = fixture();
  const { W0,W1,experiment:x } = verifyCohort(f);
  assert.deepEqual(W0, {
    all_attempts:6, all_operations:5, retries:1, pre_worker_outages:1, all_meter_rows:5, sandbox_meter_rows:1,
    external_attempts:5, external_operations:4, external_api_meters:4, below_gate:1, trusted_rows:3,
    trusted_operations:3, builder_accounts:1, mapped_builders:1, first_trusted_builders:1, trusted_keys:2,
    reviewed_deployments:2, issued_keys_including_sandbox:3, cost_usd:0.0048, cost_per_trusted_usd:0.0016,
    payment_events:2, settled_mainnet_events:0, agent_mainnet_usd:0, testnet_events:1, testnet_usd:0.01, signup_net_usd:null,
  });
  assert.equal(W1.trusted_rows,1);
  assert.equal(W1.first_trusted_builders,0);
  assert.equal(W1.cost_usd,0.0003);
  assert.equal(W1.payment_events,0);
  assert.deepEqual([x.A.assigned,x.A.first_in_W0,x.A.trusted_both_weeks,x.A.rate,x.A.cost_usd],[1,1,1,1,0.0051]);
  assert.deepEqual([x.B.assigned,x.B.rate,x.difference,x.p_value,x.verdict],[0,null,null,null,'inconclusive']);
  assert.equal(value(f,'testnet_settlement_volume_usd'),0.01);
  assert.equal(value(f,'mainnet_agent_revenue_usd'),0);
  assert.equal(value(f,'human_signup_revenue_usd'),null);
  assert.equal(value(f,'agent_revenue_share'),null);
});

test('real measurement agrees with the receipts on both Sundays and rolls over at Monday UTC', () => {
  const f = fixture();
  const names = ['weekly_builders','weekly_trusted_keys','weekly_reads','weekly_trusted_reads','weekly_active_accounts',
    'production_agents_weekly','api_keys_created','first_trusted_reads','seven_day_returning','seven_day_eligible',
    'seven_day_mature_returning','seven_day_return_rate'];
  for (const [at, week, totals] of [
    [SUN0,'2026-W50',[1,2,4,3,1,1,1,1,1,0,0,null]],
    [SUN1,'2026-W51',[1,1,1,1,1,1,1,1,1,1,1,1]],
    [MON2,'2026-W52',[0,0,1,1,1,1,1,1,1,1,1,1]],
  ]) {
    const r = probe(f,at);
    assert.equal(r.north_star.weekly_builders_window.iso_week,week);
    assert.deepEqual(names.map(k => r.metrics[k].value),totals);
    assert.equal(r.campaign.activated_at,null);
    assert.ok(Object.values(r.campaign.target_progress).every(m => m.value === null));
  }
});

test('a shared key and a rotated key change only the key count among linked identities', () => {
  for (const n of [1,2,3]) {
    const f = fixture();
    if (n === 1) { pair(f,'a2','one'); meter(f,'r-mcp').session_id = meter(f,'r-gate').session_id; }
    if (n === 3) {
      f.owner.key_refs.push({ ...f.owner.key_refs[0], ref:'three', key_id:'key_' + 'd'.repeat(64), issued:'2026-12-07T10:00:00Z' });
      pair(f,'a3','three'); pair(f,'a4','three');
    }
    const { W0 } = verifyCohort(f);
    assert.deepEqual([W0.trusted_keys,W0.builder_accounts,W0.mapped_builders,W0.reviewed_deployments,W0.trusted_rows],[n,1,1,2,3]);
    assert.equal(value(f,'weekly_trusted_keys',SUN0),n);
    assert.equal(value(f,'weekly_builders',SUN0),1);
  }
});

test('no identity, deployment, key or environment is inferred from another unit', () => {
  for (const [edit, person, key, agents, rate] of [
    [f => { f.owner.builder_links = []; },null,2,null,null],
    [f => { f.owner.builder_links[0].source_confirmed = false; },null,2,null,null],
    [f => { f.owner.deployments.pop(); },1,2,null,1],
    [f => { f.owner.deployments[0].reviewed = false; },1,2,null,1],
    [f => { f.owner.deployments[0].effective_from = SUN0; },1,2,null,1],
    [f => { meter(f,'r-gate').key_id = null; },1,null,2,null],
    [f => { f.owner.coverage.environment = false; },1,2,null,null],
    [f => { f.owner.key_refs[0].environment = null; },1,2,2,null],
    [f => { f.owner.coverage.deployment_review = false; },1,2,null,1],
  ]) {
    const f = fixture(); edit(f);
    const { W0,experiment } = verifyCohort(f);
    assert.deepEqual([W0.builder_accounts,W0.mapped_builders,W0.trusted_keys,W0.reviewed_deployments,experiment.A.rate],
      [1,person,key,agents,rate]);
  }
  const f = fixture();
  f.snapshot.accounts[0].production_agent = false;
  for (const a of f.snapshot.accounts) delete a.attribution;
  for (const r of f.snapshot.reads) delete r.key_id;
  f.owner.builder_links = [];
  assert.equal(value(f,'weekly_builders',SUN0),1);
  assert.equal(value(f,'production_agents_weekly',SUN0),0);
  assert.equal(value(f,'weekly_trusted_keys',SUN0),null);
  const { W0 } = verifyCohort(f);
  assert.equal(W0.reviewed_deployments,null);
  assert.equal(W0.mapped_builders,null);
});

test('a second paid meter can change cost without adding a logical success or another builder', () => {
  const f = fixture(), first = attempt(f,'a3');
  Object.assign(first,{ meter:'r-early', http:200, request_cost_usd:0.001, intended_product:true,
    client_result:structuredClone(attempt(f,'a4').client_result) });
  delete first.execution_excluded; delete first.reason;
  f.snapshot.reads.push({ ...meter(f,'r-retry'), id:first.meter, occurred_at:first.at, cost_usd:0.001 });
  const { W0 } = verifyCohort(f);
  assert.deepEqual([W0.all_attempts,W0.all_operations,W0.all_meter_rows,W0.external_api_meters],[6,5,6,5]);
  assert.deepEqual([W0.trusted_rows,W0.trusted_operations,W0.mapped_builders,W0.cost_usd],[4,3,1,0.0058]);
  const before = verifyCohort(f);
  f.snapshot.reads.push(structuredClone(f.snapshot.reads[0]));
  f.snapshot.settlements.push(structuredClone(f.snapshot.settlements[0]));
  f.owner.attempts.push(structuredClone(first));
  assert.deepEqual(verifyCohort(f),before);
  f.snapshot.reads.at(-1).confidence = 0.72;
  assert.throws(() => verifyCohort(f),/conflicting_duplicate/);
});

test('a fresh own-input success next week and a mature seven-day return can each exist without the other', () => {
  const low = fixture();
  Object.assign(meter(low,'r-return'),{ confidence:0.69, failure_reason:'below_gate' });
  assert.equal(value(low,'seven_day_return_rate'),1);
  assert.equal(verifyCohort(low).experiment.A.rate,0);
  const later = fixture();
  later.snapshot.reads = later.snapshot.reads.filter(r => r.id !== 'r-low');
  later.owner.attempts = later.owner.attempts.filter(a => a.id !== 'a6');
  delete later.owner.input_classes.o5;
  assert.equal(value(later,'seven_day_return_rate'),0);
  assert.equal(verifyCohort(later).experiment.A.rate,1);
  move(later,'a7',later.owner.W1[0]);
  assert.equal(verifyCohort(later).experiment.A.rate,1);
  assert.equal(value(later,'weekly_builders',later.owner.W1[0]),0,'right boundary is exclusive');
});

test('the mature seven-day rule uses a different session, strictly over 24 hours through day seven', () => {
  for (const [seconds,different,count] of [[86400,true,0],[86401,true,1],[86401,false,0],[604800,true,1],[604801,true,0]]) {
    const f = fixture(), first = meter(f,'r-gate');
    move(f,'a6',new Date(Date.parse(first.occurred_at) + seconds * 1000).toISOString());
    if (!different) meter(f,'r-low').session_id = first.session_id;
    assert.equal(value(f,'seven_day_mature_returning'),count);
  }
});

test('a testbench, demo, missing product, blank calibration or repeated operation cannot earn a trusted return', () => {
  for (const edit of [
    f => { meter(f,'r-return').interface = 'testbench'; },
    f => { meter(f,'r-return').product_present = false; },
    f => { meter(f,'r-return').calibration_version = ' '; },
    f => { f.owner.input_classes.o6 = 'demo'; },
    f => { Object.assign(attempt(f,'a7'),{ retry_of:'a2', operation:'o2' }); },
  ]) {
    const f = fixture(); edit(f);
    const { W1,experiment } = verifyCohort(f);
    assert.equal(experiment.A.rate,0);
    if (!W1.trusted_rows) assert.equal(W1.cost_per_trusted_usd,null);
    else assert.equal(value(f,'weekly_builders',SUN1),1,'raw account proxy still counts a trusted demo or retry');
  }
  const f = fixture();
  meter(f,'r-mcp').calibration_version = '';
  const { W0 } = verifyCohort(f);
  assert.deepEqual([W0.trusted_rows,W0.trusted_keys,W0.reviewed_deployments],[2,1,1]);
});

test('a bounce stays assigned, an unlinked exposure or prior key cannot support an effect', () => {
  const f = fixture();
  assign(f).exposed_at = null;
  const bounce = verifyCohort(f).experiment;
  assert.deepEqual([bounce.A.assigned,bounce.A.trusted_both_weeks,bounce.A.rate],[1,0,0]);
  for (const edit of [
    f => { assign(f).prior_key = true; }, f => { assign(f).assisted = true; },
    f => { assign(f).prior_exposure = true; }, f => { assign(f).asset_revision = null; },
    f => { assign(f).consented = false; }, f => { assign(f).pre_treatment_role = 'catalogue_owner'; },
    f => { assign(f).surface = null; }, f => { delete f.owner.input_classes.o6; },
    f => { f.owner.coverage.no_arm_crossover = false; },
    f => { f.owner.key_refs[0].issued = '2026-12-07T07:05:00Z'; },
    f => { f.owner.assignments.push({ ...assign(f), id:'other-assignment', arm:'B' }); },
  ]) {
    const f = fixture(); edit(f);
    const { W0,experiment } = verifyCohort(f);
    assert.equal(W0.builder_accounts,1);
    assert.equal(experiment.A.assigned,1);
    assert.equal(experiment.A.rate,null);
    assert.equal(experiment.reason,'evidence_incomplete');
    assert.equal(experiment.difference,null);
  }
  const missing = fixture(); missing.owner.coverage.assignment = false;
  assert.equal(verifyCohort(missing).experiment.A.assigned,null);
});

test('an actual zero, a missing cost and missing settlement coverage stay separate from usage', () => {
  const f = fixture();
  meter(f,'r-low').cost_usd = 0;
  const missing = verifyCohort(f);
  assert.equal(missing.W0.trusted_rows,3);
  assert.equal(missing.W0.cost_usd,null);
  assert.equal(missing.W0.cost_per_trusted_usd,null);
  assert.equal(missing.experiment.reason,'cost_unknown');
  attempt(f,'a6').request_cost_usd = 0;
  assert.equal(verifyCohort(f).W0.cost_usd,0.004);
  f.owner.coverage.cost = false;
  f.snapshot.coverage.settlements = false;
  const { W0,experiment } = verifyCohort(f);
  assert.deepEqual([W0.cost_usd,W0.payment_events,W0.agent_mainnet_usd,W0.testnet_usd],[null,null,null,null]);
  assert.equal(experiment.reason,'cost_unknown');
  assert.equal(experiment.difference,null);
  assert.equal(W0.builder_accounts,1);
});

test('one unexplained call, a contradictory status or incomplete meter coverage stops the observation', () => {
  for (const edit of [
    f => { delete attempt(f,'a3').execution_excluded; },
    f => { attempt(f,'a3').request_cost_usd = 0.01; },
    f => { attempt(f,'a7').http = 503; },
    f => { attempt(f,'a7').meter = 'r-low'; },
    f => { f.owner.coverage.service_reconciled = false; },
    f => { f.snapshot.coverage.reads = false; },
    f => { f.snapshot.reads.pop(); }, f => { f.owner.attempts.pop(); },
  ]) {
    const f = fixture(); edit(f);
    const r = verifyCohort(f);
    assert.equal(r.state,'unknown');
    assert.deepEqual([r.W0,r.W1,r.experiment],[null,null,null]);
  }
  const retry = fixture(); attempt(retry,'a4').retry_of = 'a1';
  assert.throws(() => verifyCohort(retry),/invalid_retry/);
  const noAccount = fixture(); noAccount.snapshot.accounts.shift();
  assert.throws(() => verifyCohort(noAccount),/read_identity_date/);
});

function through(at) {
  const f = fixture();
  f.snapshot.captured_at = f.snapshot.window.end = at;
  f.snapshot.reads = f.snapshot.reads.filter(r => Date.parse(r.occurred_at) < Date.parse(at));
  f.owner.attempts = f.owner.attempts.filter(r => Date.parse(r.at) < Date.parse(at));
  return f;
}
test('outage, partial receipt, recovery, replay and a second clean cycle keep the verified window intact', () => {
  const first = observe(null,through(fixture().owner.W0[1])).current;
  assert.equal(first.W0.builder_accounts,1);
  assert.equal(first.W1,null);
  const outage = observe(first,null);
  const partial = through(SUN1); partial.snapshot.window.complete = false;
  for (const gap of [outage,observe(first,partial),observe(first,fixture(),'2026-12-23T00:00:00Z')]) {
    assert.equal(gap.current,null);
    assert.equal(gap.previous,first);
  }
  const recovered = observe(first,through(SUN1)).current;
  assert.equal(recovered.state,'provisional');
  assert.equal(recovered.experiment.A.rate,null);
  assert.equal(recovered.experiment.reason,'followup_open');
  assert.equal(recovered.experiment.p_value,null);
  const same = observe(recovered,through(SUN1));
  assert.equal(same.reason,'replay');
  assert.equal(same.current,recovered);
  const conflict = through(SUN1); meter(conflict,'r-return').confidence = 0.68;
  assert.equal(observe(recovered,conflict).reason,'receipt_conflict');
  const closed = observe(recovered,fixture()).current;
  assert.equal(closed.W1.trusted_rows,1);
  assert.equal(closed.experiment.A.rate,1);
  const nextAt = '2026-12-21T12:00:00Z';
  const second = through(nextAt), next = observe(closed,second).current;
  assert.notEqual(next.digest,closed.digest);
  assert.deepEqual(next.W1,closed.W1);
  assert.deepEqual(next.experiment,closed.experiment);
  assert.equal(value(second,'weekly_builders',nextAt),0);
  assert.equal(value(second,'weekly_trusted_reads',nextAt),1);
  assert.equal(observe(next,fixture()).reason,'receipt_conflict');
});

test('the offline verifier accepts no paths, live data or shifted weeks and prints only aggregate receipts', () => {
  const f = fixture(); f.snapshot.mode = 'live';
  assert.throws(() => verifyCohort(f), /synthetic_only/);
  assert.throws(() => probe(f,SUN0), /invalid_probe/);
  const drift = fixture(); drift.owner.W0[0] = '2026-12-07T00:00:01Z';
  assert.throws(() => verifyCohort(drift), /invalid_weeks/);
  const command = (...args) => spawnSync(process.execPath,['scripts/check-trusted-return.mjs',...args],{ encoding:'utf8' });
  assert.notEqual(command('other.json').status,0);
  const result = command();
  assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stdout,/acct-A|agent-red|r-gate|builder-A|key_[a-f0-9]{64}|assignment-A|client_result|fixture-v1|product_object/);
  const summary = JSON.parse(result.stdout);
  assert.equal(summary.live_acquisition_credit,null);
  assert.equal(summary.authorised_experiment_spend_usd,0);
  assert.equal(summary.digest,verifyCohort(fixture()).digest);
});

test('a linked internal alias excludes the entire canonical account and a conflicting person link is unknown', () => {
  const f = fixture(), original = f.snapshot.accounts[0];
  const alias = { ...original, id:'acct-alias', canonical_id:original.id, is_internal:true };
  f.snapshot.accounts.push(alias);
  const internal = verifyCohort(f);
  assert.equal(internal.W0.builder_accounts,0);
  assert.equal(internal.W0.external_attempts,0);
  assert.equal(internal.experiment.A.rate,null);
  assert.equal(value(f,'weekly_builders',SUN0),0);
  alias.is_internal = false;
  f.owner.builder_links.push({ account:alias.id, builder:'different', source_confirmed:true });
  const conflict = verifyCohort(f);
  assert.equal(conflict.W0.builder_accounts,1);
  assert.equal(conflict.W0.mapped_builders,null);
  assert.equal(conflict.experiment.A.rate,null);
  f.owner.builder_links[1].builder = 'builder-A';
  alias.api_key_created_at = '2026-12-07T07:19:00Z';
  const prior = verifyCohort(f);
  assert.equal(prior.W0.mapped_builders,1);
  assert.equal(prior.experiment.A.rate,null);
});

test('an unverified own-product match cannot earn channel credit on a valid weekly meter', () => {
  for (const result of [false,null,undefined]) {
    const f = fixture();
    if (result === undefined) delete attempt(f,'a7').intended_product;
    else attempt(f,'a7').intended_product = result;
    const { W1,experiment } = verifyCohort(f);
    assert.equal(W1.builder_accounts,1);
    assert.equal(experiment.A.rate,null);
    assert.equal(experiment.reason,'evidence_incomplete');
  }
  const { A,B } = verifyCohort(fixture()).experiment;
  assert.equal(A.cost_per_assigned_usd,0.0051);
  assert.equal(A.cost_per_trusted_usd,0.001275);
  assert.equal(B.cost_per_assigned_usd,null);
  assert.equal(B.cost_per_trusted_usd,null);
});

test('a missing environment, an unlinked key and a duplicated issuance cannot create a false sandbox or issuance total', () => {
  const f = fixture(); f.owner.coverage.environment = false;
  assert.equal(verifyCohort(f).W0.sandbox_meter_rows,null);
  const missing = fixture(); missing.owner.key_refs.pop();
  const { W0 } = verifyCohort(missing);
  assert.equal(W0.sandbox_meter_rows,null);
  assert.equal(W0.issued_keys_including_sandbox,null);
  assert.equal(W0.trusted_keys,2);
  const dup = fixture();
  dup.owner.key_refs.push({ ...dup.owner.key_refs[0], ref:'mislabelled' });
  assert.throws(() => verifyCohort(dup), /duplicate_key_identity/);
  const earlier = fixture();
  earlier.owner.key_refs.push({ ...earlier.owner.key_refs[0], ref:'unused', key_id:'key_' + 'd'.repeat(64),
    issued:'2026-12-07T07:12:00Z' });
  assert.equal(verifyCohort(earlier).experiment.A.rate,null);
});

test('an unconfirmed safety status or unmeasurable cost cannot support a comparison', () => {
  const f = fixture(); delete f.owner.synthetic_safety_clear;
  assert.equal(verifyCohort(f).experiment.reason,'safety_stop');
  const cost = fixture(); cost.owner.coverage.cost = false;
  const { A } = verifyCohort(cost).experiment;
  assert.deepEqual([A.cost_per_assigned_usd,A.cost_per_trusted_usd],[null,null]);
});

test('an execution exclusion with a meter and an impossible key history cannot be reconciled as normal', () => {
  const f = fixture(); attempt(f,'a7').execution_excluded = true;
  assert.equal(verifyCohort(f).reason,'unreconciled');
  for (const edit of [
    f => { f.owner.key_refs[2].issued = '2026-12-16T09:00:00Z'; },
    f => { f.owner.key_refs[2].issued = '2026-12-06T14:00:00Z'; },
    f => { f.owner.key_refs.push({ ...f.owner.key_refs[2], ref:'unused', key_id:'invalid' }); },
  ]) {
    const f = fixture(); edit(f);
    const { W0 } = verifyCohort(f);
    assert.equal(W0.issued_keys_including_sandbox,null);
    assert.equal(W0.trusted_keys,2);
    assert.equal(W0.builder_accounts,1);
  }
});

test('a later observation with lost proof shows partial readings without replacing the last verified window', () => {
  const first = observe(null,fixture()).current;
  for (const [edit,expected] of [
    [f => { f.owner.builder_links = []; },'evidence_incomplete'],
    [f => { f.owner.deployments.pop(); },'partial_evidence'],
    [f => { f.owner.coverage.cost = false; },'cost_unknown'],
    [f => { f.snapshot.coverage.settlements = false; },'partial_evidence'],
  ]) {
    const f = through('2026-12-21T01:00:00Z'); edit(f);
    const { previous,current,reason } = observe(first,f);
    assert.equal(reason,expected);
    assert.equal(previous,first);
    assert.equal(current.W0.builder_accounts,1);
    assert.notEqual(current.as_of,previous.as_of);
    assert.equal(current.experiment.difference,null);
  }
});

test('a trusted own read before the walkthrough cannot be relabelled as a later first success', () => {
  const f = fixture();
  assign(f).exposed_at = '2026-12-07T09:00:30Z';
  f.owner.key_refs[1].issued = '2026-12-07T09:00:45Z';
  const { W0,experiment:{A} } = verifyCohort(f);
  assert.equal(W0.trusted_rows,3);
  assert.deepEqual([A.assigned,A.first_in_W0,A.trusted_both_weeks,A.rate],[1,0,0,0]);
});

test('an MCP error at HTTP 200 leaves the meter visible and the return unknown', () => {
  for (const change of [
    a => { delete a.client_result; },
    a => { a.client_result = null; },
    a => { a.client_result.is_error = true; },
    a => { a.client_result.structured = false; },
    a => { delete a.client_result.is_error; },
    a => { a.client_result.is_error = 'false'; },
    a => { a.client_result.structured = 1; },
    a => { a.client_result.interface = 'api'; },
    a => { a.client_result.valid_envelope = false; },
    a => { a.client_result.product_object = false; },
    a => { a.client_result.confidence = 0.8; },
    a => { a.client_result.calibration_version = 'other'; },
    a => { a.http = 201; },
  ]) {
    const f = fixture();
    change(attempt(f,'a7'));
    const { W1,experiment:x } = verifyCohort(f);
    assert.deepEqual([W1.builder_accounts,W1.trusted_rows,W1.trusted_keys,x.A.assigned],[1,1,1,1]);
    assert.deepEqual([x.A.trusted_both_weeks,x.A.rate,x.difference,x.p_value],[null,null,null,null]);
    assert.equal(x.reason,'evidence_incomplete');
    assert.ok(x.issues.includes('unverified_client_result'));
  }
});

test('a later success cannot hide an unproved API reply or a rounded near miss at first trust', () => {
  for (const change of [
    a => { delete a.client_result; },
    a => { a.client_result.confidence = 0.69995; },
    a => { a.client_result.confidence = '0.7'; },
    a => { a.client_result.valid_envelope = 'yes'; },
    a => { delete a.client_result.product_object; },
    a => { a.client_result.is_error = false; },
    a => { a.client_result.structured = true; },
    a => { a.client_result.interface = 'mcp'; },
    a => { delete a.client_result.calibration_version; },
    a => { a.http = 204; },
  ]) {
    const f = fixture();
    change(attempt(f,'a1'));
    const { W0,experiment:x } = verifyCohort(f);
    assert.equal(W0.trusted_rows,3);
    assert.deepEqual([x.A.first_in_W0,x.A.trusted_both_weeks,x.A.rate],[null,null,null]);
    assert.ok(x.issues.includes('unverified_client_result'));
  }
});

test('missing source cost is unknown even when the meter defaulted to zero', () => {
  const f = fixture(), a = attempt(f,'a7');
  meter(f,'r-return').cost_usd = 0;
  for (const missing of [null,'0',false,-1]) {
    a.request_cost_usd = missing;
    const { W1,experiment:x } = verifyCohort(f);
    assert.deepEqual([W1.trusted_rows,W1.cost_usd,x.A.cost_usd,x.reason],[1,null,null,'cost_unknown']);
  }
  delete a.request_cost_usd;
  assert.equal(verifyCohort(f).W1.cost_usd,null);
  a.request_cost_usd = 0;
  assert.equal(verifyCohort(f).W1.cost_usd,0);
});

test('missing client proof preserves the previous window through recovery and replay', () => {
  const start = observe(null,through(SUN1)).current;
  const gap = fixture();
  delete attempt(gap,'a7').client_result;
  const stopped = observe(start,gap);
  assert.equal(stopped.previous,start);
  assert.equal(stopped.current.W1.builder_accounts,1);
  assert.equal(stopped.reason,'evidence_incomplete');
  const recovered = observe(stopped.previous,fixture());
  assert.equal(recovered.reason,'verified');
  assert.equal(recovered.current.experiment.A.rate,1);
  assert.equal(observe(recovered.previous,fixture()).reason,'replay');
  const next = observe(recovered.previous,through('2026-12-21T01:00:00Z'));
  assert.equal(next.reason,'verified');
  assert.deepEqual(next.current.experiment,recovered.current.experiment);
});

test('a safety stop cannot promote missing proof or unknown cost over the last verified receipt', () => {
  const first = observe(null,through(SUN1)).previous;
  for (const at of ['2026-12-20T23:59:59Z',MON2]) {
    for (const field of ['client_result','request_cost_usd']) {
      for (const flag of [false,null]) {
        const gap = through(at);
        if (flag === null) delete gap.owner.synthetic_safety_clear;
        else gap.owner.synthetic_safety_clear = flag;
        delete attempt(gap,'a7')[field];
        const blocked = observe(first,gap);
        assert.equal(blocked.current.experiment.reason,'safety_stop');
        assert.equal(blocked.reason,'safety_stop');
        assert.equal(blocked.previous,first);
        assert.equal(observe(null,gap).previous,null);
        const corrected = observe(blocked.previous,through(at));
        assert.equal(corrected.reason,'verified');
        assert.equal(observe(corrected.previous,through(at)).reason,'replay');
      }
    }
  }
});
