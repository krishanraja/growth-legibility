// Guards on the one Control Center client (src/transport.mjs) and the delivery journal (src/outbox.mjs).
// Offline: every receiver here is a loopback server in this process, and each journal lives under the OS temp directory.
// Synthetic only: no real person, address or credential. The bearer is the stand-in's synthetic canary and is never printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Outbox } from '../src/outbox.mjs';
import { controlCenter, deliver } from '../src/transport.mjs';
import { buildReport, engineReport, protocolRunId } from '../src/orchestrator.mjs';
import { standIn, DIRECTIVE, PREFIX, TOKEN } from './standin.mjs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const CAP = 20 * 1024 * 1024;
const CAPABILITIES = { schema_version:'1.2.0', schema_versions:['1.0.0', '1.1.0', '1.2.0'], engine_id:'growth-legibility', product_slug:'legibility', idempotency:true, activation:{ state:'active', activated_on:'2026-10-18' }, features:{ directive:true } };
const AT = '2026-10-19T05:10:00Z';
const ATTEMPT_ID = 'legibility:2026-10-19:operate:guardtest';
const started = () => ({ attempt_id:ATTEMPT_ID, command:'operate', run_id:null, status:'started', phase:'start', error_code:null, started_at:AT });
const finished = status => ({ ...started(), status, phase:'report', error_code:status === 'failed' ? 'receiver_unauthorized' : null, finished_at:AT });

// Windows will not delete a file that is still open, and once one after() hook throws node:test skips the rest, so a
// loopback server is left listening and the test process never exits. So the journal closes before its folder is
// removed, and removal retries and never throws: a temp folder left behind is harmless, a hung suite is not.
function removeQuietly(dir) {
  try { rmSync(dir, { recursive:true, force:true, maxRetries:5, retryDelay:100 }); } catch {}
}
function outbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'growth-legibility-guards-'));
  const db = new Outbox(join(dir, 'outbox.sqlite'));
  t.after(() => { try { db.close(); } catch {} removeQuietly(dir); });
  return db;
}
function report() {
  const r = buildReport(json('../fixtures/snapshot.json'), json('../config/policy.json'), '2026-10-18T12:00:00Z', 'a'.repeat(64));
  return engineReport(r, { runId:protocolRunId('run', r.observed_at, r.run_id.slice(3, 19)) });
}

// A scripted loopback receiver. respond() returns { status, body, type, headers }, { drop:true } to cut the
// connection without an answer, or nothing to leave the request hanging until the test ends.
async function scripted(t, respond) {
  const log = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    const route = req.url.startsWith(PREFIX) ? req.url.slice(PREFIX.length) : req.url;
    const entry = { method:req.method, route, body };
    log.push(entry);
    const out = await respond(entry, log);
    if (!out) return;
    if (out.drop) { req.socket.destroy(); return; }
    res.statusCode = out.status;
    res.setHeader('content-type', out.type ?? 'application/json');
    for (const [k, v] of Object.entries(out.headers ?? {})) res.setHeader(k, v);
    res.end(typeof out.body === 'string' ? out.body : JSON.stringify(out.body ?? {}));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  return { activation:{ state:'active' }, base:`http://127.0.0.1:${server.address().port}`, token:TOKEN, testMode:true, log };
}
const steps = log => log.map(x => `${x.method} ${x.route.replace(/^\/(attempts|reports)\/.+$/, '/$1/:id')}`);
const client = env => controlCenter({ token:env.token, base:env.base, testMode:true });
const codeOf = promise => promise.then(() => 'resolved', e => e.code);

// Settles to what the promise gave, or to 'hung' after ms, and clears its own timer.
function within(promise, ms) {
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(resolve, ms, 'hung'); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

// ---- 1. The attempt journal (src/transport.mjs:62-84): read back at :78 before the one more write at :81.

// src/transport.mjs:70 and :78-79: a write whose answer is lost is read back, and a stored copy counts as written.
test('an attempt write whose answer is lost is read back, and a stored copy is taken as written with no second write', async t => {
  let stored = null;
  const env = await scripted(t, ({ method, body }) => {
    if (method === 'POST') { stored = JSON.parse(body); return { drop:true }; }
    return stored ? { status:200, body:{ ok:true, attempt:stored } } : { status:404, body:{ error:'not_found' } };
  });
  const result = await client(env).postAttempt(started());
  assert.deepEqual(result, { replayed:true });
  assert.deepEqual(steps(env.log), ['POST /attempts', 'GET /attempts/:id']);
});

// src/transport.mjs:71 and :78-82: an unconfirmed failure (503) is read back first, and only then written once more.
// Control Center's real answer, 31 December 2026: it stores a started attempt with finished_at null, and the engine read
// that as a different record and stopped its first run after its release before it began.
test('a started attempt answered with finished_at null is the one sent, on the write and on the readback', async t => {
  const env = await scripted(t, ({ body }) => ({ status:200, body:{ ok:true, attempt:{ ...JSON.parse(body), finished_at:null } } }));
  assert.deepEqual(await client(env).postAttempt(started()), { replayed:false });
  assert.deepEqual(steps(env.log), ['POST /attempts']);
  let stored = null;
  const lost = await scripted(t, ({ method, body }) => {
    if (method === 'POST') { stored = { ...JSON.parse(body), finished_at:null }; return { status:503, body:{ error:'busy' } }; }
    return { status:200, body:{ ok:true, attempt:stored } };
  });
  assert.deepEqual(await client(lost).postAttempt(started()), { replayed:true });
  assert.deepEqual(steps(lost.log), ['POST /attempts', 'GET /attempts/:id']);
});

test('finished_at null on a finished attempt, or any other change to a started one, is still refused', async t => {
  for (const [sent, patch] of [[finished('succeeded'), { finished_at:null }], [started(), { finished_at:null, phase:'other' }], [started(), { finished_at:AT }]]) {
    const env = await scripted(t, ({ method, body }) => method === 'POST'
      ? { status:200, body:{ ok:true, attempt:{ ...JSON.parse(body), ...patch } } } : { status:404, body:{ error:'not_found' } });
    assert.equal(await codeOf(client(env).postAttempt(sent)), 'attempt_unconfirmed', JSON.stringify(patch));
  }
});

test('an attempt write the receiver did not take is read back before the one more write it is allowed', async t => {
  let posts = 0;
  const env = await scripted(t, ({ method, body }) => {
    if (method === 'POST') return ++posts === 1 ? { status:503, body:{ error:'busy' } } : { status:200, body:{ ok:true, attempt:JSON.parse(body) } };
    return { status:404, body:{ error:'not_found' } };
  });
  const result = await client(env).postAttempt(started());
  assert.deepEqual(result, { replayed:false });
  assert.deepEqual(steps(env.log), ['POST /attempts', 'GET /attempts/:id', 'POST /attempts']);
});

// src/transport.mjs:80, with the stand-in's 409 for a different terminal record (tests/standin.mjs:67):
// a 409 is read back, and when the stored record is not ours it stops as a conflict with no second write.
test('a 409 on the attempt route is read back and stops as attempt_conflict without writing again', async t => {
  const env = await standIn(t);
  const c = controlCenter({ token:env.token, base:env.base, testMode:true });
  await c.postAttempt(started());
  await c.postAttempt(finished('failed'));
  const before = env.log.length;
  assert.equal(await codeOf(c.postAttempt(finished('succeeded'))), 'attempt_conflict');
  const after = steps(env.log.slice(before));
  assert.deepEqual(after, ['POST /attempts', 'GET /attempts/:id']);
  assert.equal(env.attempts.get(ATTEMPT_ID).status, 'failed');
});

// src/transport.mjs:80 (first.status === 409): a 409 stops even when the readback finds nothing to compare.
test('a 409 on the attempt route stops as a conflict even when the readback finds no record', async t => {
  const env = await scripted(t, ({ method }) => method === 'POST' ? { status:409, body:{ error:'attempt_conflict' } } : { status:404, body:{ error:'not_found' } });
  assert.equal(await codeOf(client(env).postAttempt(finished('succeeded'))), 'attempt_conflict');
  assert.deepEqual(steps(env.log), ['POST /attempts', 'GET /attempts/:id']);
});

// src/transport.mjs:66, :73, :76 and :83: a 200 that does not echo this attempt is not confirmation; after one
// readback and one more write that is still unconfirmed, the attempt fails as attempt_unconfirmed.
test('a green answer that does not echo the attempt is unconfirmed, read back, written once more and then refused', async t => {
  const env = await scripted(t, ({ method, body }) => {
    if (method === 'POST') { const a = JSON.parse(body); return { status:200, body:{ ok:true, attempt:{ ...a, status:'unknown' } } }; }
    return { status:404, body:{ error:'not_found' } };
  });
  assert.equal(await codeOf(client(env).postAttempt(finished('succeeded'))), 'attempt_unconfirmed');
  assert.deepEqual(steps(env.log), ['POST /attempts', 'GET /attempts/:id', 'POST /attempts']);
});

// ---- 2. Redirects, the size cap and JSON only (src/transport.mjs:8-18, :36).

// src/transport.mjs:36 (redirect:'error') and :39: a redirect is never followed; it fails as transport uncertain.
test('a redirect from the receiver is refused and never followed', async t => {
  const env = await scripted(t, ({ route }) => route === '/capabilities'
    ? { status:302, headers:{ location:`${PREFIX}/moved` }, body:'' }
    : { status:200, body:CAPABILITIES });
  assert.equal(await codeOf(client(env).capabilities()), 'receiver_transport_uncertain');
  assert.deepEqual(steps(env.log), ['GET /capabilities']);
});

// src/transport.mjs:17: a body over 20 MiB fails closed as receiver_response_too_large; one at exactly 20 MiB is read.
test('a response body over the 20 MiB cap fails closed, and one at the cap is still read', async t => {
  const padded = size => {
    const head = JSON.stringify({ ...CAPABILITIES, pad:'' });
    return `${head.slice(0, -2)}${'x'.repeat(size - head.length)}"}`;
  };
  let size = CAP + 1;
  const env = await scripted(t, () => ({ status:200, body:padded(size) }));
  assert.equal(await codeOf(client(env).capabilities()), 'receiver_response_too_large');
  size = CAP;
  assert.deepEqual(await client(env).capabilities(), { activation:'active', features:{ prior_outreach:false, stages:false, draft_press:false, icp:false, research:false, credits:false, engine_state:false, divergent:false, humour:false, ai_answers:false, ai_answers_detail:false, proposal_outcomes:false, forecast:false, reading_stale:false, library:false, earlier_answers:false }, research:null });
});

// src/transport.mjs:18: a green answer that is not JSON fails closed as receiver_non_json.
test('a green answer that is not JSON fails closed as receiver_non_json', async t => {
  const env = await scripted(t, () => ({ status:200, type:'text/html', body:'<html>all good</html>' }));
  assert.equal(await codeOf(client(env).capabilities()), 'receiver_non_json');
});

// src/transport.mjs:18 via :152 and :161-165: a report acknowledgement that is not JSON is a named failure and the
// journal keeps the report undelivered, with the code only.
test('a report acknowledgement that is not JSON is named and leaves the report undelivered', async t => {
  const env = await scripted(t, ({ method, route }) => {
    if (route === '/capabilities') return { status:200, body:CAPABILITIES };
    if (route === '/directive') return { status:200, body:{ ok:true, chosen_by:'rule', directive:DIRECTIVE } };
    if (method === 'GET') return { status:404, body:{ error:'not_found' } };
    return { status:200, type:'text/plain', body:'accepted' };
  });
  const db = outbox(t); const r = report(); db.put(r);
  const error = await deliver(db, r.run_id, env).catch(e => e);
  assert.equal(error.message, 'delivery_unverified_reconcile_before_retry');
  assert.equal(error.code, 'receiver_non_json');
  const row = db.get(r.run_id);
  assert.equal(row.status, 'uncertain'); assert.equal(row.receipt, null); assert.equal(row.last_error, 'receiver_non_json');
});

// ---- 3. The 20 second timeout (src/transport.mjs:8 TIMEOUT_MS and :36 signal:AbortSignal.timeout(TIMEOUT_MS)).

// src/transport.mjs:8 and :36: every request asks for a 20000 ms timeout signal and hands it to fetch. The test swaps
// in a 50 ms signal so the timeout fires without a 20 s wait, and the hanging request then fails as transport uncertain.
test('every request carries the 20 second timeout signal, and when it fires the request fails as transport uncertain', async t => {
  const env = await scripted(t, () => undefined);
  const real = AbortSignal.timeout;
  const asked = [];
  AbortSignal.timeout = ms => { asked.push(ms); return real.call(AbortSignal, 50); };
  let outcome;
  try { outcome = await within(codeOf(client(env).capabilities()), 3000); }
  finally { AbortSignal.timeout = real; }
  assert.deepEqual(asked, [20000]);
  assert.equal(outcome, 'receiver_transport_uncertain');
  assert.deepEqual(steps(env.log), ['GET /capabilities']);
});

// ---- 4. Named refusals on the report POST (src/transport.mjs:122 POST_REFUSALS, used at :148-150).

// src/transport.mjs:122 and :148-150, with :161-165: 400, 403, 413 and 429 each leave as their own name, the report
// is written once, and the journal never marks it delivered. Any other refusal is receiver_rejected_report.
test('report refusals 400, 403, 413 and 429 are named failures that never mark the report delivered', async t => {
  let status = 0;
  const env = await scripted(t, ({ method, route }) => {
    if (route === '/capabilities') return { status:200, body:CAPABILITIES };
    if (route === '/directive') return { status:200, body:{ ok:true, chosen_by:'rule', directive:DIRECTIVE } };
    if (method === 'GET') return { status:404, body:{ error:'not_found' } };
    return { status, body:{ error:'refused' } };
  });
  const names = { 400:'receiver_report_refused', 403:'receiver_identity_refused', 413:'receiver_report_too_large', 429:'receiver_rate_limited', 500:'receiver_rejected_report' };
  for (const [code, name] of Object.entries(names)) {
    status = Number(code);
    const db = outbox(t); const r = report(); db.put(r);
    const before = env.log.length;
    const error = await deliver(db, r.run_id, env).catch(e => e);
    assert.equal(error.message, 'delivery_unverified_reconcile_before_retry', code);
    assert.equal(error.code, name, code);
    assert.deepEqual(steps(env.log.slice(before)), ['GET /capabilities', 'GET /reports/:id', 'GET /directive', 'GET /capabilities', 'POST /reports'], code);
    const row = db.get(r.run_id);
    assert.notEqual(row.status, 'delivered', code);
    assert.equal(row.status, 'uncertain', code);
    assert.equal(row.receipt, null, code);
    assert.equal(row.last_error, name, code);
    assert.equal(row.attempts, 1, code);
  }
});

// ---- 5. A delivered report the receiver no longer holds (src/transport.mjs:137).

// src/transport.mjs:134-137: the journal says delivered but the readback finds nothing. That is named
// receiver_lost_delivered_report before any reservation or write, and the journal is left as it was.
test('a report the journal marks delivered but the receiver no longer holds is named lost and never written again', async t => {
  const db = outbox(t); const r = report(); db.put(r);
  const first = await standIn(t);
  await deliver(db, r.run_id, first);
  assert.equal(db.get(r.run_id).status, 'delivered');
  const kept = { ...db.get(r.run_id) };
  const lost = await standIn(t);
  const error = await deliver(db, r.run_id, lost).catch(e => e);
  assert.equal(error.code, 'receiver_lost_delivered_report');
  assert.equal(lost.posts(), 0);
  assert.deepEqual(steps(lost.log), ['GET /capabilities', 'GET /reports/:id']);
  assert.deepEqual({ ...db.get(r.run_id) }, kept);
});

test('same id and status with a different phase or timestamp cannot close the attempt journal', async t => {
  const end = finished('succeeded');
  for (const patch of [{ phase:'other' },{ started_at:'2026-10-19T05:10:01Z' },{ finished_at:'2026-10-19T05:11:01Z' }]) {
    const env = await scripted(t,() => ({status:200,body:{ok:true,attempt:{...end,...patch}}}));
    assert.equal(await codeOf(client(env).postAttempt(end)),'attempt_conflict');
    assert.deepEqual(steps(env.log),['POST /attempts','GET /attempts/:id']);
  }
});

test('a malformed or foreign attempt readback never authorises a second write', async t => {
  for (const body of [
    {ok:false},{ok:true,attempt:null},{ok:true,attempt:[]},
    {ok:true,attempt:{attempt_id:ATTEMPT_ID,status:'started'}},
    {ok:true,attempt:{...started(),attempt_id:'other'}},
    {ok:true,attempt:{...started(),untrusted:'private-canary'}},
  ]) {
    const env = await scripted(t,({method}) => method === 'POST' ? {status:503} : {status:200,body});
    assert.equal(await codeOf(client(env).postAttempt(started())),'attempt_readback_invalid');
    assert.deepEqual(steps(env.log),['POST /attempts','GET /attempts/:id']);
  }
});

test('an incomplete attempt acknowledgment is recovered only from a complete, matching readback', async t => {
  const end = finished('failed');
  const reversed = Object.fromEntries(Object.entries(end).reverse());
  const env = await scripted(t,({method}) => ({ status:200,body:{ ok:true,
    attempt:method === 'POST' ? { attempt_id:end.attempt_id,status:end.status } : reversed } }));
  assert.deepEqual(await client(env).postAttempt(end),{ replayed:true });
  assert.deepEqual(steps(env.log),['POST /attempts','GET /attempts/:id']);
});

test('an interrupted terminal write may finish its own start exactly once and no other start', async t => {
  const end = finished('succeeded');
  for (const [patch,canRetry] of [[{},true],[{command:'other'},false],[{started_at:'2026-10-19T05:01:00Z'},false],
    [{run_id:'foreign'},false],[{run_id:undefined},false],[{phase:'capture'},false],[{error_code:'not_ours'},false]]) {
    let writes = 0;
    const env = await scripted(t,({method}) => {
      if (method === 'GET') return {status:200,body:{ok:true,attempt:{...started(),...patch}}};
      return ++writes === 1 ? {status:503} : {status:200,body:{ok:true,attempt:end}};
    });
    assert.equal(await codeOf(client(env).postAttempt(end)),canRetry ? 'resolved' : 'attempt_conflict');
    assert.equal(writes,canRetry ? 2 : 1);
  }
});

test('a permanent refusal or rate limit stops the attempt immediately, and failed reconciliation cannot restart it', async t => {
  for (const [status,reason] of [[400,'attempt_rejected'],[403,'attempt_rejected'],[404,'attempt_rejected'],[429,'receiver_rate_limited']]) {
    const env = await scripted(t,() => ({status,body:{reason:'private-canary'}}));
    assert.equal(await codeOf(client(env).postAttempt(started())),reason);
    assert.deepEqual(steps(env.log),['POST /attempts']);
  }
  for (const [status,reason] of [[503,'attempt_readback_unavailable'],[429,'receiver_rate_limited']]) {
    const env = await scripted(t,({method}) => ({status:method === 'POST' ? 503 : status}));
    assert.equal(await codeOf(client(env).postAttempt(started())),reason);
    assert.deepEqual(steps(env.log),['POST /attempts','GET /attempts/:id']);
  }
});

test('non-authoritative reads expose a fixed code and never turn denial into an empty result', async () => {
  for (const [method,args,status,reply,expected] of [
    ['capabilities',[],503,{},'receiver_not_ready'],
    ['directive',[],200,{ok:true,chosen_by:'rule',directive:{engine_id:'elsewhere'}},'directive_invalid'],
    ['decisions',[AT],503,{},'decisions_unavailable'],
    ['decisions',[AT],200,{ok:true},'decisions_invalid'],
    ['decisions',[AT],200,{ok:true,decisions:[null]},'decisions_invalid'],
    ['readReport',[ATTEMPT_ID],403,{},'receiver_readback_unavailable'],
    ['readReport',[ATTEMPT_ID],200,{accepted:true,run_id:'other'},'receiver_readback_invalid'],
  ]) {
    let requests = 0;
    const receiver = controlCenter({ token:TOKEN,fetcher:async () => {
      requests++; return Response.json({...reply,extra:'private-canary'},{status});
    } });
    await assert.rejects(receiver[method](...args), e => e.code === expected && !String(e).includes('private-canary'));
    assert.equal(requests,1);
  }
});

test('the second allowed attempt is the last even when it returns another conflict or a rate limit', async t => {
  for (const [status,reason] of [[409,'attempt_conflict'],[429,'receiver_rate_limited'],[500,'attempt_unconfirmed']]) {
    let posts = 0;
    const env = await scripted(t,({method}) => {
      if (method === 'GET') return {status:404};
      return {status:++posts === 1 ? 503 : status};
    });
    assert.equal(await codeOf(client(env).postAttempt(started())),reason);
    assert.deepEqual(steps(env.log),['POST /attempts','GET /attempts/:id','POST /attempts']);
  }
});

test('the declared byte limit rejects a reply before reading its body', async () => {
  let cancelled = false;
  const body = new ReadableStream({start(ctrl) { ctrl.enqueue(new TextEncoder().encode(JSON.stringify(CAPABILITIES))); },
    cancel() { cancelled = true; }, pull(ctrl) { ctrl.close(); }},{highWaterMark:0});
  const receiver = controlCenter({token:TOKEN,fetcher:async () => new Response(body,{headers:{'content-length':String(CAP + 1)}})});
  assert.equal(await codeOf(receiver.capabilities()),'receiver_response_too_large');
  assert.equal(cancelled,true);
});

test('the stream limit counts UTF-8 bytes and cancels an oversized reply at the first excess chunk', async () => {
  const block = new TextEncoder().encode('é'.repeat(32 * 1024));
  let remaining = CAP / block.byteLength, cancelled = false;
  const stream = new ReadableStream({
    pull(ctrl) {
      if (remaining-- >= 0) ctrl.enqueue(block);
      else ctrl.close();
    },
    cancel() { cancelled = true; },
  },{highWaterMark:0});
  const receiver = controlCenter({token:TOKEN,fetcher:async () => new Response(stream)});
  assert.equal(await codeOf(receiver.capabilities()),'receiver_response_too_large');
  assert.equal(cancelled,true);
});

test('a broken readback stream is uncertain and cannot leak a private reason or authorise a write', async () => {
  const requests = [];
  const receiver = controlCenter({ token:TOKEN,fetcher:async (_,init) => {
    requests.push(init.method);
    if (init.method === 'POST') return new Response(null,{status:503});
    return new Response(new ReadableStream({ start(ctrl) { ctrl.error(new Error('private_canary')); } }));
  }});
  await assert.rejects(receiver.postAttempt(started()),e => e.code === 'receiver_transport_uncertain' && !String(e).includes('private_canary'));
  assert.deepEqual(requests,['POST','GET']);
});

test('an empty confirmation or invalid UTF-8 in valid-looking JSON cannot be accepted as a receipt', async () => {
  const bad = Buffer.from(JSON.stringify({ok:true,attempt:started(),extra:'?'}));
  bad[bad.indexOf('?')] = 0xff;
  for (const reply of [new Response(null,{status:204}),new Response(bad)]) {
    const receiver = controlCenter({token:TOKEN, fetcher:async () => reply});
    assert.equal(await codeOf(receiver.readAttempt(ATTEMPT_ID)),'receiver_non_json');
  }
});
