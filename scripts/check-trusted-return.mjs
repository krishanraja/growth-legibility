// A verifier for one fixed, invented cohort. Neither operate nor the export client loads this file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { canonical, sha256, utcInstant, validateSnapshot } from '../src/guards/wire.mjs';
import { isoWeek, measure } from '../src/stages/measure.mjs';
import { compare, designPower, dollars, trustFloorBreached } from './return-comparison.mjs';
import { clientConfirmsTrust } from './client-result.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
export const fixture = () => json('../fixtures/trusted-return.json');
const policy = json('../config/policy.json');
const WEEK = 7 * 86400000;
const time = Date.parse;
const within = (instant, [start,end]) => time(instant) >= time(start) && time(instant) < time(end);
const distinct = values => new Set(values).size;
const money = n => Math.round(n * 1e8) / 1e8;
const total = values => money(values.reduce((a,b) => a + b, 0));

// Duplicated receipts are idempotent. A contradictory replay needs reconciliation.
function index(rows, field = 'id') {
  const seen = new Map();
  for (const row of rows) {
    const id = row[field];
    if (!id || seen.has(id) && canonical(seen.get(id)) !== canonical(row)) throw Error('conflicting_owner_evidence');
    seen.set(id, row);
  }
  return seen;
}

// A historical as-of probe excludes the right edge. The engine reports ISO week to date and
// trailing seven days on different clocks. Both must be read from the real measurement code.
export function probe(data, at) {
  const s = structuredClone(data.snapshot);
  if (data.mode !== 'synthetic' || s.mode !== 'synthetic' || !utcInstant(at) || time(at) > time(s.window.end)) throw Error('invalid_probe');
  s.captured_at = s.window.end = at;
  for (const name of ['reads','settlements','events','billing']) s[name] = s[name].filter(r => within(r.occurred_at,[s.window.start,s.window.end]));
  return measure(validateSnapshot(s, at), at, policy);
}

function eligibility(a, account, builder, week) {
  return !!account && account.email_verified && !account.is_internal && builder === a.assignment_unit
    && a.eligible_before_assignment === true && a.consented === true && a.first_authenticated_visit === true
    && a.prior_key === false && a.prior_external_read === false && a.prior_trusted_read === false
    && a.prior_exposure === false && a.assisted === false && a.supported_use_case === true
    && a.pre_treatment_role === 'developer' && a.eligible_environment === 'production' && a.audience === 'self_service'
    && !!a.surface && !!a.asset_revision && utcInstant(a.assigned_at) && within(a.assigned_at, week)
    && time(account.enrolled_at) <= time(a.assigned_at)
    && (!account.api_key_created_at || time(account.api_key_created_at) > time(a.assigned_at))
    && (a.exposed_at === null || utcInstant(a.exposed_at) && time(a.exposed_at) >= time(a.assigned_at) && within(a.exposed_at,week));
}

function identity(accounts, links) {
  // validateSnapshot has already ruled out cycles and dangling aliases.
  const root = id => {
    let a = accounts.get(id);
    while (a.canonical_id && a.canonical_id !== a.id) a = accounts.get(a.canonical_id);
    return a.id;
  };
  const internal = new Set(), people = new Map();
  for (const a of accounts.values()) {
    const id = root(a.id), link = links.get(a.id);
    if (a.is_internal) internal.add(id);
    if (link?.source_confirmed && link.builder) {
      if (!people.has(id)) people.set(id,new Set());
      people.get(id).add(link.builder);
    }
  }
  // Do not infer a person from an alias. A conflicting owner invalidates the whole link.
  const builder = id => accounts.has(id) && people.get(root(id))?.size === 1 && links.get(id)?.source_confirmed === true
    ? links.get(id).builder : null;
  return { root, builder, isExternal:id => accounts.has(id) && !internal.has(root(id)) };
}

function joinEvidence(s, owner) {
  const meters = index(s.reads), accounts = index(s.accounts);
  const links = index(owner.builder_links, 'account'), deployments = index(owner.deployments);
  const keys = index(owner.key_refs, 'ref'), attempts = index(owner.attempts);
  const { root,builder,isExternal } = identity(accounts,links);
  if (distinct(owner.key_refs.map(k => k.key_id)) !== keys.size) throw Error('duplicate_key_identity');
  const seen = new Set(), roots = new Map(), calls = [];
  let reconciled = true;
  for (const attempt of [...attempts.values()].sort((a,b) => time(a.at) - time(b.at))) {
    const { account, operation, key_ref, deployment, http, meter, at, request_cost_usd:cost } = attempt;
    const acct = accounts.get(account), key = keys.get(key_ref), agent = deployments.get(deployment), person = builder(account);
    const read = meters.get(meter), previous = attempts.get(attempt.retry_of);
    if (!acct || !operation || !utcInstant(at) || time(at) < time(acct.enrolled_at) || !within(at,[s.window.start,s.window.end])) throw Error('invalid_attempt');
    if (attempt.retry_of) {
      if (!previous || previous.operation !== operation || previous.account !== account || time(previous.at) >= time(at)
        || !roots.has(operation)) throw Error('invalid_retry');
    } else {
      if (roots.has(operation)) throw Error('ambiguous_operation');
      roots.set(operation, at);
    }
    if (meter === null) {
      // Only an independently confirmed rejection before work can explain the missing meter and zero cost.
      if (http !== 503 || attempt.execution_excluded !== true || cost !== 0) reconciled = false;
    } else {
      if (!read || attempt.execution_excluded === true || seen.has(meter)
        || time(read.occurred_at) !== time(at) || read.account_id !== account) reconciled = false;
      seen.add(meter);
    }
    if (!Number.isInteger(http) || http < 100 || http > 599) reconciled = false;
    const external = isExternal(account);
    const api = ['api','mcp'].includes(read?.interface);
    // Re-derive from receipts independently of the account scorecard.
    const trusted = api && read.product_present && read.confidence >= 0.7 && !!read.calibration_version.trim() && read.failure_reason === null;
    if (trusted && (http < 200 || http >= 300)) reconciled = false;
    const linkedKey = !!key && key.account === account && utcInstant(key.issued) && time(key.issued) <= time(at)
      && (meter === null || !!read?.key_id && key.key_id === read.key_id);
    const reviewed = !!person && agent?.builder === person && agent.reviewed === true
      && agent.environment === 'production' && utcInstant(agent.effective_from) && time(agent.effective_from) <= time(at);
    const costKnown = dollars(cost) && (!read || read.cost_usd === cost);
    calls.push({ ...attempt, external, api, read, trusted, person, reviewed, key, linkedKey, costKnown,
      root:roots.get(operation), input:owner.input_classes[operation] });
  }
  return { calls, accounts, builder, root, isExternal, reconciled:reconciled && seen.size === meters.size };
}

function weekSummary(s, owner, joined, week) {
  const c = owner.coverage, { calls, root } = joined;
  const rows = calls.filter(r => within(r.at,week));
  const external = rows.filter(r => r.external), meters = external.filter(r => r.api);
  const hits = meters.filter(r => r.trusted);
  const moneyKnown = c.cost === true && external.every(r => r.costKnown);
  const cost = moneyKnown ? total(external.map(r => r.request_cost_usd)) : null;
  const mapped = c.builder_links === true && hits.every(r => r.person);
  const firstKnown = mapped && c.history_since_enrolment === true && calls.every(r => !r.external || r.person)
    && s.accounts.every(a => !joined.isExternal(a.id) || time(a.enrolled_at) >= time(s.window.start));
  const earlier = new Set(calls.filter(r => r.external && r.trusted && time(r.at) < time(week[0])).map(r => r.person));
  const reviewed = mapped && c.deployment_review === true && c.environment === true && hits.every(r => r.reviewed);
  const keys = c.key_ownership === true && hits.every(r => r.linkedKey);
  const issuanceKnown = c.key_ownership === true && calls.every(r => r.key && r.key.account === r.account && time(r.key.issued) <= time(r.at))
    && owner.key_refs.every(k => /^key_[0-9a-f]{64}$/.test(k.key_id) && utcInstant(k.issued)
      && time(k.issued) >= time(joined.accounts.get(k.account)?.enrolled_at) && time(k.issued) < time(s.window.end));
  const environmentKnown = issuanceKnown && c.environment === true
    && rows.every(r => r.linkedKey && ['sandbox','production'].includes(r.key.environment));
  const payments = s.settlements.filter(p => within(p.occurred_at, week));
  const settled = network => payments.filter(p => p.network === network && p.status === 'settled');
  const payment = n => s.coverage.settlements ? n : null;
  return {
    all_attempts:rows.length, all_operations:distinct(rows.map(r => r.operation)), retries:rows.filter(r => r.retry_of).length,
    pre_worker_outages:rows.filter(r => r.meter === null).length,
    all_meter_rows:rows.filter(r => r.read).length,
    sandbox_meter_rows:environmentKnown ? rows.filter(r => r.read && r.key.environment === 'sandbox').length : null,
    external_attempts:external.length, external_operations:distinct(external.map(r => r.operation)),
    external_api_meters:meters.length, below_gate:meters.filter(r => r.read.product_present && r.read.confidence < 0.7).length,
    trusted_rows:hits.length, trusted_operations:distinct(hits.map(r => r.operation)),
    builder_accounts:distinct(hits.map(r => root(r.account))), mapped_builders:mapped ? distinct(hits.map(r => r.person)) : null,
    first_trusted_builders:firstKnown ? distinct(hits.filter(r => !earlier.has(r.person)).map(r => r.person)) : null,
    trusted_keys:keys ? distinct(hits.map(r => r.key.key_id)) : null,
    reviewed_deployments:reviewed ? distinct(hits.map(r => r.deployment)) : null,
    issued_keys_including_sandbox:issuanceKnown ? owner.key_refs.filter(k => within(k.issued,week)).length : null,
    cost_usd:cost, cost_per_trusted_usd:moneyKnown && hits.length ? money(cost / hits.length) : null,
    payment_events:payment(payments.length), settled_mainnet_events:payment(settled('base-mainnet').length),
    agent_mainnet_usd:payment(total(settled('base-mainnet').filter(p => p.payer === 'agent').map(p => p.amount_usd))),
    testnet_events:payment(settled('base-sepolia').length), testnet_usd:payment(total(settled('base-sepolia').map(p => p.amount_usd))),
    signup_net_usd:s.coverage.billing ? total(s.billing.filter(b => within(b.occurred_at,week)).map(b =>
      b.status === 'settled' ? b.amount_usd : b.status === 'refunded' ? -b.amount_usd : 0)) : null,
  };
}

function experiment(owner, joined, closed, through) {
  const c = owner.coverage, { accounts, builder, calls, root, isExternal } = joined;
  const assignments = [...index(owner.assignments).values()];
  const people = new Set(), perArm = { A:[], B:[] }, costHistory = [];
  const empty = () => ({ assigned:0, first_in_W0:0, trusted_both_weeks:0, eligible_meters:0, trusted_meters:0, cost_usd:0 });
  const arms = { A:empty(), B:empty() };
  const problems = new Set();
  for (const name of ['assignment','history_since_enrolment','builder_links','eligibility_screen','no_arm_crossover',
    'key_ownership','environment','own_input_class']) if (c[name] !== true) problems.add(name);
  for (const a of assignments) {
    if (!['A','B'].includes(a.arm)) throw Error('unknown_arm');
    const arm = arms[a.arm];
    arm.assigned++;
    const person = builder(a.account);
    if (!person || people.has(person) || !isExternal(a.account) || !eligibility(a,accounts.get(a.account),person,owner.W0)) {
      problems.add('eligibility_or_duplicate');
      continue;
    }
    people.add(person);
    const linked = id => accounts.has(id) && (root(id) === root(a.account) || builder(id) === person);
    const priorKey = date => !utcInstant(date) || time(date) <= time(a.assigned_at);
    if (owner.key_refs.some(k => linked(k.account) && priorKey(k.issued))
      || [...accounts.values()].some(row => linked(row.id) && row.api_key_created_at && priorKey(row.api_key_created_at))) {
      problems.add('prior_or_unknown_key');
      continue;
    }
    // Keep failed renders and non-starters in the denominator. Never allocate by key or by observation.
    const journey = calls.filter(r => r.external && r.person === person && time(r.at) < time(owner.W1[1]));
    if (journey.some(r => time(r.at) < time(a.assigned_at) || !r.linkedKey || r.key.environment !== 'production'
      || time(r.key.issued) <= time(a.assigned_at) || !['demo','own'].includes(r.input)
      || r.trusted && r.input === 'own' && r.intended_product !== true)) {
      problems.add('unverified_journey');
      continue;
    }
    const eligible = journey.filter(r => r.api && r.input === 'own');
    // Losing a client result is a gap in evidence. Skipping it could select a later first success.
    if (eligible.some(r => r.trusted && !clientConfirmsTrust(r.read,r))) {
      problems.add('unverified_client_result');
      continue;
    }
    perArm[a.arm].push(...eligible);
    for (const r of journey) costHistory.push({ at:r.at, arm:a.arm, cost:r.request_cost_usd, trusted:r.trusted && r.input === 'own' });
    // Find the actual first success before applying attribution. Later successes cannot replace it.
    const hits = eligible.filter(r => r.trusted);
    const follows = r => a.exposed_at !== null && time(r.root) > time(a.exposed_at) && time(r.key.issued) > time(a.exposed_at);
    const first = hits.length && hits.filter(r => time(r.at) === time(hits[0].at))
      .every(r => follows(r) && within(r.at,owner.W0) && within(r.root,owner.W0));
    if (first) arm.first_in_W0++;
    if (first && hits.some(r => follows(r) && within(r.at,owner.W1) && within(r.root,owner.W1))) arm.trusted_both_weeks++;
    arm.eligible_meters += eligible.length;
    arm.trusted_meters += eligible.filter(r => r.trusted).length;
    // All service costs, including retries, misses, samples and unsuccessful calls.
    arm.cost_usd = money(arm.cost_usd + total(journey.filter(r => r.costKnown).map(r => r.request_cost_usd)));
  }
  if (calls.some(r => r.external && !r.person)) problems.add('missing_person_link');
  if (!assignments.length) problems.add('no_assignment');
  const valid = !problems.size;
  for (const [name,arm] of Object.entries(arms)) {
    arm.quality_clear = valid ? !trustFloorBreached(perArm[name], through) : null;
    if (c.cost !== true || calls.some(r => r.external && !r.costKnown) || !valid) arm.cost_usd = null;
    if (!valid) arm.first_in_W0 = arm.eligible_meters = arm.trusted_meters = null;
    if (!valid || !closed) arm.trusted_both_weeks = null;
    if (c.assignment !== true) arm.assigned = null;
    arm.cost_per_assigned_usd = arm.cost_usd !== null && arm.assigned ? money(arm.cost_usd / arm.assigned) : null;
    arm.cost_per_trusted_usd = arm.cost_usd !== null && arm.trusted_meters ? money(arm.cost_usd / arm.trusted_meters) : null;
    arm.rate = valid && closed && arm.assigned ? arm.trusted_both_weeks / arm.assigned : null;
  }
  const result = compare({ ...arms, costHistory, complete:closed, reconciled:valid, safetyClear:owner.synthetic_safety_clear === true });
  return { ...arms, issues:[...problems], ...result };
}

export function verifyCohort(data, at = data.snapshot.captured_at) {
  if (data.mode !== 'synthetic' || data.snapshot.mode !== 'synthetic') throw Error('synthetic_only');
  const s = validateSnapshot(structuredClone(data.snapshot), at);
  const owner = structuredClone(data.owner), { W0,W1,coverage:c } = owner;
  for (const [name,field] of [['assignments','id'],['attempts','id'],['builder_links','account'],['deployments','id'],['key_refs','ref']]) {
    owner[name] = [...index(owner[name],field).values()];
  }
  if (![...W0,...W1].every(utcInstant) || time(W0[0]) !== isoWeek(time(W0[0])).start
    || time(W0[1]) - time(W0[0]) !== WEEK || time(W1[1]) - time(W1[0]) !== WEEK
    || time(W0[1]) !== time(W1[0])) throw Error('invalid_weeks');
  const unavailable = reason => ({ mode:'synthetic', as_of:s.window.end, state:'unknown', reason, W0:null, W1:null, experiment:null });
  if (time(at) - time(s.window.end) > policy.max_snapshot_age_hours * 3600000) return unavailable('stale');
  if (!s.window.complete || !s.coverage.accounts || !s.coverage.reads || time(s.window.start) > time(W0[0])
    || c.all_attempts !== true || c.meter_reconciled !== true || c.service_reconciled !== true) return unavailable('incomplete');
  const joined = joinEvidence(s, owner);
  if (!joined.reconciled) return unavailable('unreconciled');
  const closed = time(s.window.end) >= time(W1[1]);
  const report = { mode:'synthetic', as_of:s.window.end, state:closed ? 'closed' : 'provisional', source_sha256:sha256({ snapshot:s, owner }),
    W0:time(s.window.end) >= time(W0[1]) ? weekSummary(s,owner,joined,W0) : null,
    W1:closed ? weekSummary(s,owner,joined,W1) : null,
    experiment:experiment(owner,joined,closed,Math.min(time(s.window.end),time(W1[1]))) };
  return { ...report, digest:sha256(report) };
}

// Replay a synthetic observation, retaining the last verified window by its own date.
// This has no persistent store. Control Center owns the actual record.
export function observe(previous, data, at) {
  if (!data) return { previous, current:null, reason:'outage' };
  const current = verifyCohort(data,at);
  if (current.state === 'unknown') return { previous, current:null, reason:current.reason };
  if (previous && time(current.as_of) <= time(previous.as_of)) {
    if (previous.digest !== current.digest) return { previous, current:null, reason:'receipt_conflict' };
    return { previous, current:previous, reason:'replay' };
  }
  const { reason } = current.experiment;
  // A safety stop is reported first and can mask other gaps, including a provisional week's cost.
  if (['safety_stop','evidence_incomplete','cost_unknown','inconsistent_counts'].includes(reason)) return { previous,current,reason };
  const required = ['sandbox_meter_rows','mapped_builders','first_trusted_builders','trusted_keys','reviewed_deployments',
    'issued_keys_including_sandbox','cost_usd','payment_events'];
  if ([current.W0,current.W1].some(week => week && required.some(field => week[field] === null))) {
    return { previous,current,reason:'partial_evidence' };
  }
  return { previous:current, current, reason:'verified' };
}

function main() {
  if (process.argv.length !== 2) throw Error('fixed_synthetic_fixture_only');
  const data = fixture();
  const receipt = verifyCohort(data);
  assert.equal(receipt.state,'closed');
  assert.equal(receipt.W0.builder_accounts,1);
  assert.equal(receipt.W0.mapped_builders,1);
  assert.equal(receipt.W0.trusted_keys,2);
  assert.equal(receipt.W0.reviewed_deployments,2);
  assert.equal(receipt.W0.trusted_rows,3);
  assert.equal(receipt.experiment.A.trusted_both_weeks,1);
  assert.equal(receipt.experiment.difference,null);
  const monday = probe(data, data.owner.W1[1]);
  assert.equal(monday.metrics.weekly_builders.value,0);
  assert.equal(monday.metrics.weekly_trusted_reads.value,1);
  console.log(JSON.stringify({ ...receipt, design_power:{ per_arm_20:designPower(20), per_arm_220:designPower(220) },
    live_acquisition_credit:null, authorised_experiment_spend_usd:0 }, null, 2));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
