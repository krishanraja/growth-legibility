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
// As Control Center answers it today: his mailbox is not followed for this engine, so sent and replied are null and `mail` says so.
const draft = (over = {}) => ({ proposal_id:ID, contact_id:'not-kept', payload_sha256:'not-kept', drafted_at:before(50), sent_at:null, replied_at:null, meeting_booked_for:null, meeting_held_at:null, meeting_good:null, ...over });
const line = (source, over = {}) => ({ source, available:true, complete:true, rows:1, observed_at:AT, reason:null, ...over });
const served = (proposals, over = {}) => ({ observed_at:AT, since:before(2000), proposals, coverage:['proposals', 'meetings', 'upcoming_meetings', 'mail'].map(k => line(k, over[k] ?? (k === 'mail' ? { available:false, complete:false, reason:'drafts_in_his_box_are_not_followed_yet' } : {}))) });
const followed = { mail:{} };
const KNOWN = { mail:true, booked:true, held:true }, NOW = { ...KNOWN, mail:false };
const ACTIVE = { state:'active', reason:null };

async function run(t, options, activation = ACTIVE, at = AT) {
  const env = await standIn(t, { draftPress:true, priorOutreach:{ [C.contact.contact_id]:C.contact.prior_mindmake }, ...options });
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-outcomes-')), db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const out = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at, invocation:'local0outcomes',
    synthetic:true, revision:'f'.repeat(40), clock:() => at, activation, loadSnapshot:fixture });
  return { ...out, report:env.reports.get(out.summary.run_id), asked:env.log.filter(l => l.route === '/outcomes').length };
}

test('only this engine own invitations and their times are kept, and a time that cannot be one is refused', () => {
  const { rows, known } = invitationOutcomes(served([draft({ meeting_booked_for:'2027-01-05T10:00:00Z' }), { ...draft(), proposal_id:'mindmake:pitch:1' }, { ...draft(), proposal_id:null }]), AT);
  assert.deepEqual(rows, [{ proposal_id:ID, drafted_at:before(50), sent_at:null, replied_at:null, meeting_held_at:null, meeting_booked_for:'2027-01-05T10:00:00.000Z' }]);
  assert.deepEqual(known, NOW);
  assert.deepEqual(invitationOutcomes(served([], { ...followed, meetings:{ complete:false }, upcoming_meetings:{ available:false } }), AT).known, { mail:true, booked:false, held:false });
  for (const bad of [{ drafted_at:null }, { sent_at:'yesterday' }, { sent_at:'2027-01-01T00:00:00Z' }, { replied_at:before(1) }, { sent_at:before(60) }, { sent_at:before(20), replied_at:before(30) }, { meeting_held_at:before(60) }, { meeting_held_at:'2027-01-01T00:00:00Z' }, { meeting_booked_for:'soon' }])
    assert.throws(() => invitationOutcomes(served([draft(bad)]), AT), /outcomes_invalid/, JSON.stringify(bad));
  assert.throws(() => invitationOutcomes(served([draft(), draft()]), AT), /outcomes_invalid/);
  for (const c of [served([], { proposals:{ complete:false } }), served([], { proposals:{ available:false } }), served(null), { proposals:[], coverage:[] }, null]) assert.throws(() => invitationOutcomes(c, AT), /outcomes_incomplete/);
});

test('a booked call is never counted as a held one, and what was not read is said as not known', () => {
  const booked = invitationOutcomes(served([draft({ meeting_booked_for:'2027-01-05T10:00:00Z' })]), AT);
  assert.deepEqual(tallyOutcomes(booked.rows, booked.known), { drafts:1, sent:null, replied:null, booked:1, held:0 });
  assert.match(outcomesLine(booked.rows, booked.known), /^1 invitation drafted .* is not known yet: .* 1 call booked and 0 held, from his calendar\.$/);
  const sent = invitationOutcomes(served([draft({ sent_at:before(48), replied_at:before(20), meeting_held_at:before(5) })], followed), AT);
  assert.deepEqual(tallyOutcomes(sent.rows, sent.known), { drafts:1, sent:1, replied:1, booked:0, held:1 });
  assert.match(outcomesLine(sent.rows, sent.known), /1 sent and 1 answered\. 0 calls booked and 1 held/);
  assert.match(outcomesLine(sent.rows, { ...KNOWN, held:false }), /could not be read whole/);
});

test('a held run never asks what happened after a draft, and neither does one it is not served to', async t => {
  for (const [options, activation] of [
    [{ outcomes:served([draft()]) }, { state:'held', reason:'local_flag_held' }],
    [{ outcomes:served([draft()]), capabilities:c => ({ ...c, activation:{ state:'held' } }) }, ACTIVE],
    [{ outcomes:served([draft()]), directive:{ ...DIRECTIVE, activation:{ state:'held' } }, capabilities:c => ({ ...c, activation:{ state:'held' } }) }, ACTIVE],
    [{}, ACTIVE],
    [{ outcomes:served([draft()]), capabilities:c => ({ ...c, features:{ ...c.features, proposal_outcomes:false } }) }, ACTIVE],
  ]) {
    const { summary, asked, outcomes } = await run(t, options, activation);
    assert.equal(asked, 0);
    assert.equal(outcomes, null);
    assert.equal(summary.status, 'succeeded');
  }
});

test('a hold that arrives between the two reads stops the read of what happened', async () => {
  let asked = 0;
  const client = { capabilities:async () => ({ activation:'held', features:{ proposal_outcomes:true } }), outcomes:async () => { asked++; } };
  assert.deepEqual((await readOutcomes(client, { mayContinue:s => s === 'active', at:AT })).summary, { state:'unavailable', reason:'engine_held' });
  assert.equal(asked, 0);
  const off = { ...client, capabilities:async () => ({ activation:'active', features:{} }) };
  assert.equal((await readOutcomes(off, { mayContinue:() => true, at:AT })).summary.state, 'not_served');
  const gone = { capabilities:async () => { throw Object.assign(new Error('x'), { code:'receiver_transport_uncertain' }); } };
  let told; assert.equal((await readOutcomes(gone, { mayContinue:s => { told = s; }, at:AT })).summary.reason, 'receiver_transport_uncertain');
  assert.equal(told, null);
  const refused = Object.assign(new Error('x'), { code:'receiver_unauthorized' });
  await assert.rejects(readOutcomes({ capabilities:async () => { throw refused; } }, { mayContinue:() => true, at:AT }), /x/);
  await assert.rejects(readOutcomes({ capabilities:async () => ({ activation:'active', features:{ proposal_outcomes:true } }), outcomes:async () => { throw refused; } }, { mayContinue:() => true, at:AT }), /x/);
});

test('a reply, a call booked and a call held each stop anything more being prepared for that person', async t => {
  for (const [over, cover] of [[{ sent_at:before(48), replied_at:before(20) }, followed], [{ meeting_booked_for:'2027-01-05T10:00:00Z' }, {}], [{ meeting_held_at:before(5) }, {}]]) {
    const ran = await run(t, { outcomes:served([draft(over)], cover) }), { summary, report, privateReport, asked } = ran;
    assert.deepEqual(privateFiles(ran).map(f => f[0]), [`${privateReport.run_id}.json`, ...(over.sent_at ? [`${summary.run_id}.outcomes.json`] : [])]);
    assert.deepEqual(privateFiles({ ...ran, privateReport:null, outcomes:null }), []);
    assert.equal(asked, 1);
    assert.equal(summary.outcomes.state, 'read');
    assert.equal(report.proposals.filter(p => p.wall === 'send').length, 0);
    assert.ok(privateReport.holds.some(h => h.code === 'suppressed'));
    assert.ok(report.activity.some(a => /1 invitation drafted/.test(a.line)));
    assert.ok(!JSON.stringify([summary, report]).includes('not-kept'), 'no person and no digest leaves the read');
  }
});

test('a draft whose sending is not known holds the person, unless the app records a send since it', async t => {
  const { summary, report } = await run(t, { outcomes:served([draft()]) });
  assert.deepEqual([summary.outcomes.state, summary.outcomes.sent, summary.outcomes.replied], ['read', null, null]);
  assert.equal(report.proposals.filter(p => p.wall === 'send').length, 0);
  const { rows } = invitationOutcomes(served([draft()]), AT), status = (last, now = 'clear') => {
    const s = fixture(); Object.assign(s.candidates[0].contact, { last_sent_at:last, status:now });
    return applyOutcomes(s, rows).candidates[0].contact.status;
  };
  assert.equal(status(null), 'unknown');
  assert.equal(status(before(400)), 'unknown', 'a send before this draft says nothing about it');
  assert.equal(status(before(48)), 'clear');
  assert.equal(status(null, 'opt_out'), 'opt_out', 'a stronger reason stays');
});

test('a send moves the last note on, and one made after the snapshot waits for the next one', () => {
  const rows = [{ proposal_id:ID, drafted_at:before(50), sent_at:before(48), replied_at:null, meeting_booked_for:null, meeting_held_at:null }];
  const raw = fixture(), out = applyOutcomes(raw, rows);
  assert.equal(out.candidates[0].contact.last_sent_at, before(48));
  assert.equal(raw.candidates[0].contact.last_sent_at, C.contact.last_sent_at, 'the input is not changed');
  assert.equal(applyOutcomes(raw, [{ ...rows[0], sent_at:before(-1) }]).candidates[0].contact.status, 'unknown');
  assert.deepEqual(applyOutcomes(raw, []), raw);
  assert.deepEqual(applyOutcomes({ candidates:[null] }, rows), { candidates:[null] }, 'a broken snapshot is left for capture to refuse');
});

test('served and unreadable, everyone already written to holds and nothing is guessed', async t => {
  for (const outcomes of [500, 404, 429, served([draft()], { proposals:{ complete:false } }), 'not an answer']) {
    const ran = await run(t, { outcomes });
    assert.equal(ran.summary.status, 'succeeded');
    assert.equal(ran.summary.outcomes.state, 'unavailable');
    assert.equal(ran.outcomes, null);
  }
  const written = fixture(); written.candidates[0].contact.last_sent_at = before(400);
  assert.equal(applyOutcomes(written, null).candidates[0].contact.status, 'unknown');
  assert.equal(applyOutcomes(fixture(), null).candidates[0].contact.status, 'clear', 'a first note is not a follow-up');
});

test('the calibration input is the shape the reader takes, and a draft whose sending is unknown is never scored', () => {
  const { rows } = invitationOutcomes(served([draft({ sent_at:before(48), replied_at:before(20) })], followed), AT), snapshot = fixture();
  snapshot.candidates[0].account_id = 'acct-1';
  const reads = [{ account_id:'acct-1', at:before(5) }, { account_id:'acct-1', at:before(9) }, { account_id:'other', at:before(30) }];
  const input = validOutcomes(calibrationInput(snapshot, rows, { at:AT, reads }));
  assert.deepEqual(input.outcomes, [{ id:C.id, sent_at:before(48), replied_at:before(20), first_read_at:before(9) }]);
  assert.deepEqual(calibrationInput(snapshot, [{ ...rows[0], sent_at:null, replied_at:null }], { at:AT, reads }).outcomes, []);
  snapshot.candidates[0].account_id = null;
  assert.equal(calibrationInput(snapshot, rows, { at:AT, reads }).outcomes[0].first_read_at, null);
  assert.deepEqual(calibrationInput(snapshot, [], { at:AT }).outcomes, []);
});

test('every page of his decisions is read, at the old answer size and the new one', async t => {
  const many = n => Array.from({ length:n }, (_, i) => ({ proposal_id:`legibility:invite:p${i}`, decision:'declined', decided_at:new Date(Date.parse('2026-10-19T00:00:00Z') + i * 1000).toISOString(), payload_sha256:null, stage:null, amended:false }));
  for (const [n, decisionsMax] of [[250, 100], [2100, 1000]]) {
    const env = await standIn(t, { stages:true, decisions:many(n), decisionsMax }), client = controlCenter({ token:env.token, base:env.base, testMode:true });
    for (const read of ['decisions', 'decisionHistory']) assert.equal((await client[read]('2026-10-18T00:00:00Z')).length, n, `${read} ${n}`);
  }
});
