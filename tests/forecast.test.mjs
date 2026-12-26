// The weekly forecast (src/lib/forecast.mjs; GET-GOING, L2; FAILURES F77, F78). Synthetic only: invented builders and counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256, validateEngineEnvelope, validateForecast } from '../src/guards/wire.mjs';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter } from '../src/transport.mjs';
import { operate } from '../src/operate.mjs';
import { exportClient, exportWindow } from '../src/lib/export-client.mjs';
import { forecastWeek, observedRates, project, readForecastConfig, withForecast } from '../src/lib/forecast.mjs';
import { measure } from '../src/stages/measure.mjs';
import { DIRECTIVE, ccForecastRefusal, standIn } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = () => json('../config/policy.json');
const AT = '2027-01-13T12:00:00Z', MONDAY = Date.parse('2027-01-11T00:00:00Z'), DAY = 86_400_000;
const LADDER = { metric:'Builders', target:300, deadline:'2027-02-01', ladder:[['2027-01-04', 3], ['2027-01-11', 6], ['2027-01-18', 11], ['2027-01-25', 17], ['2027-02-01', 25]] };
// weeks[i] are the builders with a trusted read i weeks ago; the earliest is only there to say who had been seen before.
function snapshot(weeks, over = {}) {
  const ids = [...new Set(weeks.flat())];
  const base = json('../fixtures/snapshot.json');
  return { ...base, captured_at:AT, window:{ start:new Date(MONDAY - 35 * DAY).toISOString(), end:AT, complete:true }, candidates:[], events:[], settlements:[], billing:[], feedback:[], partners:[], opportunities:[],
    accounts:ids.map(id => ({ ...base.accounts[0], id, is_internal:id.startsWith('own'), enrolled_at:'2026-11-01T00:00:00Z', api_key_created_at:null, production_agent:false })),
    reads:weeks.flatMap((list, i) => list.map(id => ({ ...base.reads[0], id:`${id}-${i}`, account_id:id, occurred_at:new Date(MONDAY - i * 7 * DAY + DAY).toISOString(), interface:'api', product_present:true, confidence:0.95, calibration_version:'synthetic-v1' }))), ...over };
}
// Week by week, newest first: 1 back and 1 new so far; then four whole weeks; then the lead-in.
const WEEKS = [['a', 'f'], ['a', 'b', 'e'], ['a', 'd'], ['b', 'c'], ['a', 'own1'], ['a', 'b']];
const ask = (history, extra = {}) => forecastWeek({ history, at:AT, policy:policy(), northStar:LADDER, ...extra });

test('the rates are counted from whole weeks, by hand: new builders a week and the share who come back', () => {
  const r = observedRates(snapshot(WEEKS), { at:AT, policy:policy(), weeks:4 });
  // Seen before each whole week: 2, 2, 3, 4 = 11 chances; back in it: 1, 1, 1, 2 = 5. New: 0, 1, 1, 1 = 3.
  assert.deepEqual(r, { ok:true, first_reads:0.75, share:5 / 11, earlier:5, fresh:1, back:1 });
  assert.equal(measure(snapshot(WEEKS), AT, policy()).metrics.weekly_builders.value, r.fresh + r.back, 'the same count the engine reports');
});

test('a forecast says whether the present way reaches this week step, and what the ladder ends at', () => {
  const { forecast, line, rows } = ask(snapshot(WEEKS));
  assert.equal(ccForecastRefusal(forecast), null);
  assert.deepEqual([forecast.from, forecast.to, forecast.needed, forecast.happened, forecast.reaches], ['2027-01-11', '2027-01-17', 6, 2, 'no']);
  assert.deepEqual(forecast.inputs, [{ measure:'builders seen before who come back this week', needed:2, happened:1 }, { measure:'builders making a first trusted read this week', needed:4, happened:1 }]);
  assert.match(forecast.basis, /45 percent of the builders seen before .* step is 6\. The plan of 27 October assumed 45 percent/);
  assert.match(line, /first missed in the week of 11 January 2027/);
  assert.equal(rows.length, 4);
  const easy = ask(snapshot(WEEKS), { northStar:{ ...LADDER, ladder:[['2027-01-11', 2]] } });
  assert.equal(easy.forecast.reaches, 'yes');
  assert.match(easy.line, /every step to 1 February 2027 is reached/);
});

test('a blind input answers unknown, with the reason, and never a zero or a yes', () => {
  const short = snapshot(WEEKS); short.window.start = new Date(MONDAY - 7 * DAY).toISOString();
  const cases = [[null, /no reading of the app/], [short, /does not reach back 5 weeks/], [snapshot(WEEKS, { coverage:{ ...snapshot(WEEKS).coverage, reads:false } }), /not whole/], [snapshot(WEEKS, { window:{ ...snapshot(WEEKS).window, complete:false } }), /not whole/], [snapshot([['a'], [], [], [], [], []].map((w, i) => i === 1 ? ['b'] : w)), /too recently/]];
  for (const [history, why] of cases) {
    const { forecast, line, rows } = ask(history);
    assert.equal(forecast.reaches, 'unknown');
    assert.match(forecast.basis, why); assert.match(line, /cannot be forecast/);
    assert.deepEqual(rows, []);
  }
  assert.equal(ask(null).forecast.happened, null);
  assert.equal(ask(snapshot(WEEKS), { northStar:{ ...LADDER, ladder:[] } }).forecast.needed, null);
  assert.throws(() => validateForecast({ from:'2027-01-11', to:'2027-01-17', needed:6, happened:null, reaches:'no', basis:'x', inputs:[] }), /engine_forecast_blind/);
});

test('with nobody ever seen, the answer is a measured no and not an unknown', () => {
  const none = snapshot([[], [], [], [], [], []]);
  assert.equal(ask(none).forecast.reaches, 'no');
  assert.equal(ask(none).forecast.happened, 0);
  assert.match(ask(none).forecast.basis, /nobody had been seen before them/);
  assert.deepEqual(project({ ok:false }, { at:AT, northStar:LADDER }), []);
});

test('the settings must be whole, and the longer window reaches back five weeks', t => {
  assert.equal(readForecastConfig().weeks, 4);
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-forecast-')); t.after(() => rmSync(dir, { recursive:true, force:true }));
  writeFileSync(join(dir, 'f.json'), JSON.stringify({ ...readForecastConfig(), weeks:0 }));
  assert.throws(() => readForecastConfig(join(dir, 'f.json')), /forecast_config_invalid/);
  assert.equal(exportWindow(AT, policy(), 5).start, new Date(MONDAY - 35 * DAY).toISOString());
  assert.equal(exportWindow(AT, policy()).start, new Date(Date.parse(AT) - 7 * DAY).toISOString(), 'the number is still read over the same week');
});

async function run(t, { activation = { state:'active' }, long = 200, ...options } = {}) {
  const env = await standIn(t, { engineState:true, directive:{ ...DIRECTIVE, schema_version:'1.20.0', features:{ engine_state:true }, objectives:[...DIRECTIVE.objectives, { ...DIRECTIVE.objectives[0], key:'weekly_builders' }] }, ...options });
  const asked = [];
  const app = createServer((req, res) => {
    const q = new URL(req.url, 'http://127.0.0.1').searchParams, start = q.get('start'), end = q.get('end');
    asked.push(start);
    const s = snapshot(WEEKS), reads = s.reads.filter(r => r.occurred_at >= start && r.occurred_at < end);
    res.statusCode = asked.length > 1 ? long : 200; res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ export_version:'1.0.0', mode:'synthetic', captured_at:end, app_revision:'synthetic', window:{ start, end, complete:true }, coverage:{ accounts:true, reads:true, events:true, settlements:false },
      reconciliation:{ reads_metered:reads.length, reads_exported:reads.length }, accounts:s.accounts, reads, events:[], settlements:[] }));
  });
  await new Promise(r => app.listen(0, '127.0.0.1', r)); t.after(() => { app.closeAllConnections(); return new Promise(r => app.close(r)); });
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-forecast-')), db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); });
  const { summary } = await operate({ client:controlCenter({ token:env.token, base:env.base, testMode:true }), outbox:db, policy:policy(), corpusSha:'a'.repeat(64), at:AT, invocation:'local0forecast', synthetic:true,
    revision:'f'.repeat(40), clock:() => AT, activation, repo:{ northStar:LADDER, reading:null }, appExport:{ state:'ready', client:exportClient({ url:`http://127.0.0.1:${app.address().port}/export`, token:'synthetic-export-bearer', testMode:true }) } });
  assert.equal(summary.status, 'succeeded', JSON.stringify(summary));
  return { summary, asked, report:env.reports.get(summary.run_id) };
}
const builders = r => r.objectives.find(o => o.key === 'weekly_builders');

test('a held run never asks the app for the longer history and carries no forecast', async t => {
  for (const options of [{ activation:{ state:'held' } }, { capabilities:c => ({ ...c, activation:{ state:'held' } }) }]) {
    const { summary, asked, report } = await run(t, { forecast:true, ...options });
    assert.equal(asked.length, 1);
    assert.equal(summary.forecast.state, 'held');
    assert.ok(!report.activity.some(a => /orecast/.test(a.line)));
    assert.deepEqual(report.holds.map(h => h.reason), ['engine_held']);
  }
});

test('released, the forecast sits on the number where 1.62.0 is served, and is only a line where it is not', async t => {
  const on = await run(t, { forecast:true });
  assert.equal(on.asked.length, 2);
  assert.equal(on.report.schema_version, '1.62.0');
  assert.equal(builders(on.report).value, 2);
  assert.equal(builders(on.report).forecast.reaches, 'no');
  assert.deepEqual(on.summary.forecast, { state:'measured', reaches:'no' });
  const off = await run(t);
  assert.equal(off.report.schema_version, '1.20.0');
  assert.equal(builders(off.report).forecast, undefined);
  assert.ok(off.report.activity.some(a => /^Forecast for the week of 11 January 2027/.test(a.line)));
});

test('when the longer history cannot be read the forecast is unknown and the number itself is untouched', async t => {
  const { summary, report } = await run(t, { forecast:true, long:413 });
  assert.equal(builders(report).value, 2);
  assert.equal(builders(report).forecast.reaches, 'unknown');
  assert.equal(summary.forecast.state, 'unknown');
});

test('the wire refuses a forecast at another version, and 1.62.0 without one', async t => {
  const { report } = await run(t, { forecast:true });
  const again = body => { const { payload_sha256, ...rest } = body; return { ...rest, payload_sha256:sha256(rest) }; };
  assert.throws(() => validateEngineEnvelope(again({ ...report, schema_version:'1.20.0' })), /engine_objective/);
  assert.throws(() => validateEngineEnvelope(again({ ...report, objectives:report.objectives.map(({ forecast, ...o }) => o) })), /engine_report_1_62_0_without_forecast/);
  const bare = withForecast(again({ ...report, schema_version:'1.20.0', objectives:[] }), ask(null), { served:true });
  assert.equal(bare.schema_version, '1.20.0', 'no objective to sit on, so only the line');
});
