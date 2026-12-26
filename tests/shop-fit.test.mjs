// Who counts as a fit for the shop buyer (src/lib/shop-fit.mjs; docs/SHOP-BUYER.md; FAILURES F87). Every shop, agency and person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buyerTitles, fitGaps, shopFit, smallestShop } from '../src/lib/shop-fit.mjs';
import { candidateGate, prepare } from '../src/stages/prepare.mjs';
import { validateCandidate } from '../src/guards/wire.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const FIXTURE = JSON.parse(read('../fixtures/snapshot.json'));
const AT = '2027-01-12T09:00:00Z', SEEN = '2027-01-08T09:00:00Z';
const WORDS = [...read('../docs/SHOP-BUYER.md').split('## The words for Krish to save')[1].split('\n## ')[0].matchAll(/^- \*\*(.+?):\*\* (.+)$/gm)].map(m => `${m[1]}: ${m[2]}`).join('\n');
const fact = (value, url = 'https://example-directory.example/garden', observed_at = SEEN) => ({ value, url, observed_at });
const SHOP = { site:'examplegarden.example', sells_online:fact(true, 'https://www.examplegarden.example/spades'), staff:fact(120), platform:fact('Example Commerce Cloud'), title:fact('Head of eCommerce, UK') };
const person = (shop = {}, pool = 'shop') => ({ ...structuredClone(FIXTURE.candidates[0]), pool, company:'Example Garden', project:'examplegarden.example', shop:{ ...structuredClone(SHOP), ...shop } });
const fit = (shop, { pool = 'shop', words = WORDS } = {}) => shopFit(person(shop, pool), { words, at:AT });

test('a shop and a person that fit on every part are read as a fit, for a retailer and for its agency', () => {
  assert.deepEqual(fit(), { verdict:'fits', parts:{ retailer:'yes', size:'yes', platform:'yes', person:'yes' } });
  const agency = fit({ title:fact('Ecommerce Account Director'), agency_runs:fact(true) }, { pool:'agency' });
  assert.deepEqual([agency.verdict, agency.parts.agency], ['fits', 'yes']);
  assert.deepEqual(fitGaps(fit()), []);
});

test('every part needs its own dated public evidence, and anything missing, old or badly sourced is unknown', () => {
  const cases = [
    ['retailer', 'sells_online', [undefined, fact(null), fact('yes', 'https://examplegarden.example/x'), fact(true, 'https://another-site.example/x'), fact(true, 'https://notexamplegarden.example/x')]],
    ['size', 'staff', [undefined, fact(null), fact('120'), fact(120, 'http://example-directory.example/garden'), fact(120, 'not a page'), fact(120, `https://${['user:secret', 'example-directory.example'].join('@')}/`)]],
    ['platform', 'platform', [undefined, fact(null), fact(''), fact('unknown'), fact('Unknown'), fact('Example Commerce Cloud', undefined, '2026-12-01T00:00:00Z'), fact('Example Commerce Cloud', undefined, '2027-02-01T00:00:00Z'), fact('Example Commerce Cloud', undefined, 'soon')]],
    ['person', 'title', [undefined, fact(null), fact('  ')]],
  ];
  for (const [part, name, values] of cases) for (const value of values) {
    const out = fit({ [name]:value });
    assert.deepEqual([out.verdict, out.parts[part]], ['unknown', 'unknown'], `${name} ${JSON.stringify(value)}`);
    assert.deepEqual(fitGaps(out), [`${part}_unknown`]);
  }
  assert.equal(fit({}, { pool:'agency' }).parts.agency, 'unknown', 'an agency nobody can tie to the shop is unknown');
  assert.equal(shopFit({ pool:'shop' }, { words:WORDS, at:AT }).verdict, 'unknown');
  assert.equal(shopFit(person({}, 'buyer'), { words:WORDS, at:AT }).verdict, 'unknown', 'only the two shop groups can fit');
});

test('a certain no leaves the person out, whatever else is unknown', () => {
  for (const [part, over] of [
    ['retailer', { sells_online:fact(false, 'https://examplegarden.example/') }], ['size', { staff:fact(49) }], ['platform', { platform:fact('Shopify Plus') }],
    ['person', { title:fact('Head of People') }], ['person', { title:fact('Former Head of Ecommerce') }], ['person', { title:fact('Assistant to the Head of Ecommerce') }],
  ]) {
    const out = fit({ ...over, ...(part === 'size' ? {} : { staff:undefined }) });
    assert.deepEqual([out.verdict, out.parts[part]], ['does_not_fit', 'no'], JSON.stringify(over));
  }
  assert.equal(fit({ staff:fact(50) }).parts.size, 'yes');
  assert.equal(fit({ title:fact('Ecommerce Account Director'), agency_runs:fact(false) }, { pool:'agency' }).verdict, 'does_not_fit');
});

test('the size and the job titles come from the words Krish saves, and without them they are unknown', () => {
  assert.equal(smallestShop(WORDS), 50);
  assert.equal(smallestShop('Companies: Retailers with 1,000 or more employees.'), 1000);
  assert.equal(smallestShop('Companies: Mid-sized and large retailers.'), null);
  assert.equal(smallestShop(null), null);
  assert.ok(buyerTitles(WORDS).includes('head of ecommerce'));
  assert.deepEqual(buyerTitles('Who: somebody'), []);
  assert.equal(fit({}, { words:WORDS.replace('50 or more staff', 'plenty of staff') }).parts.size, 'unknown');
  assert.equal(fit({ staff:fact(120) }, { words:WORDS.replace('50 or more', '250 or more') }).parts.size, 'no');
  assert.equal(fit({}, { words:'Who: retailers not on Shopify' }).parts.person, 'unknown');
});

test('a run holds each person by what their record shows, and one who fits still waits for a visit on record', () => {
  const icp = { ...FIXTURE.icp, buyer_definition:WORDS, revision:'synthetic-shop', reviewed_at:'2027-01-11T09:00:00Z' };
  const holds = c => prepare({ ...structuredClone(FIXTURE), captured_at:'2027-01-12T08:00:00Z', icp, candidates:[c], suppressions:[], opportunities:[] }, AT);
  const cases = [[person(), 'visits_not_open', undefined], [person({ staff:undefined }), 'shop_fit_unknown', ['size_unknown']], [person({ platform:fact('Shopify') }), 'shop_does_not_fit', ['platform_no']]];
  for (const [c, code, gaps] of cases) {
    const out = holds(c);
    assert.equal(out.actions.length, 0);
    const mine = out.holds.find(h => h.candidate_id);
    assert.deepEqual([mine.code, mine.gaps], [code, gaps]);
  }
  assert.deepEqual(candidateGate(person(), AT).codes, ['shop_fit_unknown'], 'without the saved words nobody fits');
});

test('the record of a shop is closed: unknown fields, bad hosts and undated facts are refused', () => {
  const before = v => Number.isFinite(Date.parse(v)) && Date.parse(v) <= Date.parse(AT);
  assert.equal(validateCandidate(person(), before).pool, 'shop');
  assert.equal(validateCandidate(person({ staff:fact(null) }), before).shop.staff.value, null);
  for (const over of [{ price:fact(1) }, { site:'www.examplegarden.example' }, { site:'https://examplegarden.example' }, { site:undefined }, { staff:fact(-1) }, { staff:fact(1.5) }, { staff:{ ...fact(120), who:'x' } }, { staff:fact(120, 'http://x.example') },
    { staff:fact(120, undefined, '2027-02-01T00:00:00Z') }, { sells_online:fact('yes') }, { title:fact('x'.repeat(161)) }, { platform:null }]) {
    assert.throws(() => validateCandidate(person(over), before), undefined, JSON.stringify(over));
  }
});
