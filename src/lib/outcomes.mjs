import { utcInstant } from '../guards/wire.mjs';
import { invitationId } from '../orchestrator.mjs';

// What came of each invitation Krish drafted, read from Control Center's `GET outcomes`, which it serves to this engine alone
// (features.proposal_outcomes, 26 December 2026; docs/control-center/ENGINE-PROTOCOL.md, "What came of each email"): when he
// drafted it, whether he sent it and they replied, and a call booked or held with them, from his calendar.
//
// Unknown stays unknown. Control Center does not follow these drafts in his mailbox yet, so `sent_at` and `replied_at` are
// null there and mean unknown, never "not sent": a person with a draft waits until a send is known. A missing, partial or
// malformed read says nothing about anyone. A booked call is never counted as a held one. Only counts and codes leave in
// the summary.
const INVITE = /^legibility:invite:[A-Za-z0-9._:-]{1,100}$/;
const SNAKE = /^[a-z][a-z0-9_]{0,63}$/;
const PAST = ['drafted_at', 'sent_at', 'replied_at', 'meeting_held_at'];
const instant = v => v === null || (typeof v === 'string' && Number.isFinite(Date.parse(v)));
const iso = v => v === null ? null : new Date(v).toISOString();
const later = (a, b) => a === null ? b : b === null ? a : Date.parse(a) >= Date.parse(b) ? a : b;
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// A snapshot is checked after this (src/capture.mjs), so one that is not whole is left for that check to refuse.
const whole = snap => Array.isArray(snap?.candidates) && Array.isArray(snap.suppressions) ? snap.candidates.filter(c => c?.contact && c.id && c.channel) : [];

/**
 * The answer kept: { rows, known }. One row for each of this engine's invitations: { proposal_id, drafted_at, sent_at,
 * replied_at, meeting_booked_for, meeting_held_at }; every other row and field is dropped here. `known` says which parts
 * Control Center read whole: `mail`, `booked`, `held`. Throws `outcomes_incomplete` when it does not say it read every
 * draft, and `outcomes_invalid` for a time that cannot be one. Pure.
 */
export function invitationOutcomes(answer, at) {
  const fault = code => Object.assign(new Error(code), { code });
  const whole = source => { const c = Array.isArray(answer?.coverage) ? answer.coverage.filter(x => x?.source === source) : []; return c.length === 1 && c[0].available === true && c[0].complete === true; };
  if (!whole('proposals') || !Array.isArray(answer.proposals)) throw fault('outcomes_incomplete');
  const now = Date.parse(at), rows = new Map();
  for (const d of answer.proposals) {
    if (!INVITE.test(d?.proposal_id ?? '')) continue;
    const row = Object.fromEntries([...PAST, 'meeting_booked_for'].map(k => [k, d[k] ?? null]));
    if (row.drafted_at === null || !Object.values(row).every(instant) || PAST.some(k => row[k] !== null && Date.parse(row[k]) > now)) throw fault('outcomes_invalid');
    // Nothing can come before the draft, and nobody can answer a note that was never sent.
    if (['sent_at', 'replied_at', 'meeting_held_at'].some(k => row[k] !== null && Date.parse(row[k]) < Date.parse(row.drafted_at))) throw fault('outcomes_invalid');
    if (row.replied_at !== null && (row.sent_at === null || Date.parse(row.replied_at) < Date.parse(row.sent_at))) throw fault('outcomes_invalid');
    if (rows.has(d.proposal_id)) throw fault('outcomes_invalid');
    rows.set(d.proposal_id, { proposal_id:d.proposal_id, ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, iso(v)])) });
  }
  return { rows:[...rows.values()], known:{ mail:whole('mail'), booked:whole('upcoming_meetings'), held:whole('meetings') } };
}

/** The read itself, only when served and only while nothing holds the engine: { rows, known, summary }. Never fatal but for a rejected bearer. */
export async function readOutcomes(client, { mayContinue, at }) {
  const none = (state, reason) => ({ rows:null, known:null, summary:{ state, reason } });
  const code = e => SNAKE.test(e?.code ?? '') ? e.code : 'outcomes_unavailable';
  try {
    const cap = await client.capabilities();
    if (!mayContinue(cap.activation)) return none('unavailable', 'engine_held');
    if (cap.features?.proposal_outcomes !== true) return none('not_served', 'outcomes_not_served');
  } catch (e) {
    if (code(e) === 'receiver_unauthorized') throw e;
    mayContinue(null);
    return none('unavailable', code(e));
  }
  try {
    const { rows, known } = invitationOutcomes(await client.outcomes(), at);
    return { rows, known, summary:{ state:'read', reason:null, ...tallyOutcomes(rows, known) } };
  } catch (e) {
    if (code(e) === 'receiver_unauthorized') throw e;
    return none('unavailable', code(e));
  }
}

/** Counts, with null for what Control Center did not read whole. Pure. */
export function tallyOutcomes(rows, known) {
  const n = (k, read) => read ? rows.filter(r => r[k] !== null).length : null;
  return { drafts:rows.length, sent:n('sent_at', known.mail), replied:n('replied_at', known.mail), booked:n('meeting_booked_for', known.booked), held:n('meeting_held_at', known.held) };
}

/**
 * The snapshot with what happened applied, before anything is prepared. Someone who replied, or has a call booked or held,
 * is Krish's to answer, never this engine's to chase. A known send moves `last_sent_at` on. A draft whose sending is not
 * known holds the person, unless the snapshot itself records a send since that draft. `rows` null means served and
 * unreadable: everyone already written to holds. The input is not changed. Pure.
 */
export function applyOutcomes(raw, rows) {
  const snapshot = structuredClone(raw), by = new Map((rows ?? []).map(r => [r.proposal_id, r]));
  const hold = c => { if (c.contact.status === 'clear') c.contact.status = 'unknown'; };
  for (const c of whole(snapshot)) {
    if (rows === null) { if (c.contact.last_sent_at !== null) hold(c); continue; }
    const r = by.get(invitationId({ candidate:c, candidate_id:c.id }));
    if (!r) continue;
    if ((r.replied_at || r.meeting_booked_for || r.meeting_held_at) && !snapshot.suppressions.some(x => x.candidate_id === c.id))
      snapshot.suppressions.push({ candidate_id:c.id, reason:'They replied, or a call with them is booked or held. The next word is Krish\'s, so nothing more is prepared for them.' });
    if (r.sent_at === null) { if (!(Date.parse(c.contact.last_sent_at) >= Date.parse(r.drafted_at))) hold(c); continue; }
    // Sent after this snapshot was captured: what else has changed since is not known, so the person waits for the next one.
    if (!(Date.parse(r.sent_at) <= Date.parse(snapshot.captured_at))) { hold(c); continue; }
    c.contact.last_sent_at = later(c.contact.last_sent_at, r.sent_at);
  }
  return snapshot;
}

/** The input the reader's calibration takes (validOutcomes in src/lib/reader.mjs), by candidate id. A draft whose sending is not known is left out, never scored as silent. `reads` are trusted reads: { account_id, at }. Pure. */
export function calibrationInput(snapshot, rows, { at, reads = [] }) {
  const by = new Map(rows.map(r => [r.proposal_id, r]));
  const outcomes = [];
  for (const c of whole(snapshot)) {
    const r = by.get(invitationId({ candidate:c, candidate_id:c.id }));
    if (!r?.sent_at) continue;
    const first = reads.filter(x => c.account_id && x.account_id === c.account_id).map(x => x.at).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
    outcomes.push({ id:c.id, sent_at:r.sent_at, replied_at:r.replied_at, first_read_at:first });
  }
  return { captured_at:new Date(at).toISOString(), outcomes };
}

/** Plain sentences for the report and the check-in. Pure. */
export function outcomesLine(rows, known) {
  const t = tallyOutcomes(rows, known);
  const mail = known.mail ? `${t.sent} sent and ${t.replied} answered.` : 'How many he sent, and how many were answered, is not known yet: Control Center does not follow these drafts in his mailbox.';
  const calls = known.booked && known.held ? `${s(t.booked, 'call')} booked and ${t.held} held, from his calendar.` : 'His calendar could not be read whole, so the calls booked and held are not known.';
  return `${s(t.drafts, 'invitation')} drafted into Krish's Gmail in the last 90 days. ${mail} ${calls}`;
}
