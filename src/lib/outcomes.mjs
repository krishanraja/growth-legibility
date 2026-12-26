import { utcInstant } from '../guards/wire.mjs';
import { invitationId } from '../orchestrator.mjs';

// What happened after Krish drafted an invitation: he sent it, they replied, a call was booked. Read from Control Center's
// scoped context, whose `records.drafts` rows carry each draft's `proposal_id` and those times (protocol 1.3.0 and 1.23.0,
// features.context and features.mail_outcomes). Only Mindmake is served that read today, so for this engine it is
// `not_served` until Control Center opens it (its build list, row CC9). No field here is this engine's invention.
//
// Unknown stays unknown: a missing, partial or malformed read says nothing about anyone, and a person already written to
// then holds instead of being written to again. A booked call is never counted as a held one: whether a call took place is
// not in these rows, so it is always null here. Only counts and codes leave in the summary.
const INVITE = /^legibility:invite:[A-Za-z0-9._:-]{1,100}$/;
const SNAKE = /^[a-z][a-z0-9_]{0,63}$/;
const TIMES = ['sent_at', 'replied_at', 'booked_at', 'opted_out_at', 'bounced_at'];
const instant = v => v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const iso = v => v === null ? null : new Date(v).toISOString();
const later = (a, b) => a === null ? b : b === null ? a : Date.parse(a) >= Date.parse(b) ? a : b;
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// A snapshot is checked after this (src/capture.mjs), so one that is not whole is left for that check to refuse.
const whole = snap => Array.isArray(snap?.candidates) && Array.isArray(snap.suppressions) ? snap.candidates.filter(c => c?.contact && c.id && c.channel) : [];

/**
 * This engine's own invitations from a context answer, one row each: { proposal_id, sent_at, replied_at, booked_at,
 * opted_out_at, bounced_at }. Every other row, and every other field, is dropped here. Throws `outcomes_incomplete` when
 * Control Center does not say it read every draft, and `outcomes_invalid` for a time that cannot be one. Pure.
 */
export function invitationOutcomes(context, at) {
  const fault = code => Object.assign(new Error(code), { code });
  const cover = Array.isArray(context?.coverage) ? context.coverage.find(c => c?.source === 'drafts') : null;
  const drafts = context?.records?.drafts;
  if (cover?.available !== true || cover.complete !== true || !Array.isArray(drafts)) throw fault('outcomes_incomplete');
  const now = Date.parse(at), rows = new Map();
  for (const d of drafts) {
    if (!INVITE.test(d?.proposal_id ?? '')) continue;
    const row = Object.fromEntries(TIMES.map(k => [k, d[k] ?? null]));
    if (!TIMES.every(k => instant(row[k])) || TIMES.some(k => row[k] !== null && Date.parse(row[k]) > now)) throw fault('outcomes_invalid');
    // Nothing can follow a note that was never sent, or come before it.
    if (TIMES.slice(1).some(k => row[k] !== null && (row.sent_at === null || Date.parse(row[k]) < Date.parse(row.sent_at)))) throw fault('outcomes_invalid');
    if (rows.has(d.proposal_id)) throw fault('outcomes_invalid');
    rows.set(d.proposal_id, { proposal_id:d.proposal_id, ...Object.fromEntries(TIMES.map(k => [k, iso(row[k])])) });
  }
  return [...rows.values()];
}

/** The read itself, only when served and only while nothing holds the engine: { rows, summary }. Never fatal but for a rejected bearer. */
export async function readOutcomes(client, { mayContinue, at }) {
  const none = (state, reason) => ({ rows:null, summary:{ state, reason } });
  const code = e => SNAKE.test(e?.code ?? '') ? e.code : 'outcomes_unavailable';
  try {
    const cap = await client.capabilities();
    if (!mayContinue(cap.activation)) return none('unavailable', 'engine_held');
    if (cap.features?.mail_outcomes !== true) return none('not_served', 'outcomes_not_served');
  } catch (e) {
    if (code(e) === 'receiver_unauthorized') throw e;
    mayContinue(null);
    return none('unavailable', code(e));
  }
  try {
    const rows = invitationOutcomes(await client.context(), at);
    return { rows, summary:{ state:'read', reason:null, ...tallyOutcomes(rows) } };
  } catch (e) {
    if (code(e) === 'receiver_unauthorized') throw e;
    return none('unavailable', code(e));
  }
}

/** Counts, and what is not known said as null. */
export function tallyOutcomes(rows) {
  const n = k => rows.filter(r => r[k] !== null).length;
  return { drafts:rows.length, sent:n('sent_at'), replied:n('replied_at'), booked:n('booked_at'), held:null };
}

/**
 * The snapshot with what happened applied, before anything is prepared: a send moves `last_sent_at` on, someone who asked
 * for no more email or whose address bounced is out, and someone who replied is Krish's to answer, never this engine's to
 * chase. `rows` null means served and unreadable: everyone already written to holds. The input is not changed. Pure.
 */
export function applyOutcomes(raw, rows) {
  const snapshot = structuredClone(raw), by = new Map((rows ?? []).map(r => [r.proposal_id, r]));
  for (const c of whole(snapshot)) {
    if (rows === null) { if (c.contact.last_sent_at !== null && c.contact.status === 'clear') c.contact.status = 'unknown'; continue; }
    const r = by.get(invitationId({ candidate:c, candidate_id:c.id }));
    if (!r?.sent_at) continue;
    // Sent after this snapshot was captured: what else has changed since is not known, so the person waits for the next one.
    if (!(Date.parse(r.sent_at) <= Date.parse(snapshot.captured_at))) { c.contact.status = 'unknown'; continue; }
    c.contact.last_sent_at = later(c.contact.last_sent_at, r.sent_at);
    if (r.bounced_at) c.contact.status = 'bounced';
    if (r.opted_out_at) c.contact.status = 'opt_out';
    if (r.replied_at && !snapshot.suppressions.some(x => x.candidate_id === c.id)) snapshot.suppressions.push({ candidate_id:c.id, reason:'They replied. The answer is Krish\'s, so nothing more is prepared for them.' });
  }
  return snapshot;
}

/** The input the reader's calibration takes (validOutcomes in src/lib/reader.mjs), by candidate id. `reads` are trusted reads: { account_id, occurred_at }. Pure. */
export function calibrationInput(snapshot, rows, { at, reads = [] }) {
  const by = new Map(rows.map(r => [r.proposal_id, r]));
  const outcomes = [];
  for (const c of whole(snapshot)) {
    const r = by.get(invitationId({ candidate:c, candidate_id:c.id }));
    if (!r) continue;
    const first = reads.filter(x => c.account_id && x.account_id === c.account_id).map(x => x.occurred_at).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
    outcomes.push({ id:c.id, sent_at:r.sent_at, replied_at:r.replied_at, first_read_at:first });
  }
  return { captured_at:new Date(at).toISOString(), outcomes };
}

/** One plain sentence for the report and the check-in. */
export function outcomesLine(rows) {
  const t = tallyOutcomes(rows);
  return `Of ${s(t.drafts, 'invitation')} drafted into Krish's Gmail, ${t.sent} sent, ${t.replied} answered and ${s(t.booked, 'call')} booked. How many calls took place is not known, because nothing reads his calendar for this engine yet.`;
}
