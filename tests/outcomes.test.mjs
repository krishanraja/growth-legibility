// What happened after a draft (src/lib/outcomes.mjs; GET-GOING, L6; FAILURES F75, F76). Synthetic only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate, privateFiles } from '../src/operate.mjs';
import { invitationId } from '../src/orchestrator.mjs';
import { validOutcomes } from '../src/lib/reader.mjs';
import { applyOutcomes, calibrationInput, invitationOutcomes, outcomesLine, readOutcomes, tallyOutcomes } from '../src/lib/outcomes.mjs';
import { DIRECTIVE, standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = () => json('../config/policy.json');
const fixture = () => { const s = json('../fixtures/snapshot.json'); s.candidates[0].draft.text = `Subject: 30-day free beta trial of Legibility for Synthetic Commerce Lab\n\n${s.candidates[0].draft.text}\n`; return s; };
const [C] = fixture().candidates;
const ID = invitationId({ candidate:C, candidate_id:C.id });
const CAPTURED = fixture().captured_at, AT = '2026-10-20T05:10:00Z';
const before = h => new Date(Date.parse(CAPTURED) - h * 3_600_000).toISOString();
const draft = (over = {}) => ({ id:'d1', job:'row_press', contact_id:'not-kept', show:'not-kept', proposal_id:ID, created_at:before(50), sent_at:before(48), replied_at:null, booked_at:null, opted_out_at:null, bounced_at:null, ...over });
const served = (drafts, cover = {}) => ({ records:{ drafts, network:['not-kept'] }, coverage:[{ source:'network', available:true, complete:true }, { source:'drafts', available:true, complete:true, ...cover }] });
const ACTIVE = { state:'active', reason:null };

async function run(t, options, activation = ACTIVE, at = AT) {
  const env = await standIn(t, { draftPress:true, priorOutreach:{ [C.contact.contact_id]:C.contact.prior_mindmake }, ...options });
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-outcomes-')), db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const out = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at, invocation:'local0outcomes',
    synthetic:true, revision:'f'.repeat(40), clock:() => at, activation, loadSnapshot:fixture });
  return { ...out, report:env.reports.get(out.summary.run_id), asked:env.log.filter(l => l.route === '/context').length };
}

test('only this engine own invitations and their times are kept, and a time that cannot be one is refused', () => {
  const rows = invitationOutcomes(served([draft({ replied_at:before(20) }), { ...draft(), proposal_id:'mindmake:pitch:1' }, { ...draft(), proposal_id:null }]), AT);
  assert.deepEqual(rows, [{ proposal_id:ID, sent_at:before(48), replied_at:before(20), booked_at:null, opted_out_at:null, bounced_at:null }]);
  for (const bad of [{ sent_at:'yesterday' }, { sent_at:'2027-01-01T00:00:00Z' }, { sent_at:null, replied_at:before(1) }, { replied_at:before(90) }]) assert.throws(() => invitationOutcomes(served([draft(bad)]), AT), /outcomes_invalid/);
  assert.throws(() => invitationOutcomes(served([draft(), draft()]), AT), /outcomes_invalid/);
  for (const c of [served([], { complete:false }), served([], { available:false }), served(null), { records:{ drafts:[] }, coverage:[] }, null]) assert.throws(() => invitationOutcomes(c, AT), /outcomes_incomplete/);
});

test('a booked call is never counted as a held one, and held stays unknown', () => {
  const rows = invitationOutcomes(served([draft({ replied_at:before(20), booked_at:before(10) })]), AT);
  assert.deepEqual(tallyOutcomes(rows), { drafts:1, sent:1, replied:1, booked:1, held:null });
  assert.match(outcomesLine(rows), /1 invitation drafted .* 1 sent, 1 answered and 1 call booked\. How many calls took place is not known/);
});

test('a held run never asks what happened after a draft, and neither does one it is not served to', async t => {
  for (const [options, activation] of [
    [{ context:served([draft()]) }, { state:'held', reason:'local_flag_held' }],
    [{ context:served([draft()]), capabilities:c => ({ ...c, activation:{ state:'held' } }) }, ACTIVE],
    [{ context:served([draft()]), directive:{ ...DIRECTIVE, activation:{ state:'held' } }, capabilities:c => ({ ...c, activation:{ state:'held' } }) }, ACTIVE],
    [{}, ACTIVE],
    [{ context:served([draft()]), capabilities:c => ({ ...c, features:{ ...c.features, context:false } }) }, ACTIVE],
  ]) {
    const { summary, asked, outcomes } = await run(t, options, activation);
    assert.equal(asked, 0);
    assert.equal(outcomes, null);
    assert.equal(summary.status, 'succeeded');
  }
});

test('a hold that arrives between the two reads stops the read of what happened', async () => {
  let asked = 0;
  const client = { capabilities:async () => ({ activation:'held', features:{ mail_outcomes:true } }), context:async () => { asked++; } };
  assert.deepEqual((await readOutcomes(client, { mayContinue:s => s === 'active', at:AT })).summary, { state:'unavailable', reason:'engine_held' });
  assert.equal(asked, 0);
  const off = { ...client, capabilities:async () => ({ activation:'active', features:{} }) };
  assert.equal((await readOutcomes(off, { mayContinue:() => true, at:AT })).summary.state, 'not_served');
  const gone = { capabilities:async () => { throw Object.assign(new Error('x'), { code:'receiver_transport_uncertain' }); } };
  let told; assert.equal((await readOutcomes(gone, { mayContinue:s => { told = s; }, at:AT })).summary.reason, 'receiver_transport_uncertain');
  assert.equal(told, null);
  const refused = Object.assign(new Error('x'), { code:'receiver_unauthorized' });
  await assert.rejects(readOutcomes({ capabilities:async () => { throw refused; } }, { mayContinue:() => true, at:AT }), /x/);
  await assert.rejects(readOutcomes({ capabilities:async () => ({ activation:'active', features:{ mail_outcomes:true } }), context:async () => { throw refused; } }, { mayContinue:() => true, at:AT }), /x/);
});

test('a reply, an opt-out and a bounce each stop anything more being prepared for that person', async t => {
  for (const [over, code] of [[{ replied_at:before(20) }, 'suppressed'], [{ opted_out_at:before(20) }, 'suppressed'], [{ bounced_at:before(47) }, 'suppressed']]) {
    const ran = await run(t, { context:served([draft(over)]) }), { summary, report, privateReport, asked } = ran;
    assert.deepEqual(privateFiles(ran).map(f => f[0]), [`${privateReport.run_id}.json`, `${summary.run_id}.outcomes.json`]);
    assert.deepEqual(privateFiles({ ...ran, privateReport:null, outcomes:null }), []);
    assert.equal(asked, 1);
    assert.equal(summary.outcomes.state, 'read');
    assert.equal(report.proposals.filter(p => p.wall === 'send').length, 0);
    assert.ok(privateReport.holds.some(h => h.code === code));
    assert.ok(report.activity.some(a => /1 invitation drafted/.test(a.line)));
  }
});

test('a send moves the last note on, and one made after the snapshot waits for the next one', () => {
  const rows = [{ proposal_id:ID, sent_at:before(48), replied_at:null, booked_at:null, opted_out_at:null, bounced_at:null }];
  const raw = fixture(), out = applyOutcomes(raw, rows);
  assert.equal(out.candidates[0].contact.last_sent_at, before(48));
  assert.equal(raw.candidates[0].contact.last_sent_at, C.contact.last_sent_at, 'the input is not changed');
  assert.equal(applyOutcomes(raw, [{ ...rows[0], sent_at:before(-1) }]).candidates[0].contact.status, 'unknown');
  assert.deepEqual(applyOutcomes(raw, []), raw);
  assert.deepEqual(applyOutcomes({ candidates:[null] }, rows), { candidates:[null] }, 'a broken snapshot is left for capture to refuse');
});

test('served and unreadable, everyone already written to holds and nothing is guessed', async t => {
  for (const context of [500, 404, 429, served([draft()], { complete:false }), 'not a context']) {
    const { summary, outcomes } = await run(t, { context });
    assert.equal(summary.status, 'succeeded');
    assert.equal(summary.outcomes.state, 'unavailable');
    assert.equal(outcomes, null);
  }
  const written = fixture(); written.candidates[0].contact.last_sent_at = before(400);
  assert.equal(applyOutcomes(written, null).candidates[0].contact.status, 'unknown');
  assert.equal(applyOutcomes(fixture(), null).candidates[0].contact.status, 'clear', 'a first note is not a follow-up');
});

test('the calibration input is the shape the reader takes, with the first trusted read when the account is known', () => {
  const rows = invitationOutcomes(served([draft({ replied_at:before(20) })]), AT), snapshot = fixture();
  snapshot.candidates[0].account_id = 'acct-1';
  const reads = [{ account_id:'acct-1', occurred_at:before(5) }, { account_id:'acct-1', occurred_at:before(9) }, { account_id:'other', occurred_at:before(30) }];
  const input = validOutcomes(calibrationInput(snapshot, rows, { at:AT, reads }));
  assert.deepEqual(input.outcomes, [{ id:C.id, sent_at:before(48), replied_at:before(20), first_read_at:before(9) }]);
  snapshot.candidates[0].account_id = null;
  assert.equal(calibrationInput(snapshot, rows, { at:AT, reads }).outcomes[0].first_read_at, null);
  assert.deepEqual(calibrationInput(snapshot, [], { at:AT }).outcomes, []);
});
