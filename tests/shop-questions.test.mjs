// The questions about shops and rivals, prepared and unsent (src/lib/shop-questions.mjs; config/shop-research.json; FAILURES F90). Invented shops only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fitQuestions, preparedQuestions } from '../src/lib/shop-questions.mjs';
import { askResearch } from '../src/lib/candidate-source.mjs';
import { readWatch } from '../src/lib/market-watch.mjs';

const root = new URL('../', import.meta.url);

test('the prepared questions keep the desk rules, fit one day of its caps, and say what each answer decides', () => {
  const { buyer, rivals } = preparedQuestions();
  assert.deepEqual([buyer.length, rivals.length], [6, 4]);
  const count = kind => [...buyer, ...rivals].filter(q => q.kind === kind).length;
  assert.ok(count('question') <= 5 && count('search') <= 10);
  for (const q of [...buyer, ...rivals]) { assert.equal(q.subject_ref, null, 'no person or target is named'); assert.doesNotMatch(q.query, /https?:|@/); }
  const dir = mkdtempSync(join(tmpdir(), 'shop-questions-')), path = join(dir, 'q.json');
  try {
    for (const bad of [{ schema_version:2, buyer:[], rivals:[] }, { schema_version:1, buyer:[] }, { schema_version:1, buyer:[{ ...buyer[0], query:`write to ${['a', 'b.example'].join('@')}` }], rivals:[] }]) {
      writeFileSync(path, JSON.stringify(bad)); assert.throws(() => preparedQuestions(path));
    }
  } finally { rmSync(dir, { recursive:true, force:true }); }
});

test('nothing sends a question: no code calls the desk, a held engine is refused, and the watch list is still empty', async () => {
  const files = readdirSync(new URL('src/', root), { recursive:true }).map(f => String(f).replaceAll('\\', '/')).filter(f => f.endsWith('.mjs'));
  for (const f of files) {
    const text = readFileSync(new URL(`src/${f}`, root), 'utf8');
    if (f !== 'lib/candidate-source.mjs') assert.doesNotMatch(text, /askResearch\(/, f);
    if (f !== 'lib/shop-questions.mjs') assert.doesNotMatch(text, /shop-questions\.mjs/, f);
  }
  let asked = 0;
  const client = { capabilities:async () => ({ activation:'held', features:{ research:true }, research:{ kinds:['question', 'search'], per_day:{ question:5, search:10 } } }), research:async () => { asked++; } };
  await assert.rejects(askResearch(client, preparedQuestions().buyer, { mayContinue:a => a === 'active' }), { code:'engine_held' });
  assert.equal(asked, 0);
  assert.deepEqual(readWatch(), []);
});

test('an unknown part of a fit becomes one question with a stable id, and nobody is looked up', () => {
  const c = { pool:'agency', company:'Example Agency', shop:{ site:'examplegarden.example', first_name:'Alex' } };
  const all = fitQuestions(c, ['retailer_unknown', 'size_unknown', 'platform_unknown', 'person_unknown', 'agency_unknown']);
  assert.deepEqual(all.map(q => q.request_id.replace(/-[0-9a-f]{16}$/, '')), ['shop-fit-retailer', 'shop-fit-size', 'shop-fit-platform', 'shop-fit-agency']);
  assert.ok(!JSON.stringify(all).includes('Alex'));
  assert.deepEqual(fitQuestions(c, ['size_unknown']), [all[1]], 'the same question keeps its id');
  assert.deepEqual(fitQuestions(c, ['size_no', 'person_unknown']), [], 'a certain no asks nothing');
  assert.deepEqual(fitQuestions({ ...c, company:null }, ['agency_unknown']), []);
  assert.deepEqual(fitQuestions({}, ['size_unknown']), []);
});
