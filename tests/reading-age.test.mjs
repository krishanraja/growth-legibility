// The stale alarm (src/lib/reading-age.mjs; docs/FAILURES.md F71): a run that could not read the weekly count of builders
// says first how old the last reading is and why; `npm run check` warns and never fails. Offline, invented figures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { READING_MAX_DAYS, readingAge, readingAgeText, whyNotRead } from '../src/lib/reading-age.mjs';
import { parseReading, readRepoState } from '../src/lib/engine-state.mjs';
import { sha256, validateEngineReport } from '../src/guards/wire.mjs';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { DIRECTIVE, REPORT_SCHEMA, schemaErrors, standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const AT = '2026-10-18T12:00:00Z';
const HELD = { state:'held', reason:'local_flag_held' }, ACTIVE = { state:'active', reason:null };
const repoWith = reading => ({ northStar:null, obsessions:null, getGoing:null, now:null, reading });

async function run(t, env, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-age-'));
  const db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { db.close(); rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const result = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:json('../config/policy.json'), corpusSha:'a'.repeat(64), at:AT,
    invocation:'local0age', synthetic:true, revision:'f'.repeat(40), clock:() => AT, activation:HELD, ...extra });
  return { ...result, stored:env.reports.get(result.summary.run_id) };
}

test('a reading eight days old is the first line of a held report, with why it is old; one seven days old says nothing', async t => {
  const { summary, stored } = await run(t, await standIn(t), { repo:repoWith({ value:4, as_of:'2026-10-10' }) });
  assert.equal(stored.activity[0].line, 'The weekly count of builders is 8 days old: it was 4 when last read on 10 October 2026. It says nothing about this week. '
    + 'This run could not read it again: no copy of the app\'s records reached it. The engine is held, so nothing wakes it to read the number each day.');
  assert.deepEqual(summary.reading, { state:'stale', days:8 });
  assert.deepEqual(stored.holds.map(h => h.reason), ['engine_held'], 'the age is said, never a second hold');
  assert.deepEqual(stored.proposals, []);
  assert.doesNotThrow(() => validateEngineReport(stored));
  assert.deepEqual(schemaErrors(stored, REPORT_SCHEMA), []);

  const fresh = await run(t, await standIn(t), { repo:repoWith({ value:4, as_of:'2026-10-11' }) });
  assert.deepEqual(fresh.summary.reading, { state:'current', days:7 });
  assert.ok(!fresh.stored.activity.some(a => /weekly count of builders is/.test(a.line)));
});

test('a run that measures the count says no age, and an old copy of the records or an unreadable count does not pass as a reading', async t => {
  const repo = repoWith({ value:4, as_of:'2026-09-01' });
  const snapshot = json('../fixtures/snapshot.json');
  const measured = await run(t, await standIn(t), { repo, activation:ACTIVE, loadSnapshot:() => structuredClone(snapshot) });
  assert.deepEqual(measured.summary.reading, { state:'current', days:0 });
  assert.ok(!measured.stored.activity.some(a => /days old/.test(a.line)));

  const blind = structuredClone(snapshot); blind.coverage.reads = false;
  const unread = await run(t, await standIn(t), { repo, loadSnapshot:() => blind });
  assert.equal(unread.summary.reading.state, 'stale');
  assert.match(unread.stored.activity[0].line, /^The weekly count of builders is 47 days old: .* This run could not read it again: .*reads/i);

  assert.equal(whyNotRead({ old:true, metric:{ value:4 } }), 'the copy of the app\'s records it was given is itself too old.');
  assert.equal(whyNotRead({ holds:[{ reason:'export_timeout', detail:'The app did not answer the export within 20 seconds.' }] }), 'The app did not answer the export within 20 seconds.');
});

test('no reading, a malformed one or one dated in the future is unknown, never fresh', () => {
  const unknown = { state:'unknown', days:null, value:null, as_of:null };
  assert.deepEqual(readingAge({ reading:null, at:AT }), unknown);
  assert.deepEqual(readingAge({ reading:{ value:4, as_of:'2026-10-19' }, at:AT }), unknown);
  assert.match(readingAgeText(unknown), /no dated reading of it is recorded/);
  assert.equal(readingAge({ reading:{ value:0, as_of:'2026-10-18' }, at:AT }).state, 'current');
  assert.equal(READING_MAX_DAYS, 7);
  const state = body => `# Now\n<!-- north-star-state ${body} --> **North Star number.**\n`;
  assert.deepEqual(parseReading(state('{"current":0,"current_as_of":"2026-11-14"}')), { value:0, as_of:'2026-11-14' });
  for (const bad of ['{"current":null,"current_as_of":"2026-11-14"}', '{"current":-1,"current_as_of":"2026-11-14"}', '{"current":3,"current_as_of":"2026-02-30"}', '{"current":3}', '{']) assert.equal(parseReading(state(bad)), null, bad);
  assert.equal(parseReading(null), null);
  assert.ok(readRepoState(fileURLToPath(new URL('..', import.meta.url))).reading, 'NOW.md in this repository carries a reading the engine can date');
});

test('Krish\'s own instruction stays first and the age comes straight after it', async t => {
  const directive = { ...DIRECTIVE, schema_version:'1.20.0', features:{ engine_state:true, krish_instruction:true },
    krish_instruction:{ id:`ki_${'a1'.repeat(12)}`, words:'Synthetic words.', given_at:'2026-10-18T09:00:00.000Z', given_by:'krish', supersedes:null } };
  const { stored } = await run(t, await standIn(t, { engineState:true, directive }), { repo:repoWith({ value:4, as_of:'2026-10-01' }) });
  assert.match(stored.activity[0].line, /^Received Krish's instruction /);
  assert.match(stored.activity[1].line, /^The weekly count of builders is 17 days old/);
});

test('npm run check warns about an old reading, as an Actions annotation in CI, and still passes', () => {
  const { as_of } = readRepoState(fileURLToPath(new URL('..', import.meta.url))).reading;
  const check = (days, env = {}) => spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check.mjs', import.meta.url))],
    { encoding:'utf8', env:{ ...process.env, GITHUB_ACTIONS:'', CHECK_NOW:new Date(Date.parse(`${as_of}T12:00:00Z`) + days * 86_400_000).toISOString(), ...env } });
  const old = check(8);
  assert.equal(old.status, 0, old.stderr);
  assert.match(old.stdout, /^WARN: The weekly count of builders is 8 days old/m);
  assert.match(old.stdout, /^PASS: /m);
  assert.doesNotMatch(check(7).stdout, /weekly count of builders/);
  assert.match(check(8, { GITHUB_ACTIONS:'true' }).stdout, /^::warning title=North Star number::The weekly count/m);
});

test('released, an old reading is also Control Center own hold for it, and a held report keeps its one hold', async t => {
  const old = { value:7, as_of:'2026-10-10' }, release = { activation:ACTIVE, repo:repoWith(old) };
  const { stored } = await run(t, await standIn(t, { forecast:true }), release);
  const stale = stored.holds.filter(h => h.reason === 'reading_stale');
  assert.equal(stored.schema_version, '1.62.0');
  assert.deepEqual(stale.map(h => [h.objective_key, h.age_days]), [['weekly_builders', 8]]);
  assert.match(stale[0].detail, /8 days old/);
  const never = await run(t, await standIn(t, { forecast:true }), { ...release, repo:repoWith(null) });
  assert.equal(never.stored.holds.find(h => h.reason === 'reading_stale').age_days, null);
  const held = await run(t, await standIn(t, { forecast:true }), { repo:repoWith(old) });
  assert.deepEqual(held.stored.holds.map(h => h.reason), ['engine_held']);
  const before = await run(t, await standIn(t), release);
  assert.ok(!before.stored.holds.some(h => h.reason === 'reading_stale'));
  assert.notEqual(before.stored.schema_version, '1.62.0');
  const change = holds => { const { payload_sha256, ...body } = { ...stored, holds }; return { ...body, payload_sha256:sha256(body) }; };
  assert.throws(() => validateEngineReport(change([{ reason:'reading_stale', detail:null }])), /engine_hold_reading_stale/);
  assert.throws(() => validateEngineReport(change([stale[0], { reason:'other', detail:null, age_days:1 }])), /engine_hold/);
});
