// AEO-Engine's win kits brought to Krish (src/lib/answer-kits.mjs), and the market watch (src/lib/market-watch.mjs); GET-GOING, L8a;
// FAILURES F81 to F83. Synthetic only: invented questions, pages and prices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate, privateFiles } from '../src/operate.mjs';
import { usableKit, withKit } from '../src/lib/answer-kits.mjs';
import { feedFacts, lastReadings, marketWatch, pageFacts, publicHttpsUrl, readWatch, robotsAllow } from '../src/lib/market-watch.mjs';
import { DIRECTIVE, standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const AT = '2026-10-19T05:10:00Z', HOSTS = ['legibility.io'];
const kit = (n = 1, over = {}) => ({ kit_id:`kit:legibility:0000000${n}`, v:1, product_slug:'legibility', query_id:'00000000-0000-4000-8000-000000000001', question:`Invented question ${n}?`, gap_class:'absent', priority:n,
  owned_by_platform:false, target:{ kind:'new_page', url:null, host:'legibility.io', suggested_path:`/answers/${n}` }, title:`Invented title ${n}`, capsule:{ rules:['Answer in the first sentence.'], must_cover:null }, h2s:['How it works'], beat:[],
  site_fixes:[{ gate:'g', host:'legibility.io', url:null, fix:'Serve the page without scripts.', owner_repo:null }], off_site:[], verify:{ engines:[], samples:3, success:'Named first in two of three answers.', recheck:'next run', baseline:'absent' }, evidence:['Asked on three assistants.'], ...over });

async function run(t, { kits = [kit(1), kit(2)], detail = true, activation = { state:'active' }, market, capabilities = c => c, ...options } = {}) {
  const features = { ai_answers:true, ...(detail ? { ai_answers_detail:true } : {}) };
  const env = await standIn(t, { directive:{ ...DIRECTIVE, features, ai_answers:{ standing:{ product_slug:'legibility', tracked:true, latest:null, request:{ state:'open', questions:2 }, kits, cited_pages:[] }, rule:'r' } },
    capabilities:c => capabilities({ ...c, schema_version:'1.26.0', schema_versions:['1.0.0', '1.26.0'], features:{ ...c.features, ...features } }), ...options });
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-kits-')), db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const out = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:json('../config/policy.json'), corpusSha:'a'.repeat(64), at:AT, invocation:'local00kits',
    synthetic:true, revision:'f'.repeat(40), clock:() => AT, activation, loadSnapshot:() => json('../fixtures/snapshot.json'), ...(market ? { market } : {}) });
  assert.equal(out.summary.status, 'succeeded', JSON.stringify(out.summary));
  return { ...out, env, report:env.reports.get(out.summary.run_id), pages:env.reports.get(out.summary.run_id).proposals.filter(p => p.proposal_id.startsWith('legibility:answer_page:')) };
}
const answered = (id, decision = 'declined') => ({ proposal_id:id, decision, decided_at:'2026-10-19T04:00:00.000Z', payload_sha256:'b'.repeat(64) });

test('the best kit he has not answered becomes one ask behind the strategy wall, and its words stay out of the log', async t => {
  const { summary, pages } = await run(t);
  assert.deepEqual(summary.answer_kits, { state:'proposed', kits:2, unusable:0, proposed:1 });
  assert.equal(pages.length, 1);
  assert.deepEqual([pages[0].proposal_id, pages[0].wall, pages[0].stage], ['legibility:answer_page:00000002', 'strategy', undefined]);
  assert.match(pages[0].exact_payload, /^Make a new page at legibility\.io\/answers\/2\.\nTitle: Invented title 2\n/);
  assert.match(pages[0].why, /It publishes nothing/);
  assert.ok(!/Invented/.test(JSON.stringify(summary)));
  const next = await run(t, { decisions:[answered('legibility:answer_page:00000002')] });
  assert.deepEqual(next.pages.map(p => p.proposal_id), ['legibility:answer_page:00000001']);
  const none = await run(t, { decisions:[answered('legibility:answer_page:00000002'), answered('legibility:answer_page:00000001', 'approved')] });
  assert.equal(none.summary.answer_kits.state, 'all_answered');
  const unread = withKit(none.report, { kits:[kit(1)], decisions:null, hosts:HOSTS, at:AT });
  assert.deepEqual([unread.summary.state, unread.envelope], ['decisions_unread', none.report], 'he may already have answered, so nothing is asked');
});

test('a held run brings no kit and reads no page, whoever holds it', async t => {
  for (const held of [{ activation:{ state:'held' } }, { capabilities:c => ({ ...c, activation:{ state:'held' } }) }]) {
    let asked = 0;
    const { summary, report, env, readings } = await run(t, { ...held, market:{ watch:[{ id:'a', kind:'page', url:'https://example.org/' }], fetcher:async () => { asked++; throw new Error('no'); } } });
    assert.equal(asked, 0);
    assert.equal(readings, null);
    assert.equal(summary.answer_kits.proposed, 0);
    assert.equal(summary.market_watch.state, 'held');
    assert.deepEqual(report.proposals, []);
    const reports = env.log.findIndex(l => l.route === '/reports' && l.method === 'POST');
    assert.ok(!env.log.slice(0, reports).some(l => l.route.startsWith('/decisions')), 'no decision is read before a held report');
  }
});

test('a kit that is not served, not ours, not whole or already unanswerable is never brought', async t => {
  assert.equal((await run(t, { detail:false })).summary.answer_kits.state, 'not_served');
  for (const over of [{ product_slug:'mindmake' }, { kit_id:'kit:mindmake:00000001' }, { owned_by_platform:true }, { question:'' }, { priority:-1 }, { target:{ ...kit().target, host:'example.org' } }, { target:{ ...kit().target, kind:'off_site_only' } },
    { target:{ kind:'update_page', url:'https://example.org/x', host:'legibility.io', suggested_path:null } }, { target:{ ...kit().target, suggested_path:null } }, { capsule:null }, { h2s:[7] }, { site_fixes:[{}] }, { verify:{} }, { evidence:'x' }]) assert.equal(usableKit(kit(1, over), HOSTS), false, JSON.stringify(over));
  assert.equal(usableKit(null, HOSTS), false);
  const fix = kit(3, { capsule:{ rules:['a'], must_cover:['The price.'] }, target:{ kind:'update_page', url:'https://legibility.io/docs', host:'legibility.io', suggested_path:null } });
  const { summary, pages } = await run(t, { kits:[kit(1, { v:2 }), fix] });
  assert.equal(summary.answer_kits.unusable, 1);
  assert.match(pages[0].exact_payload, /^Change the page at https:\/\/legibility\.io\/docs\./);
  assert.equal((await run(t, { kits:'x' })).summary.answer_kits.state, 'none');
});

// A tiny web: each address answers with [status, body].
const web = (pages, log = []) => async (url, init) => { log.push([url, init.redirect]); if (!(url in pages)) return new Response('', { status:404 }); const [status, body] = pages[url]; return new Response(status === 302 ? null : body, { status, headers:status === 302 ? { location:'https://example.net/' } : {} }); };
const LIST = [{ id:'one', kind:'page', url:'https://example.org/pricing' }, { id:'two', kind:'shop_feed', url:'https://shop.example.com/products.json' }];
const FEED = (price = '10.00') => JSON.stringify({ products:[{ handle:'a', variants:[{ price }] }, { handle:'b', variants:[] }] });
const watchOnce = (pages, over = {}) => marketWatch({ watch:LIST, client:{ capabilities:async () => ({ activation:'active' }) }, mayContinue:a => a === 'active', fetcher:web(pages), ...over });

test('the watch reads each listed page once, compares it with the last reading and names nobody', async () => {
  const log = [], pages = { 'https://example.org/pricing':[200, '<h1>Plans</h1><script>1</script><p>$20 a month</p>'], 'https://shop.example.com/products.json':[200, FEED()] };
  const first = await watchOnce(pages, { fetcher:web(pages, log) });
  assert.deepEqual(first.summary, { state:'read', read:2, unread:0, changed:0, first:2 });
  assert.equal(log.length, 4); assert.ok(log.every(([, redirect]) => redirect === 'manual'));
  assert.deepEqual(first.readings[0].prices, ['$20']); assert.equal(first.readings[1].products, 2);
  const same = await watchOnce(pages, { last:first.readings });
  assert.equal(same.summary.changed, 0);
  const moved = await watchOnce({ ...pages, 'https://shop.example.com/products.json':[200, FEED('9.00')], 'https://example.org/pricing':[302, ''] }, { last:first.readings });
  assert.deepEqual(moved.summary, { state:'read', read:1, unread:1, changed:1, first:0 });
  assert.match(moved.line, /read 1 of 2 public pages\. 1 changed since the last reading\. 1 could not be read, so whether they changed is unknown\./);
  assert.ok(!/example|one|two/.test(moved.line.replace('Market watch', '')));
  assert.deepEqual(moved.readings[0], first.readings[0], 'an unread page keeps its last reading');
});

test('a site that asks not to be read is left alone, and every failure is unread with a reason', async () => {
  const reason = async pages => (await watchOnce(pages)).readings.map(r => r.reason);
  assert.deepEqual(await reason({ 'https://example.org/robots.txt':[200, 'User-agent: *\nDisallow: /'], 'https://shop.example.com/robots.txt':[503, ''] }), ['not_allowed', 'rules_unread']);
  assert.deepEqual(await reason({ 'https://example.org/pricing':[200, '<script>x</script>'], 'https://shop.example.com/products.json':[200, '{}'] }), ['no_words', 'not_a_feed']);
  assert.deepEqual(await reason({ 'https://example.org/pricing':[200, 'x'.repeat(2_000_001)], 'https://shop.example.com/products.json':[200, 'no'] }), ['too_large', 'not_a_feed']);
  assert.deepEqual(await reason({ 'https://example.org/pricing':[500, 'Something went wrong'], 'https://shop.example.com/products.json':[403, FEED()] }), ['unavailable', 'unavailable']);
  assert.deepEqual((await watchOnce({}, { fetcher:async () => { throw new Error('down'); } })).readings.map(r => r.reason), ['unreachable', 'unreachable']);
  const rules = 'User-agent: other\nDisallow: /\nUser-agent: *\nDisallow: /private\nAllow: /private/open # note\nDisallow: /*.pdf$\n\nnonsense';
  assert.deepEqual(['/', '/private/x', '/private/open/y', '/a.pdf', '/a.pdfx'].map(p => robotsAllow(rules, p)), [true, false, true, false, true]);
  assert.throws(() => pageFacts(''), /no_words/); assert.throws(() => feedFacts('['), /not_a_feed/);
});

test('an empty list or a hold asks for nothing, and only a rejected bearer stops the run', async () => {
  const never = async () => { throw new Error('asked'); };
  assert.equal((await marketWatch({ watch:[], client:{ capabilities:never } })).summary.state, 'nothing_listed');
  assert.equal((await watchOnce({}, { mayContinue:() => false, fetcher:never })).summary.state, 'held');
  assert.equal((await watchOnce({}, { client:{ capabilities:never }, fetcher:never })).summary.state, 'held');
  await assert.rejects(watchOnce({}, { client:{ capabilities:async () => { throw Object.assign(new Error('refused'), { code:'receiver_unauthorized' }); } } }), /refused/);
});

test('the list on file is empty, and only a public https page can be listed', t => {
  assert.deepEqual(readWatch(), []);
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-watch-')); t.after(() => rmSync(dir, { recursive:true, force:true }));
  const file = join(dir, 'w.json'), put = v => { writeFileSync(file, JSON.stringify(v)); return file; };
  assert.equal(readWatch(put({ schema_version:1, watch:LIST })).length, 2);
  for (const watch of [[LIST[0], LIST[0]], [{ ...LIST[0], kind:'inbox' }], [{ ...LIST[0], note:'x' }], [{ ...LIST[0], url:'http://example.org/' }], 'x']) assert.throws(() => readWatch(put({ schema_version:1, watch })), /market_watch_config_invalid/);
  for (const url of ['https://127.0.0.1/', 'https://localhost/', 'https://a.internal/', 'https://u:p@example.org/', 'https://example.org:8443/', 'nonsense']) assert.equal(publicHttpsUrl(url), false, url);
  assert.equal(lastReadings(join(dir, 'none.json')), null); assert.equal(lastReadings(put({})), null); assert.deepEqual(lastReadings(put([])), []);
});

test('released with a page listed, the report carries counts and the readings stay in the private spool', async t => {
  const { report, readings, summary } = await run(t, { kits:[], market:{ watch:[LIST[0]], fetcher:web({ 'https://example.org/pricing':[200, 'Plans from $20'] }) } });
  assert.ok(report.activity.some(a => /^Market watch: read 1 of 1 public page\./.test(a.line)));
  assert.ok(!JSON.stringify([report.activity, summary]).includes('example.org/pricing'));
  assert.deepEqual(privateFiles({ summary, privateReport:null, outcomes:null, readings }).map(([name]) => name), ['market-watch.json']);
});
