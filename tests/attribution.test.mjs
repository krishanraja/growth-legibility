// Untrusted inputs enter at the private snapshot boundary. All identifiers and touches below are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateSnapshot } from '../src/guards/wire.mjs';
import { buildReport, engineReport, publicSummary } from '../src/orchestrator.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const policy = json('../config/policy.json');
const at = '2026-10-18T12:00:00Z';
const key = c => 'key_' + c.repeat(64);
const touch = {
  invitation_id:'legibility:synthetic-private-touch', utm_source:'synthetic-private-source',
  utm_medium:'directory', utm_campaign:'synthetic-v1', referrer_host:'directory.example',
  directory:'smithery', client:null, touched_at:'2026-10-01T09:58:00.000Z',
};
function input() {
  const s = json('../fixtures/snapshot.json');
  for (const a of s.accounts) a.attribution = { enrolment:null, first_key:null };
  s.accounts[0].attribution = { enrolment:{ ...touch }, first_key:{ ...touch, client:'Synthetic MCP/1' } };
  for (const r of s.reads) r.key_id = key(({ 'builder-a':'a', 'builder-b':'b', 'qa-bot':'c' })[r.account_id]);
  return s;
}
const score = s => buildReport(s, policy, at, 'e'.repeat(64));
const metrics = s => score(s).scorecard.metrics;

test('attribution is one optional field set and never escapes in reports, summaries or protocol rows', () => {
  const plain = json('../fixtures/snapshot.json');
  const richer = input();
  assert.doesNotThrow(() => validateSnapshot(richer, at));
  const before = score(plain), after = score(richer);
  assert.notEqual(before.run_id, after.run_id, 'bind the optional evidence into the source seal');
  assert.deepEqual(after.scorecard.metrics.weekly_builders, before.scorecard.metrics.weekly_builders);
  assert.equal(before.scorecard.metrics.weekly_trusted_keys.value, null);
  assert.match(before.scorecard.metrics.weekly_trusted_keys.reason, /not provided/);
  const envelope = engineReport(after, { runId:'legibility:2026-10-18:run:touches' });
  for (const value of [after, publicSummary(after), envelope]) {
    const bytes = JSON.stringify(value);
    for (const marker of [touch.invitation_id, touch.referrer_host, touch.utm_source, 'Synthetic MCP/1', key('a')]) {
      assert.ok(!bytes.includes(marker), 'a private attribution marker escaped');
    }
  }
  assert.ok(envelope.activity.some(a => a.line.includes('counted per canonical account')));
  // The app can independently derive a channel label from the same landing. That label is private.
  richer.accounts[0].acquisition_source = 'utm:' + touch.utm_source;
  const labelled = score(richer);
  assert.ok(labelled.scorecard.channels.some(c => c.source === 'utm:' + touch.utm_source));
  assert.ok(!JSON.stringify(publicSummary(labelled)).includes(touch.utm_source));
  assert.ok(!JSON.stringify(engineReport(labelled, { runId:'legibility:2026-10-18:run:label' })).includes(touch.utm_source));
  assert.ok(!JSON.stringify(labelled).includes(touch.invitation_id));
});

test('partial field sets, extra keys and attribution strings outside the closed contract are refused', () => {
  const invalid = [
    s => { delete s.accounts[2].attribution; },
    s => { delete s.reads[0].key_id; },
    s => { s.accounts[0].attribution = null; },
    s => { delete s.accounts[0].attribution.first_key; },
    s => { s.accounts[0].attribution.tracking = true; },
    s => { delete s.accounts[0].attribution.enrolment.utm_campaign; },
    s => { s.accounts[0].attribution.first_key.extra = true; },
    s => { s.accounts[0].attribution.enrolment.client = 'synthetic'; },
    s => { s.accounts[2].attribution.first_key = { ...touch }; },
  ];
  for (const edit of invalid) {
    const s = input(); edit(s);
    assert.throws(() => validateSnapshot(s, at), /invalid_contract:/);
  }
  for (const [name, values] of Object.entries({
    touched_at:[null, '2026-10-20T00:00:00Z', '2026-10-02', '2026-10-01T09:58:00.000001Z'],
    invitation_id:['other:opaque', 'legibility:' + 'x'.repeat(111), 42],
    utm_source:['https://private.example/path', '192.0.2.20', 'x'.repeat(101), {}],
    utm_medium:['campaign name', 'a' + '@' + 'test.invalid'], utm_campaign:['not/lowercase', 'lgk_' + 'a'.repeat(35)],
    referrer_host:['192.0.2.25', '0123456789.example', 'example.org/search', 'example.org?q=1', 'https://example.org', '.invalid', '-bad.example'],
    directory:['custom', ''], client:['https://private.example', 'abc 192.0.2.2', '2001:db8::1', 'client 123 456 7890', 'Bearer example', 1],
  })) for (const value of values) {
    const s = input();
    s.accounts[0].attribution.first_key[name] = value;
    assert.throws(() => validateSnapshot(s, at), /invalid_contract:attribution_/, name);
  }
  for (const invalid of ['', 'key_guess', 'key_' + 'a'.repeat(63), key('A'), [key('a')], 'lgk_' + 'x'.repeat(31)]) {
    const s = input(); s.reads[0].key_id = invalid;
    assert.throws(() => validateSnapshot(s, at), /invalid_contract:read_key/);
  }
});

test('an opaque key can span explicit aliases only, and an unknown key never becomes a builder or a zero', () => {
  const s = input();
  const read = { ...s.reads[0], occurred_at:'2026-10-17T09:00:00.000Z', product_present:true, confidence:0.7, failure_reason:null };
  s.reads = [read, { ...read, id:'other', interface:'mcp', key_id:key('b') }, { ...read, id:'extra' }];
  assert.equal(metrics(s).weekly_builders.value, 1);
  assert.equal(metrics(s).weekly_trusted_keys.value, 2);
  s.reads[2].account_id = 'builder-b';
  assert.throws(() => score(s), /read_key_owner/);
  s.accounts[1].canonical_id = s.accounts[0].id;
  assert.equal(metrics(s).weekly_builders.value, 1);
  assert.equal(metrics(s).weekly_trusted_keys.value, 2);
  s.reads[2].key_id = null;
  assert.equal(metrics(s).weekly_builders.value, 1);
  assert.equal(metrics(s).weekly_trusted_keys.value, null);
  assert.match(metrics(s).weekly_trusted_keys.reason, /missing/i);
  s.reads[2].confidence = 0.69;
  assert.equal(metrics(s).weekly_trusted_keys.value, 2);
  s.coverage.reads = false;
  assert.equal(metrics(s).weekly_trusted_keys.value, null);
  s.coverage.reads = true;
  s.reads = [];
  assert.equal(metrics(s).weekly_trusted_keys.value, 0);
});

test('a declared failure with an otherwise trusted result is contradictory evidence', () => {
  for (const s of [input(), json('../fixtures/snapshot.json')]) {
    Object.assign(s.reads[0], { product_present:true, confidence:0.9, calibration_version:'calibrated', failure_reason:'http_503' });
    assert.throws(() => score(s), /read_conflicting_success/);
    s.reads[0].product_present = false;
    assert.doesNotThrow(() => score(s));
  }
});
