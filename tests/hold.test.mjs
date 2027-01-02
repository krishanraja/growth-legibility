// The held activation state (Ruling, Krish, 2026-10-29): not ready means held. Held by this repository's own flag or by
// Control Center, a run measures inside the walls, proposes nothing, puts no ask on his list and reports exactly one hold
// naming what readiness needs. Offline: every receiver is the loopback stand-in (tests/standin.mjs). Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HOLD_REASON, heldBy, heldReport, readActivation, readinessNeeds } from '../src/lib/hold.mjs';
import { buildReport, engineReport, protocolRunId } from '../src/orchestrator.mjs';
import { validateEngineReport } from '../src/guards/wire.mjs';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter, deliver } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { sourceReviewHold } from '../src/lib/review-due.mjs';
import { standIn, schemaErrors, REPORT_SCHEMA, DIRECTIVE } from './standin.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = () => json('../config/policy.json');
const AT = '2026-10-18T12:00:00Z';
const ACTIVE = Object.freeze({ state:'active', reason:null });
const HELD = Object.freeze({ state:'held', reason:'local_flag_held' });
// Control Center's held rule, word for word (HELD_RULE in its src/lib/growthEngines.ts).
const HELD_RULE = 'Krish has held this engine until it is ready. Propose nothing and ask him nothing. Report one hold that names what stops you being ready and what would clear it.';
const ccHeld = cap => ({ ...cap, activation:{ state:'held', activated_on:'2026-10-18' } });

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-hold-'));
  t.after(() => { try { rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); } catch {} });
  return dir;
}
async function run(t, env, extra = {}) {
  const db = new Outbox(join(tempDir(t), 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} });
  const result = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at:AT,
    invocation:'local0hold', synthetic:true, revision:'f'.repeat(40), clock:() => AT, loadSnapshot:() => json('../fixtures/snapshot.json'), ...extra });
  return { ...result, stored:env.reports.get(result.summary.run_id) };
}
function assertHeld(report) {
  assert.deepEqual(schemaErrors(report, REPORT_SCHEMA), []);
  assert.doesNotThrow(() => validateEngineReport(report));
  assert.equal(report.status, 'held');
  assert.deepEqual(report.proposals, [], 'no ask reaches his list');
  assert.deepEqual(report.holds.map(h => h.reason), [HOLD_REASON], 'exactly one hold');
  assert.match(report.holds[0].detail, /Ruling, Krish, 2026-10-29/);
  assert.match(report.holds[0].detail, /Ready needs: /);
  assert.ok(!report.activity.some(a => /^Prepared \d+ named invitation|^Recommended constraint:/.test(a.line)), 'no activity line describes an ask');
}

test('the local flag reads held unless a readable file says active, and the repository ships released in his words', t => {
  const dir = tempDir(t);
  const at = (name, body) => { const p = join(dir, name); if (body !== undefined) writeFileSync(p, body); return readActivation(p); };
  assert.deepEqual(at('missing.json'), { state:'held', reason:'local_flag_unreadable' });
  assert.deepEqual(at('broken.json', '{'), { state:'held', reason:'local_flag_unreadable' });
  assert.deepEqual(at('other.json', '{"state":"paused"}'), { state:'held', reason:'local_flag_unknown' });
  assert.deepEqual(at('held.json', '{"state":"held"}'), { state:'held', reason:'local_flag_held' });
  assert.deepEqual(at('active.json', '{"state":"active"}'), { state:'active', reason:null });
  assert.equal(readActivation(new URL('../config/activation.json', import.meta.url)).state, 'active', 'released by Krish on 2027-01-01');
  assert.match(json('../config/activation.json').ruling, /^Ruling \(Krish, 2027-01-01\): "Release both engines"/);
});

test("either switch holds: the local flag, Control Center's activation state, or its held rule in the directive", () => {
  assert.deepEqual(heldBy({ local:ACTIVE, activation:'active', directive:DIRECTIVE }), []);
  assert.deepEqual(heldBy({ local:HELD, activation:'active', directive:DIRECTIVE }), ['krish_local']);
  assert.deepEqual(heldBy({ local:ACTIVE, activation:'held' }), ['control_center']);
  assert.deepEqual(heldBy({ local:ACTIVE, activation:null, directive:{ ...DIRECTIVE, next_action:{ ...DIRECTIVE.next_action, instruction:HELD_RULE } } }), ['control_center']);
  assert.deepEqual(heldBy({ local:HELD, activation:'held' }), ['krish_local', 'control_center']);
  assert.deepEqual(heldBy(), ['krish_local', 'control_center'], 'neither state is confirmed');
});

test('a held report keeps what was measured, drops every proposal and names what readiness needs', () => {
  const r = buildReport(json('../fixtures/snapshot.json'), policy(), AT, 'a'.repeat(64));
  const live = engineReport(r, { runId:protocolRunId('run', r.observed_at, r.run_id.slice(3, 19)), directive:DIRECTIVE });
  assert.ok(live.proposals.length > 0);
  const held = heldReport(live, { by:['krish_local'], policy:policy() });
  assertHeld(held);
  assert.deepEqual(held.objectives, live.objectives, 'measurement is untouched');
  assert.equal(held.schema_version, '1.0.0');
  assert.deepEqual(readinessNeeds(live, policy()), [...new Set(live.holds.map(h => h.reason)), 'campaign_clock_not_activated']);
  for (const need of readinessNeeds(live, policy())) assert.ok(held.holds[0].detail.includes(need), need);
  assert.match(held.holds[0].detail, /config\/activation\.json/);
  assert.match(heldReport(live, { by:['control_center'], policy:policy() }).holds[0].detail, /Growth > Engines/);
});

test('held by the local flag, a run with a full snapshot proposes nothing, reads no Mindmake record and reports one hold', async t => {
  const env = await standIn(t, { priorOutreach:{} });
  const { summary, stored } = await run(t, env, { activation:HELD });
  assert.equal(summary.status, 'succeeded');
  assert.deepEqual(summary.activation, { state:'held', by:['krish_local'], local:'held', control_center:'active' });
  assertHeld(stored);
  assert.deepEqual(env.priorOutreachReads, [], 'nothing is prepared, so no one is looked up');
  assert.equal(summary.prior_outreach, undefined);
  assert.equal(summary.report.proposals, 0);
  assert.deepEqual(summary.report.holds, [HOLD_REASON]);
});

test('held by Control Center, by its activation state or by its held rule, an active local flag still holds', async t => {
  const byState = await run(t, await standIn(t, { capabilities:ccHeld }), { activation:ACTIVE });
  assert.deepEqual(byState.summary.activation.by, ['control_center']);
  assertHeld(byState.stored);
  assert.match(byState.stored.holds[0].detail, /Growth > Engines in Control Center\./);

  const byRule = await run(t, await standIn(t, { directive:{ ...DIRECTIVE, next_action:{ proposal_id:null, instruction:HELD_RULE, why:'Krish held it: it is not ready yet.', close_condition:null } } }), { activation:ACTIVE });
  assert.deepEqual(byRule.summary.activation.by, ['control_center']);
  assertHeld(byRule.stored);
});

test('held with no snapshot, the one hold names the missing source; released in both places, the run proposes as before', async t => {
  const empty = await run(t, await standIn(t), { activation:HELD, loadSnapshot:null });
  assertHeld(empty.stored);
  assert.match(empty.stored.holds[0].detail, /source_snapshot_missing/);

  const released = await run(t, await standIn(t), { activation:ACTIVE });
  assert.equal(released.summary.activation.state, 'active');
  assert.ok(released.stored.proposals.length > 0);
  assert.ok(!released.stored.holds.some(h => h.reason === HOLD_REASON));
});

test('held, a Mindmake record the snapshot brought is never trusted: the hold names it unknown and prepares no more than an active run', async t => {
  const snap = json('../fixtures/snapshot.json');
  assert.ok(snap.candidates.some(c => c.contact?.prior_mindmake), 'the fixture carries a record of its own');
  const held = await run(t, await standIn(t, { priorOutreach:{} }), { activation:HELD });
  const active = await run(t, await standIn(t, { priorOutreach:{} }), { activation:ACTIVE });
  assert.ok(active.stored.holds.some(h => h.reason === 'mindmake_history_unknown'), 'active, an empty answer holds as unknown');
  assert.match(held.stored.holds[0].detail, /mindmake_history_unknown/, 'held, the one hold names it among what readiness needs');
  for (const reason of new Set(active.stored.holds.map(h => h.reason))) assert.ok(held.stored.holds[0].detail.includes(reason), reason);
  assert.ok(held.privateReport.actions.length <= active.privateReport.actions.length, 'held prepares nothing an active run would not');
});

function outboxWith(t, envelope) {
  const db = new Outbox(join(tempDir(t), 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} });
  db.put(envelope);
  return db;
}
function syntheticEnvelope() {
  const r = buildReport(json('../fixtures/snapshot.json'), policy(), AT, 'a'.repeat(64));
  return engineReport(r, { runId:protocolRunId('run', r.observed_at, r.run_id.slice(3, 19)), directive:DIRECTIVE });
}

test('deliver by hand refuses a row with proposals while either switch holds, and still sends a held report', async t => {
  const live = syntheticEnvelope();
  assert.ok(live.proposals.length > 0);

  const local = await standIn(t);
  await assert.rejects(deliver(outboxWith(t, live), live.run_id, { client:controlCenter({ token:local.token, base:local.base, testMode:true }), activation:HELD }), { code:'engine_held_proposals_refused' });
  await assert.rejects(deliver(outboxWith(t, live), live.run_id, { client:controlCenter({ token:local.token, base:local.base, testMode:true }), activation:{ state:'held', reason:'local_flag_unreadable' } }), { code:'engine_held_proposals_refused' });
  assert.equal(local.reports.size, 0, 'nothing reached his list');

  const cc = await standIn(t, { capabilities:ccHeld });
  await assert.rejects(deliver(outboxWith(t, live), live.run_id, { client:controlCenter({ token:cc.token, base:cc.base, testMode:true }), activation:ACTIVE }), { code:'engine_held_proposals_refused' });
  assert.equal(cc.reports.size, 0, 'nothing reached his list');

  const held = heldReport(live, { by:['krish_local'], policy:policy() });
  const ok = await standIn(t);
  await deliver(outboxWith(t, held), held.run_id, { client:controlCenter({ token:ok.token, base:ok.base, testMode:true }), activation:HELD });
  assertHeld(ok.reports.get(held.run_id));
});

test('the run command keeps only a held envelope in its outbox while the flag holds, and what it prepared once released', t => {
  // The command reads the flag beside its own code. The held case answers that one file with a held flag, in the child only.
  const shim = join(tempDir(t), 'held.mjs');
  writeFileSync(shim, `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
    const read = fs.readFileSync;
    fs.readFileSync = (path, ...rest) => /config[\\\\/]activation\\.json$/.test(String(path)) ? '{"state":"held"}' : read(path, ...rest);
    syncBuiltinESMExports();`);
  const ran = (...flags) => {
    const out = join(ROOT, 'runtime', `test-hold-${process.pid}-${Date.now()}-${flags.length}`);
    t.after(() => { try { rmSync(out, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); } catch {} });
    const res = spawnSync(process.execPath, [...flags, 'src/cli.mjs', 'run', '--snapshot', 'fixtures/snapshot.json', '--at', AT, '--out', out], { cwd:ROOT, encoding:'utf8' });
    assert.equal(res.status, 0, res.stderr);
    const file = readdirSync(out).find(f => f.endsWith('.envelope.json'));
    assert.ok(file, 'an envelope was written');
    return { out, envelope:JSON.parse(readFileSync(join(out, file), 'utf8')) };
  };
  const released = ran().envelope;
  assert.ok(released.proposals.length > 0, 'released, its asks are kept');
  assert.ok(!released.holds.some(h => h.reason === HOLD_REASON));
  const { out, envelope } = ran('--import', pathToFileURL(shim).href);
  assertHeld(envelope);
  assert.match(envelope.holds[0].detail, /mindmake_history_unknown/);
  const db = new Outbox(join(out, 'outbox.sqlite'));
  try { assert.equal(JSON.parse(db.get(envelope.run_id).payload).proposals.length, 0, 'the outbox row carries no proposal'); } finally { db.close(); }
});

// The source review's dated guard (src/lib/review-due.mjs; docs/FAILURES.md F49): from the review-by date every report carries
// one plain hold that the review is due and not merged, held or not; it never counts usage, and it clears with the review.
test('the source review hold is quiet before the review-by date, then names the review until the lock and the lock after it', () => {
  const DUE = '2026-11-26T00:00:00Z';
  assert.equal(sourceReviewHold(DUE, Date.parse('2026-11-18T23:59:59Z')), null, 'more than a week away: quiet');
  const soon = sourceReviewHold(DUE, Date.parse('2026-11-19T00:00:00Z'));
  assert.equal(soon.reason, 'source_review_due_soon');
  assert.match(soon.detail, /7 days away \(2026-11-26\): review the source register by 2026-11-19.*not merged yet/);
  assert.equal(sourceReviewHold(DUE, Date.parse('2026-11-26T00:00:00Z')).reason, 'source_review_due');
  assert.throws(() => sourceReviewHold('soon', Date.now()), /source_review_clock_invalid/);
});

test('from the review-by date the runner reports the review hold: held, inside the one hold; active, beside the others, never twice', async t => {
  const at = iso => ({ at:iso, clock:() => iso });
  const quiet = await run(t, await standIn(t), { activation:HELD, ...at('2027-01-13T12:00:00Z') });
  assert.equal(quiet.summary.source_review, 'current');
  assert.match(quiet.summary.protocol_copy, /^Protocol copy: /, 'every run says how the protocol copy stands');
  assert.doesNotMatch(quiet.stored.holds[0].detail, /source_review/);

  const held = await run(t, await standIn(t), { activation:HELD, ...at('2027-01-19T12:00:00Z') });
  assertHeld(held.stored);
  assert.equal(held.summary.source_review, 'source_review_due_soon');
  assert.match(held.stored.holds[0].detail, /source_review_due_soon/);
  assert.ok(held.stored.activity.some(a => /review the source register by 2027-01-18/.test(a.line)));

  const active = await run(t, await standIn(t), { activation:ACTIVE, ...at('2027-01-19T12:00:00Z') });
  assert.equal(active.stored.holds.filter(h => h.reason === 'source_review_due_soon').length, 1);
  const locked = await run(t, await standIn(t), { activation:ACTIVE, ...at('2027-01-26T12:00:00Z') });
  assert.equal(locked.stored.holds.filter(h => h.reason === 'source_review_due').length, 1, 'the lock already holds: not added twice');
});

test('only two explicit active states permit proposals, including after a stale outbox is reopened', async t => {
  const live = syntheticEnvelope();
  for (const activation of [null, undefined, 'unknown', 'paused', 'inactive', 'ACTIVE', {}, ['active']]) {
    assert.deepEqual(heldBy({ local:ACTIVE, activation }), ['control_center']);
    const env = await standIn(t, { capabilities:c => ({ ...c, activation:{ state:activation } }) });
    const db = outboxWith(t, live);
    await assert.rejects(deliver(db, live.run_id, { ...env, activation:ACTIVE }), { code:'engine_held_proposals_refused' });
    assert.equal(db.get(live.run_id).attempts, 0);
    assert.equal(env.posts(), 0);
    assert.ok(!env.log.some(l => l.route.startsWith('/reports')));
  }
  const env = await standIn(t);
  await assert.rejects(deliver(outboxWith(t, live), live.run_id, { client:controlCenter(env) }), { code:'engine_held_proposals_refused' });
  assert.equal(env.log.length, 0);
});

test('unconfirmed receiver state keeps measurement local and stops contact reads, proposals and delivery', async t => {
  for (const activation of [null, 'paused', 'inactive', 'do-not-log-this-state']) {
    const env = await standIn(t, { priorOutreach:{}, capabilities:c => ({ ...c, activation:{ state:activation } }) });
    const { summary, stored, privateReport } = await run(t, env, { activation:ACTIVE });
    assert.equal(summary.activation.state, 'held');
    assert.ok(!JSON.stringify(summary).includes('do-not-log-this-state'));
    assert.equal(summary.report.proposals, 0);
    assert.deepEqual(summary.report.holds, [HOLD_REASON]);
    assert.equal(summary.status, 'failed');
    assert.equal(summary.journal, 'closed');
    assert.equal(summary.phase, 'report');
    assert.ok(privateReport.scorecard);
    assert.equal(stored, undefined);
    assert.deepEqual(env.priorOutreachReads, []);
    assert.equal(env.posts(), 0);
  }
});

test('a hold arriving during readback wins before a reservation, locally or at Control Center', async t => {
  for (const who of ['local','control_center']) {
    const live = syntheticEnvelope(), db = outboxWith(t, live);
    let active = true;
    const client = {
      local:true, capabilities:async () => ({ activation:!active && who === 'control_center' ? 'held' : 'active' }),
      readReport:async () => { active = false; return null; }, directive:async () => ({ directive:DIRECTIVE }),
      postReport:async () => assert.fail('no write'),
    };
    const activation = () => !active && who === 'local' ? HELD : ACTIVE;
    await assert.rejects(deliver(db, live.run_id, { client, activation }), { code:'engine_held_proposals_refused' });
    assert.equal(active, false);
    assert.equal(db.get(live.run_id).attempts, 0);
  }
});

test('a lost activation read stops this cycle even if the next read recovers', async t => {
  let reads = 0;
  const env = await standIn(t, { priorOutreach:{}, capabilities:c => ++reads === 1 ? { ...c, activation:null } : c });
  const initial = await run(t, env, { activation:ACTIVE });
  assertHeld(initial.stored);
  assert.equal(initial.summary.status, 'succeeded');
  assert.equal(env.priorOutreachReads.length, 0);
  assert.ok(initial.stored.holds[0].detail.includes('activation_unconfirmed'));
  const later = await run(t, env, { activation:ACTIVE, invocation:'later0hold' });
  assert.equal(later.summary.activation.state, 'active');
  assert.equal(later.summary.status, 'succeeded');
});

test('a hold during the contact check sticks after capabilities recover', async t => {
  let calls = 0;
  const env = await standIn(t, { priorOutreach:{}, capabilities:cap => ++calls === 2 ? ccHeld(cap) : cap });
  const res = await run(t, env, { activation:ACTIVE });
  assertHeld(res.stored);
  assert.equal(res.summary.prior_outreach.reason, 'engine_held');
  assert.equal(env.priorOutreachReads.length, 0);
  assert.deepEqual(res.summary.activation.by, ['control_center']);
});

test('a held or unavailable current directive stops a previously prepared row without a reservation', async t => {
  for (const how of [{ directive:{ ...DIRECTIVE, next_action:{ ...DIRECTIVE.next_action, instruction:HELD_RULE } } }, { directiveStatus:503 }]) {
    const live = syntheticEnvelope(), db = outboxWith(t, live), env = await standIn(t, how);
    await assert.rejects(deliver(db, live.run_id, env), /engine_held_proposals_refused|directive_unavailable/);
    assert.equal(db.get(live.run_id).attempts, 0);
    assert.equal(env.posts(), 0);
  }
});

test('an omitted local switch cannot prepare proposals even on an active receiver', async t => {
  const env = await standIn(t, { priorOutreach:{} });
  const res = await run(t, env);
  assertHeld(res.stored);
  assert.equal(env.priorOutreachReads.length, 0);
});

test('the actual receiver client projects only the bundle version and digest', async t => {
  const local = json('../docs/control-center/bundle.json');
  const capWith = protocol_bundle => ({ capabilities:cap => ({ ...cap, protocol_bundle }) });
  const ok = await standIn(t, capWith({ ...local, extra:'discard' }));
  assert.deepEqual((await controlCenter(ok).capabilities()).protocol_bundle, { version:local.version, bundle_sha256:local.bundle_sha256 });
  const { summary } = await run(t, ok, { activation:HELD });
  assert.match(summary.protocol_copy, /^Protocol copy: current/);
  for (const bundle of [{ ...local, version:'discard' }, { ...local, bundle_sha256:['a'.repeat(64)] }]) {
    const env = await standIn(t, capWith(bundle));
    assert.equal((await controlCenter(env).capabilities()).protocol_bundle, undefined);
  }
});

test('a failed local reader and a late stop are visible without posting or charging the outbox', async t => {
  assert.deepEqual(heldBy({ local:() => { throw Error('unreadable'); }, activation:'active' }), ['krish_local']);
  const env = await standIn(t);
  const client = controlCenter(env);
  let released = true;
  const { summary, stored } = await run(t, env, {
    activation:() => released ? ACTIVE : HELD,
    client:{ ...client, readReport:async id => { released = false; return client.readReport(id); } },
  });
  assert.equal(summary.status, 'failed');
  assert.ok(summary.report.proposals > 0, 'prepared before the hold');
  assert.equal(summary.report.delivery, 'stopped_before_post');
  assert.equal(summary.report.readback, undefined);
  assert.equal(summary.journal, 'closed');
  assert.equal(stored, undefined);
  assert.equal(env.posts(), 0);
});

test('an unknown receiver during reconciliation stops even the measurement-only envelope', async t => {
  const report = heldReport(syntheticEnvelope(), { by:['krish_local'], policy:policy() });
  const db = outboxWith(t, report);
  let calls = 0;
  const env = await standIn(t, { capabilities:cap => ++calls === 1 ? ccHeld(cap) : { ...cap, activation:{} } });
  await assert.rejects(deliver(db, report.run_id, { ...env, activation:HELD }), { code:'receiver_activation_unconfirmed' });
  assert.equal(db.get(report.run_id).attempts, 0);
  assert.equal(env.posts(), 0);
  const recovered = await standIn(t, { capabilities:ccHeld });
  await deliver(db, report.run_id, { ...recovered, activation:HELD });
  assertHeld(recovered.reports.get(report.run_id));
  assert.equal(db.get(report.run_id).attempts, 1);
});

test('a failed preflight read is distinguishable from a lost POST response', async t => {
  for (const code of ['directive_invalid', 'receiver_transport_uncertain']) {
    const env = await standIn(t);
    const client = controlCenter(env);
    let calls = 0;
    const res = await run(t, env, {
      activation:ACTIVE,
      client:{ ...client, directive:async () => {
        if (++calls === 1) return client.directive();
        throw Object.assign(Error('unreadable'), { code });
      } },
    });
    assert.equal(res.summary.report.delivery, 'stopped_before_post');
    assert.equal(res.summary.status, 'failed');
    assert.equal(res.summary.error_code, code);
    assert.equal(env.posts(), 0);
  }
  const dropped = await standIn(t, { dropAfterPersist:true });
  const res = await run(t, dropped, { activation:ACTIVE });
  assert.equal(res.summary.status, 'unknown');
  assert.equal(res.summary.report.delivery, undefined);
  assert.equal(dropped.posts(), 1);
});

test('a broken SQLite error write cannot turn a lost POST response into an unsent report', async t => {
  const env = await standIn(t, { dropAfterPersist:true });
  const db = new Outbox(join(tempDir(t), 'post.sqlite'));
  t.after(() => db.close());
  db.error = () => { throw Error('private journal failure'); };
  const { summary } = await run(t, env, { activation:ACTIVE, outbox:db });
  assert.equal(summary.status, 'unknown');
  assert.equal(summary.error_code, 'receiver_transport_uncertain');
  assert.equal(summary.report.delivery, 'reconcile_outbox');
  assert.doesNotMatch(JSON.stringify(summary), /private journal failure/);
  assert.equal(db.get(summary.run_id).status, 'uncertain');
  assert.ok(db.get(summary.run_id).lease_until > 0);
  const receipt = await deliver(db, summary.run_id, env);
  assert.equal(receipt.replayed, true);
  assert.equal(db.get(summary.run_id).status, 'delivered');
  assert.equal(db.get(summary.run_id).attempts, 1);
  assert.equal(env.posts(), 1);
});
