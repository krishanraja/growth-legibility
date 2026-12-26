// The invitation to shops (src/lib/shop-invitation.mjs; docs/SHOP-INVITATION.md; FAILURES F88, F89). Every shop, agency, person and visit here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OPENING, SHOP_COPY, templateSha, visitHold, wordsFromVisit, writeInvitation } from '../src/lib/shop-invitation.mjs';
import { candidateGate, prepare } from '../src/stages/prepare.mjs';
import { controlCenterPersonLink, sha256, validateCandidate, validateSnapshot } from '../src/guards/wire.mjs';
import { emailAction, templateRevision, SHOP_TEMPLATE_SOURCE } from '../src/lib/draft-press.mjs';
import { engineReport, buildReport } from '../src/orchestrator.mjs';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { standIn } from './standin.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const FIXTURE = JSON.parse(read('../fixtures/snapshot.json')), POLICY = JSON.parse(read('../config/policy.json')), DOC = read('../docs/SHOP-INVITATION.md');
const AT = '2027-01-12T09:00:00Z', SEEN = '2027-01-08T09:00:00Z', RECORD = 'https://legibility.io/shops/examplegarden.example';
const OPEN = { visits:{ state:'open' }, template:{ approved_sha256:templateSha() } };
const WORDS = [...read('../docs/SHOP-BUYER.md').split('## The words for Krish to save')[1].split('\n## ')[0].matchAll(/^- \*\*(.+?):\*\* (.+)$/gm)].map(m => `${m[1]}: ${m[2]}`).join('\n');
const fact = value => ({ value, url:'https://example-directory.example/garden', observed_at:SEEN });
const VISIT = { shop:'examplegarden.example', visited_at:'2027-01-08T12:00:00Z', can_buy:'no', stopped_at:'Basket open to machines', record_url:RECORD };
const CC = controlCenterPersonLink('00000000-0000-4000-8000-000000000001');
const person = (over = {}, visit = {}) => ({
  id:'shop-person', account_id:null, pool:'shop', company:'Example Garden', project:'examplegarden.example', channel:'email',
  current_signal:{ text:'Opened a new spring range online.', url:'https://examplegarden.example/news', observed_at:SEEN },
  relationship:{ kind:'cold', evidence:null, url:null }, scores:{ fit:1, project:1, relationship:0, distribution:1, timing:1 }, draft:null,
  contact:{ status:'clear', last_sent_at:null, followups:0, contact_id:'00000000-0000-4000-8000-000000000001', prior_mindmake:{ state:'none', by:null, state_at:null, last_touch_at:null, record_url:CC } },
  shop:{ site:'examplegarden.example', first_name:'Alex', sells_online:{ ...fact(true), url:'https://examplegarden.example/spades' }, staff:fact(120), platform:fact('Example Commerce Cloud'), title:fact('Head of Ecommerce') },
  visit:{ ...VISIT, ...visit }, ...over,
});
const agency = () => { const p = person({ pool:'agency', company:'Example Agency' }); return { ...p, shop:{ ...p.shop, title:fact('Ecommerce Account Director'), agency_runs:fact(true) } }; };
const icp = { ...FIXTURE.icp, buyer_definition:WORDS, revision:'synthetic-shop', reviewed_at:'2027-01-11T09:00:00Z' };
const snapshot = (...candidates) => ({ ...structuredClone(FIXTURE), captured_at:'2027-01-12T08:00:00Z', icp, candidates, suppressions:[], opportunities:[] });
const write = (c, over = {}) => writeInvitation(c, { at:AT, opening:OPEN, ...over });
const reason = (c, opening) => write(c, opening ? { opening } : {}).reason;

test('as shipped both switches are off, so no note is written for anyone', () => {
  assert.equal(OPENING.visits.state, 'held');
  assert.equal(OPENING.template.approved_sha256, null);
  assert.equal(OPENING.visits.needs.length, 4);
  assert.equal(writeInvitation(person(), { at:AT }).reason, 'visits_not_open');
  const out = prepare(snapshot(person(), { ...agency(), id:'agency-person' }), AT);
  assert.equal(out.actions.length, 0);
  assert.deepEqual(out.holds.map(h => h.code), ['visits_not_open', 'visits_not_open']);
  assert.equal(reason(person(), { ...OPEN, template:{ approved_sha256:null } }), 'template_not_approved');
  assert.equal(reason(person(), { ...OPEN, template:{ approved_sha256:templateSha({ ...SHOP_COPY, subject:'Shoppers' }) } }), 'template_not_approved', 'a changed word ends his approval');
  assert.equal(reason(person(), {}), 'visits_not_open');
});

test('every claim about the shop comes from its own dated visit on record, and a stop that is not certain is never quoted', () => {
  assert.equal(visitHold(person(), { at:AT, opening:OPEN }), null);
  for (const [code, visit] of [
    ['visit_not_on_record', { record_url:'https://example.com/shops/examplegarden.example' }], ['visit_not_on_record', { record_url:'https://notlegibility.io/x' }], ['visit_not_on_record', { record_url:'http://legibility.io/x' }], ['visit_not_on_record', { record_url:'x' }],
    ['visit_not_on_record', { visited_at:'2027-01-13T00:00:00Z' }], ['visit_not_on_record', { visited_at:'soon' }], ['visit_of_another_shop', { shop:'another.example' }], ['visit_too_old', { visited_at:'2027-01-04T00:00:00Z' }],
    ['visit_not_quotable', { can_buy:'not_known' }], ['visit_not_quotable', { can_buy:'yes', stopped_at:null }], ['visit_not_quotable', { stopped_at:null }], ['visit_not_quotable', { stopped_at:'Buy button found' }], ['visit_not_quotable', { stopped_at:'toString' }],
  ]) assert.equal(reason(person({}, visit)), code, JSON.stringify(visit));
  assert.equal(reason({ ...person(), visit:undefined }), 'visit_not_on_record');
});

test('the note is filled by rule for a shop and for an agency, and is what the page shows', () => {
  const shop = write(person());
  assert.equal(shop.text, `Subject: AI shoppers\n\nHi Alex,\n\n${SHOP_COPY.opening}\n\nOn 8 January it went to Example Garden's shop, examplegarden.example, and had to stop before the basket, because the shop's own rules keep machines out. ${SHOP_COPY.limits}\n\n${SHOP_COPY.angle.own_rules}\n\nIs that on purpose?\n\nKrish`);
  assert.deepEqual(shop.source_refs, [RECORD, 'https://examplegarden.example/news', CC]);
  const other = write(agency());
  assert.match(other.text, /On 8 January it went to examplegarden\.example, one of the shops Example Agency looks after, and had to stop before the basket/);
  const door = { ...agency(), visit:{ ...VISIT, stopped_at:'Let in' } };
  assert.match(write(door).text, /and the shop turned it away before it saw a product\./);
  assert.doesNotMatch(write(door).text, /rules/, 'a refusal may not come from a rule');
  assert.deepEqual([shop.impact, write(door).impact], ['own_rules', null]);
  assert.doesNotMatch(shop.text, /figures|lost sale/, 'what a shop\'s own figures show is not measured');
  assert.match(other.text, /Is that what your client wants\?\n\nKrish$/);
  for (const { text } of [shop, other]) {
    assert.doesNotMatch(text, /free|trial|price|report|\[|\$|https?:/i, 'no offer, no price, no link');
    assert.equal(text.split('?').length, 2, 'one question');
    assert.ok(text.split('\n\n').slice(1).join(' ').split(/\s+/).length <= 120);
  }
  // The page holds the same words as the code, line for line.
  for (const line of [`Subject: ${SHOP_COPY.subject}`, SHOP_COPY.opening, `${SHOP_COPY.visit.shop} ${SHOP_COPY.limits}`, SHOP_COPY.visit.agency, SHOP_COPY.angle.own_rules, SHOP_COPY.question.shop, SHOP_COPY.question.agency]) assert.ok(DOC.includes(`\n${line}\n`), line);
  for (const [k, v] of Object.entries(SHOP_COPY.stop)) assert.ok(DOC.includes(`| ${k} | ${v} |`), k);
});

test('what has no words yet is held: a rival comparison, a follow-up, an introduction, or a person with no name', () => {
  const p = person();
  for (const angle of ['unseen_stop', 'beside_rivals', 'cost_speed', 'toString']) assert.equal(write(p, { angle }).reason, 'angle_not_ready');
  assert.equal(reason({ ...p, contact:{ ...p.contact, last_sent_at:'2026-12-01T00:00:00Z' } }), 'only_a_first_note_is_written');
  assert.equal(reason({ ...p, relationship:{ kind:'introducer', evidence:'x', url:'https://example.com/x' } }), 'only_a_first_note_is_written');
  assert.equal(reason({ ...p, shop:{ ...p.shop, first_name:undefined } }), 'name_or_company_missing');
  assert.equal(reason({ ...p, company:null }), 'name_or_company_missing');
  const warm = write({ ...p, relationship:{ kind:'warm', evidence:'Synthetic.', url:'https://example.com/warm' } });
  assert.ok(warm.source_refs.includes('https://example.com/warm'));
});

test('a run writes the note for a person who came without words, and holds one that says anything the visit does not', () => {
  const out = prepare(snapshot(person()), AT, {}, OPEN);
  assert.deepEqual(out.holds, []);
  const [action] = out.actions;
  assert.deepEqual([action.type, action.status, action.exact_text], ['direct_invitation', 'pending_human', write(person()).text]);
  assert.deepEqual(action.candidate.visit, VISIT, 'the visit is bound into what he approves');
  const gate = (text, c = person()) => candidateGate({ ...c, draft:{ text, source_refs:write(person()).source_refs } }, AT, {}, WORDS, OPEN).codes;
  assert.deepEqual(gate(write(person()).text), []);
  assert.deepEqual(gate(write(person()).text.replace('Is that on purpose?', 'It loses you sales every day.')), ['shop_words_not_from_visit']);
  assert.equal(wordsFromVisit(person(), { at:AT, opening:OPEN }), false);
  assert.deepEqual(candidateGate(person(), AT, {}, WORDS, { ...OPEN, template:{} }).codes, ['template_not_approved']);
  // Someone reached for Mindmake owes opening lines Krish approved for the older product, so they wait.
  const p = person(), reached = { ...p, contact:{ ...p.contact, prior_mindmake:{ state:'sent', by:'krish', state_at:'2026-11-01T00:00:00Z', last_touch_at:'2026-11-01T00:00:00Z', record_url:CC } } };
  assert.ok(prepare(snapshot(reached), AT, {}, OPEN).holds.some(h => h.code === 'partner_framing_missing'));
});

test('a note to a shop carries the revision of its own page, never the October template', () => {
  const [action] = prepare(snapshot(person()), AT, {}, OPEN).actions;
  assert.equal(emailAction(action).ok, true);
  const { payload_sha256:_, ...body } = { ...buildReport(snapshot(), POLICY, AT, 'a'.repeat(64)), actions:[action] };
  const report = { ...body, payload_sha256:sha256(body) };
  const mine = templateRevision(undefined, SHOP_TEMPLATE_SOURCE);
  const sent = draftPress => engineReport(report, { runId:'r'.repeat(20), draftPress }).proposals.find(p => p.wall === 'send');
  assert.deepEqual(sent({ source_revision:templateRevision(), shop_source_revision:mine }).source_revision, mine);
  assert.equal(mine[0].path, 'docs/SHOP-INVITATION.md');
  assert.equal(sent({ source_revision:templateRevision() }).source_revision, undefined, 'without its own revision it stays plain words');
});

test('the visit is closed on the wire, and the first name is only a name', () => {
  const before = v => Number.isFinite(Date.parse(v)) && Date.parse(v) <= Date.parse(AT);
  assert.equal(validateCandidate(person(), before).visit.shop, 'examplegarden.example');
  for (const visit of [{ why:'x' }, { shop:'www.examplegarden.example' }, { visited_at:'2027-02-01T00:00:00Z' }, { can_buy:'maybe' }, { stopped_at:'' }, { record_url:'http://legibility.io' }]) assert.throws(() => validateCandidate(person({}, visit), before), undefined, JSON.stringify(visit));
  for (const first_name of ['', 'Alex [x]', 'Alex\nBcc', 'x'.repeat(41), '1']) assert.throws(() => validateCandidate(person({ shop:{ ...person().shop, first_name } }), before), undefined, first_name);
});

test('through a whole run, held or released, no note to a shop reaches Krish and a held run asks for nothing new', async t => {
  for (const [state, held] of [['held', true], ['active', false]]) {
    const env = await standIn(t, { priorOutreach:{ [person().contact.contact_id]:person().contact.prior_mindmake } });
    const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-shop-')), db = new Outbox(join(dir, 'outbox.sqlite'));
    t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
    const calls = [];
    const go = candidates => operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:POLICY, corpusSha:'a'.repeat(64), at:AT, invocation:`local0shop${candidates.length}`,
      synthetic:true, revision:'f'.repeat(40), clock:() => AT, activation:{ state }, loadSnapshot:() => { const s = snapshot(...candidates); assert.ok(validateSnapshot(s, AT)); return s; } });
    for (const candidates of [[], [person()]]) {
      const from = env.log.length, { summary, privateReport } = await go(candidates);
      assert.equal(summary.status, 'succeeded', JSON.stringify(summary));
      const report = env.reports.get(summary.run_id);
      assert.deepEqual(report.proposals.filter(p => p.wall === 'send'), []);
      calls.push(env.log.slice(from).map(x => `${x.method} ${x.route}`.replace(/shop\d$/, 'shop')));
      if (held) assert.deepEqual([report.holds.map(h => h.reason), report.proposals.length], [['engine_held'], 0]);
      else if (candidates.length) assert.ok(privateReport.holds.some(h => h.code === 'visits_not_open'), JSON.stringify(privateReport.holds.map(h => h.code)));
    }
    if (held) { assert.ok(calls[0].length > 0); assert.deepEqual(calls[1], calls[0], 'a person at a shop adds no request to a held run'); }
  }
});
