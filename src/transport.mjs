import { isDeepStrictEqual } from 'node:util';
import { atLeast, CREDITS_VERSION, DRAFT_PRESS_VERSION, ENGINE_STATE_VERSION, FORECAST_VERSION, isContactId, PROTOCOL, receiverTakes, SERVED, STAGE_VERSION, VERSION, validateAttempt, validateDecision, validateDirective, validateEngineReport } from './guards/wire.mjs';
import { activationState, directiveHolds, HOLD_REASON, localFlag } from './lib/hold.mjs';

// The one Control Center client for this engine (ADR-038, docs/control-center/ENGINE-PROTOCOL.md). It sends protocol
// 1.0.0 reports, or 1.12.0 when an invitation travels as a version 2 email action for the Draft press, 1.16.0 for
// credits_spent and 1.20.0 for the engine's state and Krish's instruction's acks, and accepts any 1.x
// Control Center serves (F19); it also reads the 1.11.0 prior-outreach route, each person's Mindmake record, when the
// capabilities say it is served.
// HTTPS to the approved origin only, no redirects, bounded timeouts, JSON only. The bearer is read by the caller at run
// time and is never logged, echoed, stored or written into an error. Every failure leaves as a lower_snake code.
export const APPROVED_ORIGIN = 'https://controlcenter.krishraja.com';
const PREFIX = `/api/growth/engines/${PROTOCOL.slug}`;
const TIMEOUT_MS = 20000;
const MAX_RESPONSE_BYTES = 20 * 1024 * 1024;
// A full diverge runs up to four minutes at Control Center; the client waits five.
const DIVERGENT_TIMEOUT_MS = 300000;
// One humour-engine reading runs one model call at Control Center; the client waits two and a half minutes.
const HUMOUR_TIMEOUT_MS = 150000;
// Control Center's api/_priorOutreach.ts MAX_CONTACTS: at most this many contact ids in one prior-outreach read.
export const MAX_PRIOR_OUTREACH_CONTACTS = 50;
const plainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export class ControlCenterError extends Error {
  constructor(message, code = message) { super(message); this.code = code; }
}
const fault = (code) => new ControlCenterError(code);

async function jsonResponse(response) {
  if (Number(response.headers.get('content-length')) > MAX_RESPONSE_BYTES) {
    await discard(response);
    throw fault('receiver_response_too_large');
  }
  // A length header can be absent or describe a compressed response. Count the bytes actually delivered.
  const chunks = [];
  let bytes = 0;
  try {
    for await (const chunk of response.body ?? []) {
      bytes += chunk.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) break; // Leaving the stream iterator cancels the unread body.
      chunks.push(chunk);
    }
  } catch { throw fault('receiver_transport_uncertain'); }
  if (bytes > MAX_RESPONSE_BYTES) throw fault('receiver_response_too_large');
  try { return JSON.parse(new TextDecoder('utf-8',{ fatal:true }).decode(Buffer.concat(chunks,bytes))); }
  catch { throw fault('receiver_non_json'); }
}
async function discard(response) { try { await response.body?.cancel(); } catch { /* nothing to release */ } }

export function controlCenter({ token, base = APPROVED_ORIGIN, fetcher = fetch, testMode = false } = {}) {
  let origin;
  try { origin = new URL(base); } catch { throw fault('receiver_origin_invalid'); }
  if (origin.username || origin.password || origin.search || origin.hash || !['', '/'].includes(origin.pathname)) throw fault('receiver_origin_invalid');
  // A loopback stand-in is reachable only from tests that ask for it; nothing else but the approved HTTPS origin.
  const local = testMode && ['127.0.0.1', 'localhost'].includes(origin.hostname) && origin.protocol === 'http:';
  if (origin.origin !== APPROVED_ORIGIN && !local) throw fault('receiver_origin_not_approved');
  if (typeof token !== 'string' || !token || /\s/.test(token)) throw fault('receiver_credential_missing');
  const root = origin.origin;

  async function request(path, { method = 'GET', body, headers = {}, timeoutMs = TIMEOUT_MS } = {}) {
    let response;
    try {
      response = await fetcher(`${root}${PREFIX}${path}`, {
        method, body, redirect:'error', signal:AbortSignal.timeout(timeoutMs),
        headers:{ authorization:`Bearer ${token}`, accept:'application/json', ...(body === undefined ? {} : { 'content-type':'application/json' }), ...headers },
      });
    } catch { throw fault('receiver_transport_uncertain'); }
    if (response.status === 401) { await discard(response); throw fault('receiver_unauthorized'); }
    return response;
  }

  // `version` names a report this engine is about to send at a version other than 1.0.0 (1.12.0 for the Draft press): the
  // receiver must still take it, or nothing is posted.
  async function capabilities({ version = VERSION } = {}) {
    const res = await request('/capabilities');
    if (!res.ok) { await discard(res); throw fault('receiver_not_ready'); }
    const cap = await jsonResponse(res);
    // The response also carries activation and features; only the identity, and that the
    // receiver still takes the 1.0.0 reports this engine sends, are compared.
    if (!SERVED.test(cap?.schema_version ?? '') || !receiverTakes(cap) || cap.engine_id !== PROTOCOL.engine_id || cap.product_slug !== PROTOCOL.product_slug) throw fault('receiver_contract_mismatch');
    if (version !== VERSION && !receiverTakes(cap, version)) throw fault('receiver_contract_mismatch');
    // Only the features this engine reads leave, and only as true or false. The Draft press counts only when the receiver
    // serves 1.12.0 or later and takes a 1.12.0 report; otherwise the engine sends 1.0.0 exactly as before.
    const draftPress = cap.features?.draft_press === true && atLeast(cap.schema_version, DRAFT_PRESS_VERSION) && receiverTakes(cap, DRAFT_PRESS_VERSION);
    // 1.1.0: the approval loop's steps, only when a report carrying them would be taken.
    const stages = cap.features?.stages === true && atLeast(cap.schema_version, STAGE_VERSION) && receiverTakes(cap, STAGE_VERSION);
    // 1.13.0: the directive carries Legibility's buyer (icp), and the research desk is open to this engine. The desk's
    // kinds and daily caps leave as names and counts only.
    const research = cap.features?.research === true && plainObject(cap.research)
      ? { kinds:(Array.isArray(cap.research.kinds) ? cap.research.kinds : []).filter(k => typeof k === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(k)).slice(0, 10),
          per_day:Object.fromEntries(Object.entries(plainObject(cap.research.per_day) ? cap.research.per_day : {}).filter(([k, v]) => /^[a-z][a-z0-9_]{0,63}$/.test(k) && Number.isInteger(v) && v >= 0).slice(0, 10)) }
      : null;
    // 1.16.0: the directive carries this engine's share of the prepaid credit pools (features.credits).
    const credits = cap.features?.credits === true && atLeast(cap.schema_version, CREDITS_VERSION);
    // 1.20.0: the engine's state and Krish's instruction. Counts only when the receiver serves 1.20.0 or later and takes a
    // 1.20.0 report, so a report carrying them is never sent to a receiver that would refuse it.
    const engineState = cap.features?.engine_state === true && atLeast(cap.schema_version, ENGINE_STATE_VERSION) && receiverTakes(cap, ENGINE_STATE_VERSION);
    const ai_answers = cap.features?.ai_answers === true && atLeast(cap.schema_version,'1.22.0');
    const ai_answers_detail = ai_answers && cap.features?.ai_answers_detail === true && atLeast(cap.schema_version,'1.26.0');
    // No version (26 December 2026): what came of each invitation he drafted (src/lib/outcomes.mjs).
    const proposal_outcomes = cap.features?.proposal_outcomes === true;
    // 1.62.0: a forecast beside the number, only when a report carrying one would be taken.
    const forecast = cap.features?.forecast === true && atLeast(cap.schema_version, FORECAST_VERSION) && receiverTakes(cap, FORECAST_VERSION);
    const reading_stale = cap.features?.reading_stale === true && atLeast(cap.schema_version, FORECAST_VERSION) && receiverTakes(cap, FORECAST_VERSION);
    const library = cap.features?.library === true && atLeast(cap.schema_version,'1.35.0');
    const bundle = cap.protocol_bundle;
    const verifiedShape = typeof bundle?.version === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(bundle.version)
      && typeof bundle.bundle_sha256 === 'string' && /^[0-9a-f]{64}$/.test(bundle.bundle_sha256);
    return { activation:activationState(cap.activation?.state),
      ...(verifiedShape ? { protocol_bundle:{ version:bundle.version, bundle_sha256:bundle.bundle_sha256 } } : {}),
      features:{ prior_outreach:cap.features?.prior_outreach === true, stages, draft_press:draftPress, icp:cap.features?.icp === true, research:research !== null, credits,
        engine_state:engineState, divergent:cap.features?.divergent === true, humour:cap.features?.humour === true, ai_answers, ai_answers_detail, proposal_outcomes, forecast, reading_stale, library, earlier_answers:cap.features?.earlier_answers === true }, research };
  }

  // 1.11.0: each person's Mindmake record, for 1 to 50 distinct contact ids. Only the asked ids leave this function, each
  // as Control Center sent it; the caller validates every record (src/lib/prior-outreach.mjs). Codes only on failure.
  async function priorOutreach(ids) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_PRIOR_OUTREACH_CONTACTS || !ids.every(isContactId) || new Set(ids).size !== ids.length) throw fault('prior_outreach_request_invalid');
    const res = await request(`/prior-outreach?contacts=${ids.join(',')}`);
    if (res.status === 404) { await discard(res); throw fault('prior_outreach_not_supported'); }
    if (res.status === 429) { await discard(res); throw fault('receiver_rate_limited'); }
    if (!res.ok) { await discard(res); throw fault('prior_outreach_unavailable'); }
    const body = await jsonResponse(res);
    if (body?.ok !== true || !SERVED.test(body.schema_version ?? '') || !plainObject(body.prior_outreach)) throw fault('prior_outreach_invalid');
    return Object.fromEntries(ids.filter(id => Object.hasOwn(body.prior_outreach, id)).map(id => [id, body.prior_outreach[id]]));
  }

  // features.proposal_outcomes: what came of each invitation. Only ids, times and coverage lines leave this function.
  async function outcomes() {
    const res = await request('/outcomes');
    if (res.status === 404) { await discard(res); throw fault('outcomes_not_supported'); }
    if (res.status === 429) { await discard(res); throw fault('receiver_rate_limited'); }
    if (!res.ok) { await discard(res); throw fault('outcomes_unavailable'); }
    const body = await jsonResponse(res);
    if (body?.ok !== true || !plainObject(body.outcomes)) throw fault('outcomes_invalid');
    const { proposals, coverage } = body.outcomes, list = v => Array.isArray(v) ? v : [];
    return { proposals:Array.isArray(proposals) ? proposals.map(p => ({ proposal_id:p?.proposal_id ?? null, drafted_at:p?.drafted_at ?? null, sent_at:p?.sent_at ?? null, replied_at:p?.replied_at ?? null,
      meeting_booked_for:p?.meeting_booked_for ?? null, meeting_held_at:p?.meeting_held_at ?? null })) : null,
      coverage:list(coverage).map(c => ({ source:c?.source ?? null, available:c?.available === true, complete:c?.complete === true })) };
  }

  // Control Center answers a started attempt with finished_at null, where this engine leaves the field out. Both say the
  // attempt has not finished. Any other difference still counts, and a finished record keeps its exact time.
  const asSent = attempt => {
    if (!plainObject(attempt) || attempt.status !== 'started' || attempt.finished_at !== null) return attempt;
    const { finished_at, ...rest } = attempt;
    return rest;
  };

  async function readAttempt(attemptId) {
    const res = await request(`/attempts/${encodeURIComponent(attemptId)}`);
    if (res.status === 404) { await discard(res); return null; }
    if (res.status === 429) { await discard(res); throw fault('receiver_rate_limited'); }
    if (!res.ok) { await discard(res); throw fault('attempt_readback_unavailable'); }
    const body = await jsonResponse(res);
    // The protocol reserves 404 for absence. A malformed 200 cannot authorise another write.
    if (body?.ok !== true || body.attempt?.attempt_id !== attemptId) throw fault('attempt_readback_invalid');
    try { return validateAttempt(asSent(body.attempt)); } catch { throw fault('attempt_readback_invalid'); }
  }

  // Journal one attempt record. A write is never repeated blindly: an unclear answer is read back first, then written at most once more.
  async function postAttempt(attempt) {
    validateAttempt(attempt);
    const body = JSON.stringify(attempt);
    // Compare the complete wire record, including the exact times. JSON field order is immaterial.
    const expected = JSON.parse(body);
    const confirmed = stored => isDeepStrictEqual(stored,expected);
    const write = async () => {
      let res;
      try { res = await request('/attempts', { method:'POST', body }); }
      catch (e) { if (e.code === 'receiver_unauthorized') throw e; return { status:0 }; }
      if (!res.ok) {
        await discard(res);
        if (res.status === 429) throw fault('receiver_rate_limited');
        if (res.status >= 400 && res.status < 500 && ![408,409].includes(res.status)) throw fault('attempt_rejected');
        return { status:res.status };
      }
      const reply = await jsonResponse(res).catch(() => null);
      return { status:res.status, ok:reply?.ok === true && confirmed(asSent(reply.attempt)), replayed:reply?.replayed === true };
    };
    const first = await write();
    if (first.ok) return { replayed:first.replayed };
    const stored = await readAttempt(expected.attempt_id);
    if (confirmed(stored)) return { replayed:true };
    // Only the same attempt's earlier start can be completed. A terminal record is immutable.
    const { finished_at, ...fields } = expected;
    const ownStart = finished_at !== undefined && isDeepStrictEqual(stored,
      { ...fields, status:'started', phase:'start', error_code:null });
    if (first.status === 409 || (stored && !ownStart)) throw fault('attempt_conflict');
    const second = await write();
    if (second.ok) return { replayed:second.replayed };
    throw fault(second.status === 409 ? 'attempt_conflict' : 'attempt_unconfirmed');
  }

  // 1.22.0 (features.ai_answers): ask AEO-Engine, the one AI-answers specialist, to track Legibility's buyer questions.
  async function answers(body) {
    const res = await request('/answers', { method:'POST', body:JSON.stringify(body) });
    if (res.status === 404) { await discard(res); throw fault('answers_not_supported'); }
    if (!res.ok) { await discard(res); throw fault('answers_unavailable'); }
    const reply = await jsonResponse(res);
    if (reply?.ok !== true || typeof reply.request_id !== 'string') throw fault('answers_invalid');
    return reply;
  }

  // 1.6.0, open to this engine from 1.13.0: the research desk. Called only through askResearch (src/lib/candidate-source.mjs),
  // which a held run never passes. A refusal is final for the run: nothing is asked twice.
  async function research(requests) {
    const res = await request('/research', { method:'POST', body:JSON.stringify({ requests }) });
    if (res.status === 404) { await discard(res); throw fault('research_not_supported'); }
    if (res.status === 429) { await discard(res); throw fault('receiver_rate_limited'); }
    if (!res.ok) { await discard(res); throw fault('research_unavailable'); }
    const body = await jsonResponse(res);
    const rows = body?.ok === true && Array.isArray(body.research) ? body.research : null;
    if (!rows || rows.length !== requests.length || !requests.every(q => rows.some(r => r?.request_id === q.request_id && r.kind === q.kind && ['answered', 'empty', 'failed', 'over_cap'].includes(r.status)))) throw fault('research_invalid');
    return rows.map(r => ({ request_id:r.request_id, kind:r.kind, status:r.status, evidence:Array.isArray(r.evidence) ? r.evidence : [], answer:r.answer ?? null }));
  }

  async function directive(date = null) {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await request(`/directive${query}`);
    if (!res.ok) { await discard(res); throw fault('directive_unavailable'); }
    const body = await jsonResponse(res);
    if (body?.ok !== true || !['rule', 'krish'].includes(body.chosen_by)) throw fault('directive_invalid');
    try { validateDirective(body.directive); } catch { throw fault('directive_invalid'); }
    return { chosen_by:body.chosen_by, directive:body.directive };
  }

  // The decisions for the run's own tally, every page of them, without his words.
  async function decisions(since) {
    return (await decisionHistory(since)).map(({ proposal_id, decision, decided_at, payload_sha256 }) => ({ proposal_id, decision, decided_at, payload_sha256 }));
  }

  // Every decision since `since`, whole, for the approval loop (src/lib/autonomy.mjs). Control Center answers oldest first, at
  // most 1,000 (100 until 26 December 2026), so any answer of 100 or more may have a next page, and each page starts just before the last one read. Anything it cannot read to the end is a fault: a missing
  // no must never read as silence. His words (exact_payload) stay in memory; reason_text never leaves this function.
  async function decisionHistory(since) {
    const seen = new Map();
    let from = since;
    for (let page = 0; page < 20; page++) {
      const res = await request(`/decisions?since=${encodeURIComponent(from)}`);
      if (!res.ok) { await discard(res); throw fault('decisions_unavailable'); }
      const body = await jsonResponse(res);
      if (body?.ok !== true || !Array.isArray(body.decisions)) throw fault('decisions_invalid');
      try { body.decisions.forEach(validateDecision); } catch { throw fault('decisions_invalid'); }
      const before = seen.size;
      for (const d of body.decisions) seen.set(`${d.proposal_id}|${d.decided_at}`, { proposal_id:d.proposal_id, decision:d.decision, decided_at:d.decided_at, payload_sha256:d.payload_sha256 ?? null,
        stage:d.stage ?? null, amended:d.amended === true, exact_payload:d.exact_payload ?? null, amount_usd:d.amount_usd ?? null, amended_sha256:d.amended_sha256 ?? null, carried_out:d.carried_out ?? null, reason_code:d.reason_code ?? null });
      if (body.decisions.length < 100) return [...seen.values()];
      if (seen.size === before) break;
      from = new Date(Math.max(...body.decisions.map(d => Date.parse(d.decided_at))) - 1).toISOString();
    }
    throw fault('decisions_truncated');
  }

  async function readReport(runId) {
    const res = await request(`/reports/${encodeURIComponent(runId)}`);
    if (res.status === 404) { await discard(res); return null; }
    if (!res.ok) { await discard(res); throw fault('receiver_readback_unavailable'); }
    const body = await jsonResponse(res);
    if (body?.accepted !== true || body.run_id !== runId || typeof body.payload_sha256 !== 'string') throw fault('receiver_readback_invalid');
    // Only these three fields leave this function: no receiver metadata reaches logs or disk.
    return { accepted:true, run_id:body.run_id, payload_sha256:body.payload_sha256 };
  }

  async function postReport(runId, payload) {
    return request('/reports', { method:'POST', body:payload, headers:{ 'idempotency-key':runId } });
  }

  // features.divergent (no version, 2026-11-18): one divergent-thinker consult on this engine's bearer. Control Center
  // runs the model and caps it per engine per day (1 diverge, 20 quick calls, $5; score and record free). Nothing is
  // retried: a refusal leaves as a code with its HTTP status, so a 429 cap is final for the day.
  async function divergent(body) {
    const res = await request('/divergent', { method:'POST', body:JSON.stringify(body), timeoutMs:DIVERGENT_TIMEOUT_MS });
    if (!res.ok) {
      let code = null;
      try { const b = await jsonResponse(res); code = typeof b?.error === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(b.error) ? b.error : null; } catch { /* the code stays unknown */ }
      const e = fault(res.status === 404 ? 'divergent_not_supported' : 'divergent_refused'); e.status = res.status; e.answer = code; throw e;
    }
    const value = await jsonResponse(res);
    if (value?.ok !== true) throw fault('divergent_invalid');
    return value;
  }

  // features.humour (no version, 2026-11-17): one humour-engine reading on this engine's bearer, on a published prompt
  // only (src/lib/humour.mjs), capped at 200 a day per engine. A reading only: it approves, holds and sends nothing.
  // Nothing is retried: a refusal leaves as a code with its HTTP status, so a 429 cap is final for the day.
  async function humour(call) {
    const res = await request('/humour', { method:'POST', body:JSON.stringify(call), timeoutMs:HUMOUR_TIMEOUT_MS });
    if (!res.ok) {
      let code = null;
      try { const b = await jsonResponse(res); code = typeof b?.error === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(b.error) ? b.error : null; } catch { /* the code stays unknown */ }
      const e = fault(res.status === 404 ? 'humour_not_supported' : 'humour_refused'); e.status = res.status; e.answer = code; throw e;
    }
    const value = await jsonResponse(res);
    if (value?.ok !== true || !plainObject(value.payload)) throw fault('humour_invalid');
    return value;
  }

  // What Krish already decided about these questions (features.earlier_answers): codes, dates and own proposal ids, never his
  // words. src/lib/earlier.mjs reads the answer.
  async function earlier(body) {
    const res = await request('/earlier', { method:'POST', body:JSON.stringify(body) });
    if (!res.ok) { await discard(res); throw fault('earlier_unavailable'); }
    return jsonResponse(res);
  }

  return { local, capabilities, earlier, postAttempt, readAttempt, directive, decisions, decisionHistory, priorOutreach, outcomes, research, readReport, postReport, answers, divergent, humour };
}

const POST_REFUSALS = { 400:'receiver_report_refused', 403:'receiver_identity_refused', 413:'receiver_report_too_large', 429:'receiver_rate_limited' };

// Deliver one sealed envelope from the outbox: reconcile first, write once per reservation, then read the stored digest back.
export async function deliver(outbox, runId, options = {}) {
  const client = options.client ?? controlCenter(options);
  const row = outbox.get(runId);
  if (!row) throw fault('outbox_report_missing');
  const report = validateEngineReport(JSON.parse(row.payload));
  if (report.mode !== 'live' && !client.local) throw fault('synthetic_delivery_prohibited');
  // Held (Ruling, Krish, 2026-10-29): no ask reaches his list while the engine is held, by this repository's own flag
  // (the CLI supplies readActivation) or by Control Center. Only a measurement with one engine_held hold is exempt.
  const measurementOnly = report.status === 'held' && report.holds.length === 1 && report.holds[0].reason === HOLD_REASON
    && !report.proposals.length && !report.events.length && !report.credits_spent?.length;
  const confirmActivation = async () => {
    if (!measurementOnly && localFlag(options.activation) !== 'active') throw fault('engine_held_proposals_refused');
    const cap = await client.capabilities({ version:report.schema_version });
    if (!measurementOnly && (cap?.activation !== 'active' || localFlag(options.activation) !== 'active')) throw fault('engine_held_proposals_refused');
    if (cap?.activation !== 'active' && cap?.activation !== 'held') throw fault('receiver_activation_unconfirmed');
  };
  await confirmActivation();
  const ours = (receipt) => receipt?.payload_sha256 === report.payload_sha256;
  // Reconcile before any POST, especially after an ambiguous response or a restart.
  const existing = await client.readReport(runId);
  if (existing && !ours(existing)) throw fault('receiver_readback_mismatch');
  if (existing) { outbox.delivered(runId, existing); return { ...existing, replayed:true }; }
  if (row.status === 'delivered') throw fault('receiver_lost_delivered_report');
  // The preceding readback can take 20 seconds. Do not reserve or POST under an earlier permission.
  if (!measurementOnly) {
    // An old outbox row is not permission to ignore today's held directive.
    const current = await client.directive();
    if (!current?.directive || directiveHolds(current.directive)) throw fault('engine_held_proposals_refused');
  }
  await confirmActivation();
  const generation = outbox.reserve(runId);
  try {
    const res = await client.postReport(runId, row.payload);
    let replayed = false;
    if (res.status === 409) {
      // Same run_id, different payload, or an inactive engine. Never write again: read back and stop.
      const reply = await jsonResponse(res).catch(() => null);
      const stored = await client.readReport(runId);
      if (!ours(stored)) throw fault(stored ? 'receiver_report_conflict' : JSON.stringify(reply ?? '').includes('engine_inactive') ? 'receiver_engine_inactive' : 'receiver_report_conflict');
      replayed = true;
    } else if (!res.ok) {
      await discard(res);
      throw fault(POST_REFUSALS[res.status] ?? 'receiver_rejected_report');
    } else {
      const ack = await jsonResponse(res);
      if (ack?.accepted !== true || ack.run_id !== runId || !ours(ack)) throw fault('receiver_ack_mismatch');
      replayed = ack.replayed === true;
    }
    const receipt = await client.readReport(runId);
    if (!receipt) throw fault('receiver_did_not_persist');
    if (!ours(receipt)) throw fault('receiver_readback_mismatch');
    if (!outbox.delivered(runId, receipt, generation)) throw fault('receiver_reservation_superseded');
    return { ...receipt, replayed };
  } catch (e) {
    // No response body, URL, credential or private payload is logged; the journal keeps a code only.
    const code = /^receiver_[a-z_]+$/.test(e?.code ?? '') ? e.code : 'receiver_transport_uncertain';
    const failure = Object.assign(new ControlCenterError('delivery_unverified_reconcile_before_retry', code), { postAttempted:true });
    // Even a failed journal write cannot make a lost POST safe to repeat.
    try { outbox.error(runId, code, generation); }
    catch { failure.journalUncertain = true; }
    throw failure;
  }
}
