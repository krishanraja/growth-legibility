import { readFileSync } from 'node:fs';
import { seal } from '../orchestrator.mjs';
import { ENGINE_STATE_KEYS, ENGINE_STATE_VERSION, VERSION, validateDirective } from '../guards/wire.mjs';

// Ruling (Krish, 2026-10-29): Not ready means a held activation state: no wake, no asks on his list, no growth council
// move, and the bearer stays valid. A held run still measures, inside the walls, so the North Star number stays read; it
// proposes nothing, asks him nothing, and reports exactly one hold naming what readiness needs.
//
// Two switches hold the engine, and either is enough:
//   - this repository's own flag, config/activation.json `{ "state": "held" | "active" }`. Missing, unreadable or any
//     other value reads as held: only a file that says `active` releases it;
//   - Control Center must explicitly say active. Its held directive overrides even an active capability.
export const HOLD_REASON = 'engine_held';
const CC_HELD_RULE = /^Krish has held this engine/;
const clip = (text, max) => text.length <= max ? text : `${text.slice(0, max - 3).trimEnd()}...`;

/** The local flag. Never throws: anything but a readable `{ "state": "active" }` is held. */
export function readActivation(path = new URL('../../config/activation.json', import.meta.url)) {
  try {
    const body = JSON.parse(readFileSync(path, 'utf8'));
    if (body?.state === 'active') return { state:'active', reason:null };
    if (body?.state === 'held') return { state:'held', reason:'local_flag_held' };
    return { state:'held', reason:'local_flag_unknown' };
  } catch { return { state:'held', reason:'local_flag_unreadable' }; }
}

// The CLI supplies the reader itself so a hold applied during a run is seen at the next boundary.
// An absent library argument, an unreadable file and a malformed response never grant permission.
export function localFlag(source) {
  try {
    const flag = typeof source === 'function' ? source() : source;
    return flag?.state === 'active' ? 'active' : 'held';
  } catch { return 'held'; }
}

/** Never reflect arbitrary capability text into a public run summary. */
export const activationState = value => ['active', 'held', 'paused', 'inactive'].includes(value) ? value : null;

export const directiveHolds = directive => CC_HELD_RULE.test(directive?.next_action?.instruction ?? '');

/** Who holds the engine this run: [] means it runs; otherwise 'krish_local' and/or 'control_center'. */
export function heldBy({ local = { state:'held' }, activation = null, directive = null } = {}) {
  const by = [];
  if (localFlag(local) !== 'active') by.push('krish_local');
  if (activation !== 'active' || directiveHolds(directive)) by.push('control_center');
  return by;
}

// A model-backed command has no running operate cycle. It needs its own current directive and
// a fresh check of the feature and both switches. Never expose an instruction or error body.
export async function modelAllowed(client, feature, local = readActivation) {
  if (localFlag(local) !== 'active') return false;
  try {
    const directive = validateDirective((await client.directive()).directive);
    if (directiveHolds(directive)) return false;
    const cap = await client.capabilities();
    return cap.features?.[feature] === true && !heldBy({ local, activation:cap.activation, directive }).length;
  } catch { return false; }
}

// What readiness needs, in plain words: every hold the run would otherwise have carried, then the standing items.
export function readinessNeeds(envelope, policy) {
  const open = (envelope.holds ?? []).map(h => h.reason).filter(r => r !== HOLD_REASON);
  if (!policy?.campaign?.activated_at) open.push('campaign_clock_not_activated');
  return [...new Set(open)];
}

// Activity lines that describe asks: never on a held report, whose only output for Krish is the hold.
const ASK_LINES = /^(?:Prepared \d+ named invitation|Recommended constraint:)/;

/** The one report a held run sends: measured objectives kept, no proposals, one hold. Sealed again. */
export function heldReport(envelope, { by, policy, unconfirmed = false }) {
  const needs = readinessNeeds(envelope, policy);
  if (unconfirmed) needs.unshift('activation_unconfirmed');
  const who = by.includes('control_center') && by.includes('krish_local') ? 'on Growth > Engines in Control Center and in config/activation.json'
    : by.includes('control_center') ? 'on Growth > Engines in Control Center' : 'in config/activation.json';
  const cause = unconfirmed ? 'Control Center did not confirm activation' : 'Krish has held this engine until it is ready';
  const detail = clip(`${cause} (Ruling, Krish, 2026-10-29), ${who}. Ready needs: ${needs.length ? needs.join(', ') : 'nothing open in this run'}. It clears when each of those is cleared and Krish releases the engine in both places. Nothing was proposed and nothing was sent.`, 1000);
  // A held run spends no credits, so it carries no credits_spent and says 1.0.0, or 1.20.0 when it carries the engine's
  // state (src/lib/engine-state.mjs): what it chases and what is next are not asks, and Krish's instruction is acked
  // blocked, engine held, so they stay.
  const { payload_sha256, credits_spent, ...body } = envelope;
  return seal({
    ...body,
    schema_version:ENGINE_STATE_KEYS.some(k => body[k] !== undefined) ? ENGINE_STATE_VERSION : VERSION,
    status:'held',
    activity:[...body.activity.filter(a => !ASK_LINES.test(a.line)),
      { line:clip(`${unconfirmed ? 'Activation unconfirmed' : 'Held by Krish'}: measured inside the walls, proposed nothing and put no ask on his list. Ready needs ${needs.length} item${needs.length === 1 ? '' : 's'}.`, 500), evidence_url:null }].slice(0, 40),
    proposals:[],
    holds:[{ reason:HOLD_REASON, detail }],
  });
}
