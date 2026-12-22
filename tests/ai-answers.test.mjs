import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { answersLine, answersStep as step, configured, detailLines, readAiAnswers } from '../src/ai-answers.mjs';

// Protocol 1.22.0 (Ruling, Krish, 2026-11-12): AEO-Engine is the one AI-answers specialist every venture's engine calls.
// Every question and host here is invented.

const served = (standing, features = true) => ({ features: { engine_state: true, krish_instruction: true, ...(features ? { ai_answers: true } : {}) }, ...(standing === undefined ? {} : { ai_answers: { standing, rule: 'r' } }) });
const access = { ai_answers:true,ai_answers_detail:true };
const answersStep = options => step({ features:access,mayContinue:state => state === 'active', ...options,
  client:{ directive:async () => ({directive:served(null)}),capabilities:async () => ({ activation:'active',features:access }),
    ...options.client } });
const file = { questions: ['How do I know which AI answers about my product are right?'], domains: ['legibility.example'] };

test('the committed file names legibility.io and holds no invented question', () => {
  const f = configured();
  assert.deepEqual(f.domains, ['legibility.io']);
  assert.ok(f.questions.every(q => !q.includes('@')));
});

test('the standing reads loosely and says the tile\'s words', () => {
  assert.equal(readAiAnswers({}), null);
  assert.equal(answersLine(null), 'AI answers: not tracked yet.');
  assert.equal(answersLine({ latest: { as_of: '2026-11-22', asked: 3, cited_first: 1 } }), 'AI answers: cited first on 1 of 3 questions, 22 Nov.');
});

test('it asks AEO once with no request on file, and never while held, with a request on file, or unserved', async () => {
  const posted = [];
  const client = { async answers(body) { posted.push(body); return { ok: true, request_id: 'r', questions: body.questions.length }; } };
  const lines = await answersStep({ client, directive: served(null), held: false, file });
  assert.deepEqual(posted, [{ questions: file.questions, domains: file.domains }]);
  assert.match(lines[1], /^Asked AEO-Engine to track 1 buyer question/);
  await answersStep({ client, directive: served(null), held: true, file });
  await answersStep({ client, directive: served({ request: { state: 'open', questions: 1 } }), held: false, file });
  assert.deepEqual(await answersStep({ client, directive: served(undefined, false), held: false, file }), []);
  assert.equal(posted.length, 1);
  const none = await answersStep({ client, directive: served(null), held: false, file: { questions: [], domains: [] } });
  assert.match(none.at(-1), /No buyer question is on file/);
  const failing = { async answers() { throw new Error('down'); } };
  assert.match((await answersStep({ client: failing, directive: served(null), held: false, file })).at(-1), /^Could not ask AEO-Engine/);
});

test('the 1.26.0 detail is counted and never quoted, only when it is served, and nothing waits in silence', async () => {
  const standing = { request: { state: 'open', questions: 2 }, kits: [{ kit_id: 'k1', title: 'Secret kit title' }], cited_pages: [{ url: 'https://one.example/a' }, { url: 'https://two.example/b' }] };
  const directive = d => ({ features: { ai_answers: true, ai_answers_detail: d }, ai_answers: { standing } });
  assert.deepEqual(detailLines(directive(false)), []);
  assert.deepEqual(detailLines({ features: { ai_answers_detail: true }, ai_answers: { standing: { kits: [], cited_pages: 'x' } } }), []);
  assert.deepEqual(detailLines({ features: { ai_answers_detail: true } }), []);
  const lines = await answersStep({ client: {}, directive: directive(true), held: false, file });
  assert.match(lines[1], /has 1 win kit for Legibility/);
  assert.match(lines[2], /names 2 cited pages worth/);
  assert.doesNotMatch(lines.join(' '), /Secret|example/);
});

test('only a real date and consistent counts can reach the public answers line', () => {
  const good = { as_of:'2024-02-29T23:59:59Z', asked:1, cited_first:0 };
  assert.match(answersLine({ latest:good }),/0 of 1 question, 29 Feb/);
  assert.match(answersLine({tracked:true}),/tracked, not asked/);
  assert.match(answersLine({ request:{ state:'open',questions:2 } }),/tracks 2 questions/);
  for (const patch of [{ as_of:null },{ as_of:'private-canary' },{ as_of:'2026-02-29' },{ as_of:'2026-12-23 private-canary' },
    { asked:'private-canary' }, { cited_first:-1 }, { cited_first:2 }, { asked:2.5 }]) {
    assert.equal(answersLine({ latest:{ ...good,...patch } }),'AI answers: standing unavailable.');
  }
  assert.equal(answersLine({ request:{state:'open',questions:'private-canary'} }),'AI answers: standing unavailable.');
});

test('missing standing or uncertain permission holds an AEO request, and a reply can never echo free text', async () => {
  let calls = 0;
  const client = { async answers() { calls++; return { questions:'private-canary' }; } };
  for (const directive of [served(undefined),served([]),{ ai_answers:{} },served({}),served({request:false})]) {
    await answersStep({ client,directive,held:false,file });
  }
  for (const held of [undefined,null,true]) await answersStep({client,directive:served(null),held,file});
  assert.equal(calls,0);
  const lines = await answersStep({ client,directive:served(null),held:false,file });
  assert.doesNotMatch(lines.join(' '),/private-canary|Asked AEO/);
  assert.equal(calls,1);
});

test('the configured questions tolerate malformed files, accept strings or question records and enforce caps', t => {
  const dir = mkdtempSync(join(tmpdir(),'growth-questions-'));
  t.after(() => rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const path = join(dir,'questions.json');
  const read = value => { writeFileSync(path,JSON.stringify(value)); return configured(path); };
  const empty = { questions:[],domains:[] };
  assert.deepEqual(configured(path),empty);
  assert.deepEqual(read(null),empty);
  assert.deepEqual(read({ questions:'corrupt',domains:{} }),empty);
  assert.deepEqual(read({ questions:[null,123456789,{},'too','a'.repeat(301),'Which   barcode?',{question:'Which barcode?'}] }),
    { questions:['Which barcode?'],domains:[] });
  const many = read({questions:Array.from({length:28},(_,i) => 'How does this work ' + i + '?'),
    domains:[7,'one.example','two.example','three.example','four.example','five.example','six.example']});
  assert.equal(many.questions.length,25);
  assert.equal(many.domains.length,5);
});

test('a refused feature, a foreign product, a late hold or a new tracking request blocks AEO writes', async () => {
  let calls = 0;
  const request = opts => answersStep({ held:false,directive:served(null),file,...opts,
    client:{ answers:async () => { calls++; return {questions:1}; },...opts.client } });
  const refused = { ...served(null),features:{ ai_answers:false } };
  const foreign = served({ product_slug:'elsewhere',tracked:true,request:null });
  for (const directive of [refused,foreign]) assert.deepEqual(await request({directive}),[]);
  for (const features of [null,{}, {ai_answers:false}]) assert.deepEqual(await request({features}),[]);
  const inconsistent = served({ product_slug:'legibility',request:null,latest:{as_of:'2026-12-22',asked:1,cited_first:2} });
  for (const directive of [null,refused,foreign,inconsistent,served({request:{state:'open'}}),served(undefined)]) {
    await request({client:{ directive:async () => ({directive}) }});
  }
  for (const cap of [{ activation:'held',features:access },{ activation:'active',features:{} },{}]) {
    await request({client:{ capabilities:async () => cap }});
  }
  await request({mayContinue:() => false});
  await request({mayContinue:undefined});
  await request({client:{ directive:async () => { throw Error('offline'); } }});
  assert.equal(calls,0);
  await request({directive:served({product_slug:'legibility',request:null})});
  assert.equal(calls,1);
});
