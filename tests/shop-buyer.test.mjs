// The shop buyer (src/lib/shop-buyer.mjs; docs/SHOP-BUYER.md; FAILURES F85, F86). Synthetic only: every person and shop here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EARLIER_POOLS, RULED_AT, SHOP_IMPACTS, SHOP_POOLS, buyerKind, poolFits } from '../src/lib/shop-buyer.mjs';
import { candidateGate, prepare } from '../src/stages/prepare.mjs';
import { compileSpec } from '../src/lib/spec.mjs';
import { withAutonomy } from '../src/lib/autonomy.mjs';
import { briefFor, impactsWith, IMPACTS, selectDrafts } from '../src/lib/reader.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const FIXTURE = JSON.parse(read('../fixtures/snapshot.json')), POLICY = JSON.parse(read('../config/policy.json'));
const AT = '2027-01-12T09:00:00Z', SAVED = '2027-01-11T09:00:00Z', TEMPLATE = { sha:'a'.repeat(40) };
const DOC = read('../docs/SHOP-BUYER.md');
// The words proposed to Krish, as Control Center would serve them once he saved them.
const WORDS = [...DOC.split('## The words for Krish to save')[1].split('\n## ')[0].matchAll(/^- \*\*(.+?):\*\* (.+)$/gm)].map(m => `${m[1]}: ${m[2]}`).join('\n');
const icp = (over = {}) => ({ ...FIXTURE.icp, buyer_definition:WORDS, revision:'synthetic-shop', reviewed_at:SAVED, ...over });
const person = (pool, over = {}) => { const c = structuredClone(FIXTURE.candidates[0]); return { ...c, pool, current_signal:{ ...c.current_signal, observed_at:'2027-01-05T00:00:00Z' }, ...over }; };
const snapshot = (buyer, ...candidates) => ({ ...structuredClone(FIXTURE), captured_at:'2027-01-12T08:00:00Z', icp:buyer, candidates, suppressions:[], opportunities:[] });
const codes = (buyer, ...people) => prepare(snapshot(buyer, ...people), AT).holds.map(h => h.code);

test('the saved row says which buyer it is: his ruling by date, then the words, and anything else holds', () => {
  assert.equal(buyerKind(FIXTURE.icp), 'earlier');
  assert.equal(buyerKind(icp()), 'shop', 'the words proposed to Krish are recognised once he saves them');
  assert.equal(buyerKind(icp({ reviewed_at:RULED_AT })), 'shop');
  assert.equal(buyerKind(icp({ buyer_definition:FIXTURE.icp.buyer_definition })), 'unrecognised');
  assert.equal(buyerKind(icp({ buyer_definition:'Retailers on Shopify.' })), 'unrecognised');
  assert.equal(buyerKind(icp({ buyer_definition:undefined })), 'unrecognised');
  for (const none of [null, undefined, {}, { reviewed_at:'soon' }]) assert.equal(buyerKind(none), null);
  assert.ok(!SHOP_POOLS.some(p => EARLIER_POOLS.includes(p)));
  assert.deepEqual([poolFits('shop', 'shop'), poolFits('buyer', 'shop'), poolFits('buyer', 'earlier'), poolFits('shop', 'earlier'), poolFits('shop', null)], [true, false, true, false, false]);
});

test('nobody is prepared for a buyer Krish has not saved', () => {
  const earlier = { ...FIXTURE.icp };
  for (const pool of SHOP_POOLS) assert.ok(codes(earlier, person(pool)).includes('pool_not_for_saved_buyer'));
  assert.ok(codes(icp(), person('buyer')).includes('pool_not_for_saved_buyer'));
  assert.ok(!codes(earlier, person('buyer')).includes('pool_not_for_saved_buyer'));
  const other = codes(icp({ buyer_definition:'Somebody else entirely.' }), person('buyer'));
  assert.deepEqual(other, ['buyer_not_recognised']);
  for (const buyer of [earlier, icp(), icp({ buyer_definition:'Somebody else entirely.' })]) assert.equal(prepare(snapshot(buyer, person('shop')), AT).actions.length, 0);
});

test('a person at a shop is held until their fit is read, in a run and in the check made by hand', () => {
  for (const pool of SHOP_POOLS) {
    assert.deepEqual(candidateGate(person(pool), AT).codes, ['shop_fit_unknown']);
    assert.ok(codes(icp(), person(pool)).includes('shop_fit_unknown'));
  }
});

test('the older 30-day trial is never planned for shops: no plan is written, and the hold says what is not decided', () => {
  const plan = buyer => compileSpec({ starts:'2027-01-11', buyer, template:TEMPLATE, policy:POLICY });
  assert.equal(plan({ ...FIXTURE.icp }).offer.kind, 'free_trial_30_days_for_feedback');
  assert.equal(plan(icp()), null);
  assert.equal(plan(icp({ buyer_definition:'Somebody else entirely.' })), null);
  const envelope = JSON.parse(read('../contracts/example-engine-report.json'));
  const { envelope:out, summary } = withAutonomy({ ...envelope, proposals:[], holds:[] }, { decisions:[], at:AT, buyer:icp(), template:TEMPLATE, policy:POLICY, measured:true });
  assert.deepEqual([summary.plan, out.proposals.length, out.holds.map(h => h.reason)], [0, 0, ['plan_needs_offer']]);
});

test('the reader check knows the two new readers and their angles, and the earlier briefs are unchanged', () => {
  assert.deepEqual(impactsWith([], 'shop'), [...SHOP_IMPACTS]);
  assert.deepEqual(impactsWith(['insight:x'], 'agency'), [...SHOP_IMPACTS, 'insight:x']);
  assert.deepEqual(impactsWith([], 'buyer'), [...IMPACTS]);
  const draft = (impact) => ({ text:'A synthetic note.', impact, source_refs:[] });
  const [shop, agency, crossed, earlier] = selectDrafts([person('shop', { id:'a', draft:draft('unseen_stop') }), person('agency', { id:'b', draft:draft('own_rules') }), person('shop', { id:'c', draft:draft('cost_speed') }), person('buyer', { id:'d', draft:draft('cost_speed') })]);
  assert.deepEqual([shop.role, shop.impact, agency.role, agency.impact, crossed.impact, earlier.impact], ['shop_lead', 'unseen_stop', 'agency', 'own_rules', null, 'cost_speed']);
  for (const item of [shop, agency]) {
    const brief = briefFor(item, '/x.json');
    assert.match(brief, /The shop you answer for:/);
    assert.match(brief, /did it really visit my shop/);
    assert.doesNotMatch(brief, /offered test|product data/);
  }
  assert.match(briefFor(earlier, '/x.json'), /run the offered test on your own products this week/);
});

test('both desk adapters name the buyer in his words, and the page explains every angle', () => {
  for (const file of ['insight-desk', 'revenue-desk']) {
    const { buyer } = JSON.parse(read(`../config/${file}.json`));
    assert.ok(buyer.ruled.includes('"yes, treat them as the buyer and build the steps"'));
    assert.match(buyer.saved, /until Krish saves/);
  }
  for (const angle of SHOP_IMPACTS) assert.ok(DOC.includes(`| \`${angle}\` |`));
});
