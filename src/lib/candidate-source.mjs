import { capturedBy, isContactId, utcInstant, validateCandidate } from '../guards/wire.mjs';
import { icpCurrent } from '../stages/prepare.mjs';

// The way in for a source of people (GET-GOING, L3a), with no people in it and no source attached. Two halves:
//
//   1. `readCandidates` and `applyCandidates` take people from a source `operate` is given and put them in the snapshot, in
//      this engine's own candidate shape, exactly as `applyIcp` puts the buyer there. No source exists yet: Control Center
//      serves no list of contacts that fit the approved buyer, so the command line passes none and the run is unchanged.
//   2. `askResearch` is the one door to Control Center's research desk (protocol 1.6.0, opened to this engine by 1.13.0).
//      Nothing calls it yet: what to ask depends on the buyer, and the rows that ask are not built.
//
// Neither reads anything while the engine is held. A person arrives with no draft, no Mindmake record and nothing assumed:
// prepare holds each until those come from where they belong. Only counts and codes leave in a summary, never a person.
export const MAX_CANDIDATES = 50;
const SNAKE = /^[a-z][a-z0-9_]{0,63}$/;
const codeOf = (e, fallback) => SNAKE.test(e?.code ?? '') ? e.code : fallback;
const fault = code => Object.assign(new Error(code), { code });

/** Read the source once, only when there is one and nothing holds the engine: { answer, summary }. Never fatal but for a rejected bearer. */
export async function readCandidates(source, { client, mayContinue, icp, at }) {
  const none = (state, reason) => ({ answer:null, summary:{ state, reason, people:0, refused:0 } });
  if (source?.state !== 'ready') return none('absent', 'candidate_source_missing');
  if (!icpCurrent(icp, at)) return none('not_needed', 'icp_not_current_approved');
  try { if (!mayContinue((await client.capabilities()).activation)) return none('unavailable', 'engine_held'); }
  catch (e) {
    if (codeOf(e) === 'receiver_unauthorized') throw e;
    mayContinue(null);
    return none('unavailable', codeOf(e, 'activation_unconfirmed'));
  }
  try { return { answer:await source.read({ revision:icp.revision }), summary:{ state:'read', reason:null, people:0, refused:0 } }; }
  catch (e) {
    if (codeOf(e) === 'receiver_unauthorized') throw e;
    return none('unavailable', codeOf(e, 'candidate_source_unavailable'));
  }
}

/**
 * The snapshot with a source's people in it: { snapshot, reason, people, refused }. `answer` is
 * { buyer_revision, observed_at, complete, candidates, suppressions }. The whole answer is refused when it was chosen for
 * another buyer than the one in the snapshot, was not read to its end, or is dated after the capture: half a list looks
 * like a whole one. One malformed or repeated person is left out and counted. People a snapshot file already holds stay.
 */
export function applyCandidates(raw, answer) {
  const snapshot = structuredClone(raw);
  const no = reason => ({ snapshot, reason, people:0, refused:0 });
  if (snapshot.candidates.length) return no('snapshot_has_candidates');
  if (!answer || typeof answer !== 'object' || !Array.isArray(answer.candidates) || !Array.isArray(answer.suppressions)) return no('candidate_answer_invalid');
  if (answer.buyer_revision !== snapshot.icp?.revision) return no('candidates_for_another_buyer');
  if (answer.complete !== true) return no('candidate_answer_incomplete');
  const before = capturedBy(snapshot.captured_at);
  if (!utcInstant(answer.observed_at) || !before(answer.observed_at)) return no('candidates_read_after_capture');
  if (answer.candidates.length > MAX_CANDIDATES) return no('candidate_answer_too_large');
  if (!answer.suppressions.every(x => typeof x?.candidate_id === 'string' && typeof x.reason === 'string' && Object.keys(x).length === 2)) return no('candidate_answer_invalid');
  const seen = new Set(), people = [];
  for (const given of answer.candidates) {
    try {
      const c = structuredClone(given);
      // Words and the Mindmake record never come from a list of people: drafting and Control Center's reader own them.
      c.draft = null;
      delete c.contact.prior_mindmake;
      validateCandidate(c, before);
      if (!isContactId(c.contact.contact_id) || seen.has(c.id) || seen.has(c.contact.contact_id)) continue;
      seen.add(c.id).add(c.contact.contact_id);
      people.push(c);
    } catch { /* counted below */ }
  }
  snapshot.candidates = people;
  snapshot.suppressions = [...snapshot.suppressions, ...structuredClone(answer.suppressions)];
  snapshot.coverage = { ...snapshot.coverage, candidates:true };
  return { snapshot, reason:null, people:people.length, refused:answer.candidates.length - people.length };
}

const ID = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,119}$/;
const SUBJECT = /^(?:contact|target|event):[A-Za-z0-9-]{1,64}$/;
const words = (v, max) => typeof v === 'string' && v.trim() === v && v.length > 0 && v.length <= max;
/** The desk's rules on what may be asked, and never an address or a phone number in it. Throws `research_request_invalid`. */
export function researchRequests(requests, kinds) {
  const ok = Array.isArray(requests) && requests.length >= 1 && requests.length <= 10 && new Set(requests.map(r => r?.request_id)).size === requests.length
    && requests.every(r => r && Object.keys(r).every(k => ['request_id', 'kind', 'subject_ref', 'query', 'why'].includes(k)) && ID.test(r.request_id ?? '') && kinds.includes(r.kind)
      && (r.subject_ref == null || SUBJECT.test(r.subject_ref)) && words(r.query, 400) && words(r.why, 300) && !/\S@\S/.test(r.query) && !/\+?\d[\d\s().-]{7,}\d/.test(r.query));
  if (!ok) throw fault('research_request_invalid');
  return requests.map(({ request_id, kind, subject_ref = null, query, why }) => ({ request_id, kind, subject_ref, query, why }));
}

/** Ask the research desk, only while nothing holds the engine, only for a kind it opens and inside the day's cap it states. Returns the rows; throws a code. */
export async function askResearch(client, requests, { mayContinue }) {
  const cap = await client.capabilities();
  if (!mayContinue(cap.activation)) throw fault('engine_held');
  if (cap.features?.research !== true || !cap.research) throw fault('research_not_served');
  const asked = researchRequests(requests, cap.research.kinds.filter(k => cap.research.per_day[k] > 0));
  for (const kind of new Set(asked.map(r => r.kind))) if (asked.filter(r => r.kind === kind).length > cap.research.per_day[kind]) throw fault('research_over_cap');
  return client.research(asked);
}
