// The way in for a source of people (src/lib/candidate-source.mjs; GET-GOING, L3a; FAILURES F79). Synthetic only: every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { applyCandidates, askResearch, readCandidates, researchRequests } from '../src/lib/candidate-source.mjs';
import { standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = () => json('../config/policy.json');
const AT = '2026-10-19T05:10:00Z', FIXTURE = json('../fixtures/snapshot.json'), [C] = FIXTURE.candidates;
const empty = () => ({ ...structuredClone(FIXTURE), candidates:[], suppressions:[], coverage:{ ...FIXTURE.coverage, candidates:false } });
const person = (n = 1, over = {}) => ({ ...structuredClone(C), id:`person-${n}`, ...over, contact:{ ...structuredClone(C.contact), contact_id:`00000000-0000-4000-8000-00000000000${n}`, ...over.contact } });
const answer = (over = {}) => ({ buyer_revision:FIXTURE.icp.revision, observed_at:FIXTURE.captured_at, complete:true, candidates:[person()], suppressions:[], ...over });
const source = (over, log = []) => ({ state:'ready', read:async q => { log.push(q); return answer(over); } });

async function run(t, { candidateSource, activation = { state:'active' }, ...options }) {
  const env = await standIn(t, { priorOutreach:{ [person().contact.contact_id]:C.contact.prior_mindmake }, ...options });
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-people-')), db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const out = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at:AT, invocation:'local0people',
    synthetic:true, revision:'f'.repeat(40), clock:() => AT, activation, loadSnapshot:empty, ...(candidateSource ? { candidateSource } : {}) });
  assert.equal(out.summary.status, 'succeeded', JSON.stringify(out.summary));
  return { ...out, env, report:env.reports.get(out.summary.run_id) };
}

test('a held run never asks the source for a person, whoever holds it', async t => {
  for (const held of [{ activation:{ state:'held' } }, { capabilities:c => ({ ...c, activation:{ state:'held' } }) }]) {
    const log = [], { summary, report } = await run(t, { candidateSource:source({}, log), ...held });
    assert.equal(log.length, 0);
    assert.equal(summary.candidates.people, 0);
    assert.deepEqual(report.holds.map(h => h.reason), ['engine_held']);
  }
});

test('with no source attached the run says so and holds as it does today', async t => {
  const { summary, report } = await run(t, {});
  assert.deepEqual(summary.candidates, { state:'absent', reason:'candidate_source_missing', people:0, refused:0 });
  assert.ok(report.holds.some(h => h.reason === 'candidate_coverage_unknown'));
});

test('a person arrives without words, is read against the Mindmake record, and waits for a draft', async t => {
  const log = [], { summary, report, privateReport } = await run(t, { candidateSource:source({}, log) });
  assert.deepEqual(log, [{ revision:FIXTURE.icp.revision }]);
  assert.deepEqual(summary.candidates, { state:'read', reason:null, people:1, refused:0 });
  assert.equal(summary.prior_outreach.copied, 1);
  assert.equal(report.proposals.filter(p => p.wall === 'send').length, 0);
  assert.ok(privateReport.holds.some(h => h.code === 'missing_draft'));
  assert.ok(!JSON.stringify(summary).includes('person-1'), 'the printed summary names nobody');
});

test('a list for another buyer, half a list or a late one is refused whole', async t => {
  const cases = [[{ buyer_revision:'other' }, 'candidates_for_another_buyer'], [{ complete:false }, 'candidate_answer_incomplete'], [{ observed_at:'2027-01-01T00:00:00Z' }, 'candidates_read_after_capture'],
    [{ observed_at:'soon' }, 'candidates_read_after_capture'], [{ candidates:null }, 'candidate_answer_invalid'], [{ suppressions:[{ candidate_id:'x' }] }, 'candidate_answer_invalid'], [{ candidates:Array(51).fill(person()) }, 'candidate_answer_too_large']];
  for (const [over, reason] of cases) {
    const out = applyCandidates(empty(), answer(over));
    assert.equal(out.reason, reason);
    assert.equal(out.snapshot.coverage.candidates, false);
    assert.deepEqual(out.snapshot.candidates, []);
  }
  assert.equal(applyCandidates(empty(), null).reason, 'candidate_answer_invalid');
  assert.equal(applyCandidates(FIXTURE, answer()).reason, 'snapshot_has_candidates');
  const { summary } = await run(t, { candidateSource:source({ complete:false }) });
  assert.deepEqual(summary.candidates, { state:'refused', reason:'candidate_answer_incomplete', people:0, refused:0 });
});

test('a malformed or repeated person is left out and counted, and words or a record in the list are dropped', () => {
  const out = applyCandidates(empty(), answer({ candidates:[person(1), person(1), person(2, { id:'person-1' }), person(3, { surprise:true }), person(4, { contact:{ contact_id:undefined } }), null, person(5)], suppressions:[{ candidate_id:'person-5', reason:'Synthetic' }] }));
  assert.deepEqual([out.people, out.refused], [2, 5]);
  assert.deepEqual(out.snapshot.candidates.map(c => [c.id, c.draft, c.contact.prior_mindmake]), [['person-1', null, undefined], ['person-5', null, undefined]]);
  assert.equal(out.snapshot.suppressions.length, 1);
});

test('the source is not asked without an approved buyer, and its failure is a code', async () => {
  const client = { capabilities:async () => ({ activation:'active' }) }, ask = (s, over = {}) => readCandidates(s, { client, mayContinue:a => a === 'active', icp:FIXTURE.icp, at:AT, ...over });
  assert.equal((await ask(source())).summary.state, 'read');
  assert.equal((await ask(null)).summary.state, 'absent');
  assert.equal((await ask(source(), { icp:{ status:'missing' } })).summary.reason, 'icp_not_current_approved');
  assert.equal((await ask(source(), { client:{ capabilities:async () => ({ activation:'held' }) } })).summary.reason, 'engine_held');
  assert.equal((await ask(source(), { client:{ capabilities:async () => { throw new Error('x'); } } })).summary.reason, 'activation_unconfirmed');
  assert.equal((await ask({ state:'ready', read:async () => { throw new Error('x'); } })).summary.reason, 'candidate_source_unavailable');
  const refused = async () => { throw Object.assign(new Error('refused'), { code:'receiver_unauthorized' }); };
  await assert.rejects(ask({ state:'ready', read:refused }), /refused/);
  await assert.rejects(ask(source(), { client:{ capabilities:refused } }), /refused/);
});

const Q = { request_id:'legibility:q1', kind:'search', query:'teams building shopping agents', why:'Whether anyone is building one' };
test('the research desk is asked only while released, for a kind it opens and inside its daily cap', async t => {
  const rows = rs => rs.map(r => ({ ...r, status:'answered', evidence:[{ title:'t', url:'https://example.org' }], answer:null, requested_at:AT }));
  const go = async (requests, state, options) => {
    const env = await standIn(t, { research:rows, ...options });
    const out = await askResearch(controlCenter({ token:env.token, base:env.base, testMode:true }), requests, { mayContinue:a => a === 'active' && state }).catch(e => e.code);
    return { out, asked:env.log.filter(l => l.route === '/research').length };
  };
  const ok = await go([Q], true);
  assert.equal(ok.asked, 1);
  assert.deepEqual(ok.out, [{ request_id:Q.request_id, kind:'search', status:'answered', evidence:[{ title:'t', url:'https://example.org' }], answer:null }]);
  assert.deepEqual(await go([Q], false), { out:'engine_held', asked:0 });
  assert.deepEqual(await go([Q], true, { capabilities:c => ({ ...c, activation:{ state:'held' } }) }), { out:'engine_held', asked:0 });
  assert.deepEqual(await go([Q], true, { capabilities:c => ({ ...c, features:{} }) }), { out:'research_not_served', asked:0 });
  assert.deepEqual(await go(Array.from({ length:6 }, (_, i) => ({ ...Q, kind:'question', request_id:`q${i}` })), true), { out:'research_over_cap', asked:0 });
  for (const [status, code] of [[404, 'research_not_supported'], [429, 'receiver_rate_limited'], [500, 'research_unavailable']]) assert.equal((await go([Q], true, { research:status })).out, code);
  for (const bad of [() => [], () => [{ request_id:'other', kind:'search', status:'answered' }], rs => rs.map(r => ({ ...r, status:'maybe' }))]) assert.equal((await go([Q], true, { research:bad })).out, 'research_invalid');
});

test('a research request never carries an address or a phone number, and says why it asks', () => {
  const kinds = ['search', 'question'], bad = over => assert.throws(() => researchRequests([{ ...Q, ...over }], kinds), /research_request_invalid/);
  assert.deepEqual(researchRequests([Q], kinds), [{ ...Q, subject_ref:null }]);
  for (const over of [{ query:`who is a${'@'}b` }, { query:'call 0207 946 0000 now' }, { query:'x'.repeat(401) }, { why:'' }, { why:undefined }, { kind:'person_route' }, { request_id:'-' }, { subject_ref:'someone' }, { extra:1 }]) bad(over);
  assert.throws(() => researchRequests([Q, Q], kinds), /research_request_invalid/);
  assert.throws(() => researchRequests([], kinds), /research_request_invalid/);
});
