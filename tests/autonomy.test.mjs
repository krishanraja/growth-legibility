// The signed plan and the approval loop (src/lib/spec.mjs, src/lib/autonomy.mjs; GET-GOING, Phase 2; FAILURES F73, F74).
// Every run goes through operate() to the loopback stand-in, and Krish's Clear on an invitation runs the ported Draft press.
// Synthetic only: no real person, address, buyer or decision.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonical, sha256, validateDecision, validateEngineEnvelope } from '../src/guards/wire.mjs';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { templateRevision } from '../src/lib/draft-press.mjs';
import { autonomyServed, checkInDay, goLiveTally, liveWords, planState } from '../src/lib/autonomy.mjs';
import { compileSpec, schemaBreak, signedSpec, specPayload, validateSpec, weekStart } from '../src/lib/spec.mjs';
import { DIRECTIVE, ccPress, ccProposalRefusal, schemaErrors, REPORT_SCHEMA, standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = () => json('../config/policy.json');
const MONDAY = '2026-10-19T05:10:00Z', TUESDAY = '2026-10-20T05:10:00Z', THURSDAY = '2026-10-22T05:10:00Z';
const PLAN = 'legibility:plan:wave-2026-10-19';
const AUTONOMOUS = { ...DIRECTIVE, constraints:{ ...DIRECTIVE.constraints, autonomy:'autonomous' } };
const ACTIVE = { state:'active', reason:null }, HELD = { state:'held', reason:'local_flag_held' };
const [{ contact:CONTACT }] = json('../fixtures/snapshot.json').candidates;
function fixture(change = () => {}) {
  const s = json('../fixtures/snapshot.json');
  s.candidates[0].draft.text = `Subject: 30-day free beta trial of Legibility for Synthetic Commerce Lab\n\n${s.candidates[0].draft.text}\n`;
  change(s);
  return s;
}
const serve = (t, decisions = [], extra = {}) => standIn(t, { stages:true, draftPress:true, directive:AUTONOMOUS, decisions, priorOutreach:{ [CONTACT.contact_id]:CONTACT.prior_mindmake }, ...extra });
async function run(t, env, at = MONDAY, { snapshot = fixture(), activation = ACTIVE } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-loop-'));
  const db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} try { rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); } catch {} });
  const { summary } = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at,
    invocation:'local0loop', synthetic:true, revision:'f'.repeat(40), clock:() => at, activation, loadSnapshot:snapshot ? () => structuredClone(snapshot) : null });
  const report = env.reports.get(summary.run_id);
  if (report) assert.deepEqual(schemaErrors(report, REPORT_SCHEMA), []);
  return { summary, report, of:stage => report.proposals.filter(p => p.stage === stage) };
}
const decide = (p, decision, decided_at, extra = {}) => ({ proposal_id:p.proposal_id, decision, decided_at, payload_sha256:p.payload_sha256, stage:p.stage, amended:false, ...extra });
const amend = (p, words, decided_at) => decide(p, 'approved', decided_at, { amended:true, exact_payload:words, amount_usd:null, amended_sha256:sha256({ amount_usd:null, exact_payload:words }) });
const reasons = report => report.holds.map(h => h.reason);
async function planned(t) { const { of } = await run(t, await serve(t)); return of('plan')[0]; }

test('with no plan he has answered, the run proposes one plan and no invitation, and the plan says what a yes signs', async t => {
  const { report, of, summary } = await run(t, await serve(t));
  const [plan] = of('plan');
  assert.equal(of('plan').length, 1);
  assert.deepEqual([plan.proposal_id, plan.wall, plan.expires_at], [PLAN, 'strategy', '2026-10-26T00:00:00Z']);
  assert.equal(plan.payload_sha256, sha256(plan.exact_payload));
  const spec = validateSpec(JSON.parse(plan.exact_payload));
  assert.deepEqual(spec.window, { starts:'2026-10-19', ends:'2026-11-01', tz:'UTC' });
  assert.equal(spec.audience.icp_ref, 'control-center:product_icp@synthetic-icp-v1');
  assert.equal(spec.budgets.spend_usd, 0);
  assert.ok(!report.proposals.some(p => p.wall === 'send'), 'no invitation is asked for before the plan is approved');
  assert.ok(reasons(report).includes('go_live_waits_on_plan'));
  assert.equal(report.schema_version, '1.1.0', 'the version of the field it carries, since no email action is left');
  assert.deepEqual(summary.autonomy, { state:'none', reason:null, plan:1, go_live:0, check_in:0, live:0, answered:0 });
});

test('an approved plan never goes live by itself: it brings each invitation back as a go-live naming the plan', async t => {
  const plan = await planned(t);
  const yes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const { report, of } = await run(t, await serve(t, [yes]), TUESDAY);
  const [go] = of('go_live');
  assert.equal(go.parent_proposal_id, PLAN);
  assert.equal(go.wall, 'send');
  assert.match(go.evidence[0].label, /^Quality check: Scored \d+ of 100 .* passed every check/);
  assert.equal(of('plan').length, 0, 'an open plan is not asked again');
  assert.equal(report.schema_version, '1.12.0');
  const open = planState([yes], { at:TUESDAY, compile:() => JSON.parse(plan.exact_payload) });
  assert.equal(open.state, 'open');
  assert.deepEqual(liveWords(yes, plan, { plan:open }), { ok:false, reason:'not_a_go_live' });
  assert.deepEqual(liveWords(yes, go, { plan:open }), { ok:false, reason:'not_a_go_live' }, 'a yes to the plan is no yes to an invitation');
});

test('an approved go-live goes live once, with exactly its payload, through the Draft press', async t => {
  const plan = await planned(t);
  const planYes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const [go] = (await run(t, await serve(t, [planYes]), TUESDAY)).of('go_live');
  // His Clear: Control Center drafts the stored proposal, and records it as carried out.
  const shas = Object.fromEntries(templateRevision().map(r => [`${r.repo.toLowerCase()}:${r.path}`, r.sha]));
  const { draft } = ccPress(go, { record:CONTACT.prior_mindmake, shas });
  const action = JSON.parse(go.exact_payload);
  assert.deepEqual(draft, { to:CONTACT.contact_id, subject:action.subject, body:action.body, mailbox:'krish' });
  const open = planState([planYes], { at:TUESDAY, compile:() => JSON.parse(plan.exact_payload) });
  const yes = decide(go, 'approved', '2026-10-20T09:00:00Z');
  assert.deepEqual(liveWords(yes, go, { plan:open }), { ok:true, words:go.exact_payload, sha256:go.payload_sha256, amended:false });
  const drafted = { ...yes, carried_out:'draft' };
  assert.equal(liveWords(drafted, go, { plan:open }).reason, 'already_live');
  assert.equal(liveWords(yes, go, { plan:open, placed:new Set([go.proposal_id]) }).reason, 'already_live');
  assert.equal(liveWords({ ...yes, payload_sha256:'0'.repeat(64) }, go, { plan:open }).reason, 'payload_changed');
  assert.equal(liveWords({ ...yes, decision:'done' }, go, { plan:open }).reason, 'already_live');
  assert.equal(liveWords({ ...yes, decision:'declined' }, go, { plan:open }).reason, 'declined');
  assert.equal(liveWords(yes, { ...go, parent_proposal_id:'legibility:plan:wave-2026-10-12' }, { plan:open }).reason, 'other_plan');
  assert.equal(liveWords(yes, go, { plan:{ state:'stopped' } }).reason, 'plan_not_open');
  // The next run never asks about it again, drafted, waiting or declined.
  for (const d of [drafted, yes, { ...yes, decision:'declined' }]) {
    const next = await run(t, await serve(t, [planYes, d]), THURSDAY);
    assert.equal(next.of('go_live').length, 0);
    assert.equal(next.summary.autonomy.live, d === yes ? 1 : 0);
  }
});

test('an amended go-live goes live in his words, and only when their digest is right', async t => {
  const plan = await planned(t);
  const planYes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const [go] = (await run(t, await serve(t, [planYes]), TUESDAY)).of('go_live');
  const open = planState([planYes], { at:TUESDAY, compile:() => JSON.parse(plan.exact_payload) });
  const his = amend(go, 'SYNTHETIC-HIS-WORDS', '2026-10-20T09:00:00Z');
  assert.deepEqual(liveWords(his, go, { plan:open }), { ok:true, words:'SYNTHETIC-HIS-WORDS', sha256:his.amended_sha256, amended:true });
  const forged = { ...his, exact_payload:'SYNTHETIC-OTHER-WORDS' };
  assert.equal(liveWords(forged, go, { plan:open }).reason, 'amended_digest_mismatch');
  const good = await run(t, await serve(t, [planYes, his]), THURSDAY);
  assert.equal(good.summary.autonomy.live, 1);
  assert.ok(!JSON.stringify([good.summary, good.report]).includes('SYNTHETIC-HIS-WORDS'), 'his words reach no report and no log');
  const bad = await run(t, await serve(t, [planYes, forged]), THURSDAY);
  assert.ok(reasons(bad.report).includes('amended_digest_mismatch'));
  assert.equal(bad.summary.autonomy.live, 0);
});

test('a declined check-in stops its plan for good, and a rewritten one pauses it until he approves a later one', async t => {
  const plan = await planned(t);
  const planYes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const thursday = await run(t, await serve(t, [planYes]), THURSDAY);
  const [check] = thursday.of('check_in');
  assert.deepEqual([check.proposal_id, check.parent_proposal_id, check.wall, check.expires_at], ['legibility:check_in:wave-2026-10-19:2026-10-22', PLAN, 'strategy', '2026-10-26T00:00:00Z']);
  assert.match(check.exact_payload, /^The plan runs from 19 October 2026 to 1 November 2026\.\nWeekly builders: \d+ this week\./);
  const no = decide(check, 'declined', '2026-10-22T09:00:00Z');
  for (const at of ['2026-10-23T05:10:00Z', '2026-10-26T05:10:00Z', '2026-11-05T05:10:00Z']) {
    const { report, of } = await run(t, await serve(t, [planYes, no]), at);
    assert.deepEqual([of('plan'), of('go_live'), of('check_in')], [[], [], []], at);
    assert.ok(reasons(report).includes('check_in_declined'));
  }
  const rewritten = amend(check, 'SYNTHETIC-REDIRECT', '2026-10-22T09:00:00Z');
  for (const d of [rewritten, { ...rewritten, decision:'done' }]) {
    const paused = await run(t, await serve(t, [planYes, d]), '2026-10-26T05:10:00Z');
    assert.equal(paused.of('go_live').length, 0);
    assert.ok(reasons(paused.report).includes('check_in_rewritten'));
    const [later] = paused.of('check_in');
    assert.equal(later.proposal_id, 'legibility:check_in:wave-2026-10-19:2026-10-26');
    const resumed = await run(t, await serve(t, [planYes, d, decide(later, 'approved', '2026-10-26T09:00:00Z')]), '2026-10-27T05:10:00Z');
    assert.equal(resumed.of('go_live').length, 1);
    assert.deepEqual(resumed.report.events.filter(e => e.proposal_id === later.proposal_id).map(e => e.event), ['check_in_answered']);
  }
});

test('a declined plan is not asked again under a new week, and a finished one closes and makes room for the next', async t => {
  const plan = await planned(t);
  const no = decide(plan, 'declined', '2026-10-19T09:00:00Z');
  for (const at of [TUESDAY, '2026-10-27T05:10:00Z', '2026-11-12T05:10:00Z']) {
    const { report, of } = await run(t, await serve(t, [no]), at);
    assert.equal(of('plan').length, 0, at);
    assert.ok(reasons(report).includes('plan_declined'));
  }
  const over = await run(t, await serve(t, [decide(plan, 'approved', '2026-10-19T09:00:00Z')]), '2026-11-03T05:10:00Z');
  assert.deepEqual(over.report.events.map(e => [e.event, e.proposal_id]), [['wave_finished', PLAN]]);
  assert.equal(over.of('plan')[0].proposal_id, 'legibility:plan:wave-2026-11-02');
  // A plan whose substance has changed may be asked after a no.
  const other = await run(t, await serve(t, [{ ...no, payload_sha256:'0'.repeat(64) }]), '2026-10-27T05:10:00Z');
  assert.equal(other.of('plan')[0].proposal_id, 'legibility:plan:wave-2026-10-26');
});

test('his yes lapses when the buyer changes, and his own version of the plan binds only while it is a whole plan', async t => {
  const plan = await planned(t);
  const planYes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const buyer = await run(t, await serve(t, [planYes]), '2026-10-28T05:10:00Z', { snapshot:fixture(s => { s.icp.revision = 'synthetic-icp-v2'; }) });
  assert.ok(reasons(buyer.report).includes('plan_changed_since_approval'));
  assert.deepEqual([buyer.of('go_live').length, buyer.of('plan')[0].proposal_id, buyer.of('plan')[0].expires_at], [0, PLAN, '2026-11-02T00:00:00Z']);
  assert.notEqual(buyer.of('plan')[0].payload_sha256, plan.payload_sha256);

  const ours = JSON.parse(plan.exact_payload);
  const fewer = canonical({ ...ours, play:{ ...ours.play, max_items:1 }, budgets:{ ...ours.budgets, items_per_run:1 } });
  assert.equal((await run(t, await serve(t, [amend(plan, fewer, '2026-10-19T09:00:00Z')]), TUESDAY)).of('go_live').length, 1);
  // One already answered uses up his one: the second is not proposed.
  const used = { proposal_id:'legibility:invite:0000000000000000:manual-email', decision:'approved', decided_at:'2026-10-19T10:00:00Z', payload_sha256:'1'.repeat(64), stage:'go_live', amended:false };
  assert.equal((await run(t, await serve(t, [amend(plan, fewer, '2026-10-19T09:00:00Z'), used]), TUESDAY)).of('go_live').length, 0);
  for (const words of ['please send fewer', canonical({ ...ours, budgets:{ ...ours.budgets, spend_usd:10 } }), canonical({ ...ours, audience:{ ...ours.audience, icp_ref:'control-center:product_icp@other' } }),
    canonical({ ...ours, window:{ ...ours.window, ends:'2026-11-08' } })]) {
    const { report, of } = await run(t, await serve(t, [amend(plan, words, '2026-10-19T09:00:00Z')]), TUESDAY);
    assert.deepEqual([of('go_live').length, of('plan').length], [0, 0]);
    assert.ok(reasons(report).includes('amended_spec_invalid'));
  }
  assert.equal(signedSpec({ ...amend(plan, fewer, MONDAY), amended_sha256:'0'.repeat(64) }, ours).reason, 'amended_spec_invalid');
});

test('a held run reads no decision before its report and proposes no step, held here or by Control Center', async t => {
  const plan = await planned(t);
  const yes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const cases = [[{}, HELD], [{ capabilities:cap => ({ ...cap, activation:{ state:'held' } }) }, ACTIVE],
    [{ directive:{ ...AUTONOMOUS, next_action:{ proposal_id:null, instruction:'Krish has held this engine until it is ready.' } } }, ACTIVE]];
  for (const [extra, activation] of cases) {
    const env = await serve(t, [yes], extra);
    const { report, summary } = await run(t, env, TUESDAY, { activation });
    const order = env.log.map(x => `${x.method} ${x.route}`);
    assert.equal(order.filter(x => x === 'GET /decisions').length, 1, 'only the read after the report, as before');
    assert.ok(order.indexOf('GET /decisions') > order.indexOf('POST /reports'));
    assert.deepEqual([report.proposals, reasons(report), report.schema_version], [[], ['engine_held'], '1.0.0']);
    assert.deepEqual(summary.autonomy, { state:'not_served' });
  }
});

test('handcrafted, or not served, the run is as before: the invitation carries no stage and no plan is proposed', async t => {
  assert.equal(autonomyServed(AUTONOMOUS, { stages:false }), false);
  for (const extra of [{ stages:false }, { directive:DIRECTIVE }, { directive:{ ...DIRECTIVE, constraints:{ ...DIRECTIVE.constraints, autonomy:'handcrafted' } } }]) {
    const env = await serve(t, [], extra);
    const { report, summary } = await run(t, env);
    assert.ok(report.proposals.some(p => p.wall === 'send'));
    assert.ok(report.proposals.every(p => !('stage' in p)));
    assert.deepEqual(summary.autonomy, { state:'not_served' });
    assert.equal(env.log.filter(x => x.route === '/decisions').length, 1);
  }
});

test('decisions it cannot read whole, a missing buyer and a run that measured nothing propose no step', async t => {
  const twin = i => ({ proposal_id:`legibility:old:${i}`, decision:'done', decided_at:'2026-10-19T00:00:01Z', payload_sha256:null });
  const unread = await run(t, await serve(t, Array.from({ length:150 }, (_, i) => twin(i))));
  assert.deepEqual(unread.report.proposals.filter(p => p.stage || p.wall === 'send'), []);
  assert.ok(reasons(unread.report).includes('decisions_unread'));
  // More than one page is read to its end: the no on the last page still counts.
  const plan = await planned(t);
  const many = Array.from({ length:150 }, (_, i) => ({ ...twin(i), decided_at:new Date(Date.parse('2026-10-19T00:00:00Z') + (i + 1) * 1000).toISOString() }));
  const paged = await serve(t, [...many, decide(plan, 'declined', '2026-10-19T09:00:00Z')]);
  assert.ok(reasons((await run(t, paged, TUESDAY)).report).includes('plan_declined'));
  assert.equal(paged.log.filter(x => x.route === '/decisions').length, 4, 'both reads go to the end');

  const noBuyer = await run(t, await serve(t), MONDAY, { snapshot:fixture(s => { s.icp = { status:'missing' }; }) });
  assert.ok(reasons(noBuyer.report).includes('plan_needs_buyer'));
  assert.equal(noBuyer.of('plan').length, 0);
  const nothing = await run(t, await serve(t), MONDAY, { snapshot:null });
  assert.ok(reasons(nothing.report).includes('plan_needs_measurement'));
  assert.equal(nothing.of('plan').length, 0);
  const refused = await serve(t, [], { unauthorized:['decisions'] });
  assert.equal((await run(t, refused)).summary.error_code, 'receiver_unauthorized');
  assert.equal(refused.posts(), 0);
});

test('a follow-up may be asked after he sent the first note, never after a no', async t => {
  const plan = await planned(t);
  const planYes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const [go] = (await run(t, await serve(t, [planYes]), TUESDAY)).of('go_live');
  const actions = new Map([[go.proposal_id, { candidate:{ contact:{ last_sent_at:'2026-10-20T10:00:00Z' } } }]]);
  const { withAutonomy } = await import('../src/lib/autonomy.mjs');
  const { report } = await run(t, await serve(t, [planYes]), TUESDAY);
  const again = decision => withAutonomy(report, { decisions:[planYes, decide(go, decision, '2026-10-20T09:00:00Z')], at:'2026-10-28T05:10:00Z', buyer:fixture().icp, template:templateRevision()[0], policy:policy(), measured:true, actions }).summary.go_live;
  assert.equal(again('approved'), 1);
  assert.equal(again('declined'), 0);
});

test('the tally carries counts and reason codes, and check-in days are Monday and Thursday', () => {
  const d = (id, decision, extra = {}) => ({ proposal_id:`legibility:invite:${id}:email`, decision, stage:'go_live', decided_at:'2026-10-20T09:00:00Z', ...extra });
  assert.deepEqual(goLiveTally([d('a', 'approved', { carried_out:'draft' }), d('b', 'approved', { amended:true }), d('c', 'declined', { reason_code:'not_now' }), d('e', 'declined', { decided_at:'2026-10-01T09:00:00Z' })], '2026-10-19T09:00:00Z'),
    { answered:3, drafted:1, approved:1, amended:1, declined:1, reasons:['not_now 1'] });
  assert.deepEqual(['2026-10-19', '2026-10-21', '2026-10-22', '2026-10-25'].map(day => checkInDay(`${day}T12:00:00Z`)), ['2026-10-19', '2026-10-19', '2026-10-22', '2026-10-22']);
  assert.equal(weekStart('2026-10-25T23:59:00Z'), '2026-10-19');
});

test('the spec is closed: the schema, the dates and the wire each refuse what they should', () => {
  const spec = compileSpec({ starts:'2026-10-19', buyer:fixture().icp, template:templateRevision()[0], policy:policy(), northStar:{ ladder:[['2026-10-26', 1], ['2026-11-02', 5]] } });
  assert.deepEqual(spec.success, [{ metric:'weekly_builders', source:'app_export', at_least:1 }]);
  assert.equal(specPayload(spec), canonical(spec));
  assert.equal(compileSpec({ starts:'2026-10-19', buyer:null, template:templateRevision()[0], policy:policy() }), null);
  const breaks = (change, path) => { const s = structuredClone(spec); change(s); assert.equal(schemaBreak(s), path); };
  breaks(s => { s.extra = 1; }, 'spec.unknown');
  breaks(s => { delete s.why; }, 'spec.why');
  breaks(s => { s.why = ''; }, 'spec.why');
  breaks(s => { s.play.max_items = 51; }, 'spec.play.max_items');
  breaks(s => { s.success = []; }, 'spec.success');
  breaks(s => { s.objectives = ['Not A Key']; }, 'spec.objectives[0]');
  breaks(s => { s.window = []; }, 'spec.window');
  for (const ends of ['2026-10-18', '2026-11-31', '2026-12-31']) assert.throws(() => validateSpec({ ...spec, window:{ ...spec.window, ends } }), /spec_invalid:spec\.window/);
  assert.deepEqual(json('../specs/wave-spec.schema.json').required.sort(), Object.keys(spec).sort());

  const p = { proposal_id:'legibility:x', title:'t', why:'w', kind:'prepared', wall:'strategy', amount_usd:null, channel:null, objective_key:null, exact_payload:'words', payload_sha256:'0'.repeat(64), evidence:[], close_condition:{ event:'done', reference:null }, expires_at:null };
  const wire = (proposal, version = '1.1.0') => {
    const body = { schema_version:version, engine_id:'growth-legibility', product_slug:'legibility', run_id:'legibility:t', mode:'synthetic', observed_at:MONDAY, source:{ revision:'r', captured_at:MONDAY }, status:'ready', objectives:[], activity:[], proposals:[proposal], events:[], holds:[] };
    return () => validateEngineEnvelope({ ...body, payload_sha256:sha256(body) });
  };
  assert.doesNotThrow(wire({ ...p, stage:'plan', parent_proposal_id:null }));
  for (const [change, label, version] of [[{ stage:'plan' }, /unknown_fields/, '1.0.0'], [{}, /1_1_0_without_stage/], [{ stage:'launch' }, /proposal_stage/], [{ stage:'plan', wall:'none' }, /plan_wall/],
    [{ stage:'go_live', parent_proposal_id:'legibility:p' }, /go_live/], [{ stage:'go_live', wall:'send' }, /go_live/], [{ stage:'check_in' }, /check_in/], [{ stage:'check_in', parent_proposal_id:'legibility:x' }, /proposal_stage/]]) {
    assert.throws(wire({ ...p, ...change }, version), label);
    if (Object.keys(change).length) assert.ok(ccProposalRefusal({ ...p, ...change }, version ?? '1.1.0'), 'and Control Center refuses it too');
  }
  assert.throws(() => validateDecision({ proposal_id:'x', decision:'approved', decided_at:MONDAY, payload_sha256:null, stage:'launch' }), /decision_fields/);
});

test('a sent invitation closes its go-live with the time he sent it, and the check-in says what happened', async t => {
  const plan = await planned(t);
  const yes = decide(plan, 'approved', '2026-10-19T09:00:00Z');
  const { of } = await run(t, await serve(t, [yes]), TUESDAY);
  const go = decide(of('go_live')[0], 'approved', '2026-10-20T09:00:00Z', { carried_out:'draft' });
  const sent_at = '2026-10-20T10:00:00.000Z';
  const outcomes = { proposals:[{ proposal_id:go.proposal_id, drafted_at:'2026-10-20T09:00:00Z', sent_at }], coverage:['proposals', 'mail', 'meetings', 'upcoming_meetings'].map(source => ({ source, available:true, complete:true })) };
  const later = await run(t, await serve(t, [yes, go], { outcomes }), THURSDAY);
  assert.deepEqual(later.report.events.filter(e => e.event === 'invitation_sent'), [{ event:'invitation_sent', proposal_id:go.proposal_id, at:sent_at, evidence_url:null }]);
  assert.match(later.of('check_in')[0].exact_payload, /1 sent and 0 answered\. 0 calls booked and 0 held/);
  const blind = await run(t, await serve(t, [yes, go]), THURSDAY);
  assert.equal(blind.report.events.filter(e => e.event === 'invitation_sent').length, 0);
  assert.match(blind.of('check_in')[0].exact_payload, /What happened after each draft is not known/);
});

test('the run asks what he already decided before it reports: a plan he refused is left out, a failed read never holds it back', async t => {
  const found = extra => questions => questions.map(q => ({ ref:q.ref, status:'found', matches:[{ kind:'your_proposal', outcome:'declined', on:'2026-10-12', his_own:true, same:true, proposal_id:'legibility:plan:older', reason_code:'wrong_time', ...extra }] }));
  const env = await serve(t, [], { earlier:found({}) });
  const { report, summary, of } = await run(t, env);
  assert.equal(report.schema_version, '1.0.0', 'the version of what it still carries');
  assert.equal(of('plan').length, 0);
  assert.ok(report.activity.some(a => a.line.includes(`${PLAN}, which he already turned down on 2026-10-12`)));
  assert.deepEqual(summary.earlier, { left_out:2 }, 'the plan and the question of whether to start the campaign');
  assert.ok(env.log.some(x => x.route === '/earlier'));
  const later = await run(t, await serve(t, [], { earlier:found({ reason_code:'not_now' }) }));
  assert.equal(later.of('plan').length, 1);
  const down = await run(t, await serve(t, [], { earlier:503 }));
  assert.equal(down.of('plan').length, 1);
  assert.ok(down.report.activity.some(a => a.line.includes('could not be checked')));
});
