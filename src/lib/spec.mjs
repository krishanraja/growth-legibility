import { readFileSync } from 'node:fs';
import { calendarDay, canonical, sha256 } from '../guards/wire.mjs';
import { ladderRung } from './engine-state.mjs';
import { buyerKind } from './shop-buyer.mjs';

// The wave spec: the one plan Krish signs (docs/ENGINE-ARCHITECTURE.md, section 2). It is compiled by rule from what the
// repository and Control Center already hold: the week, the approved buyer's revision, the approved template's revision, the
// policy and the North Star's ladder. Nothing in it is measured or guessed, so the same facts always compile to the same
// bytes, and a yes is checked by compiling the spec again and comparing digests: when the buyer, the template or a limit has
// moved since, the digest differs, his yes no longer applies and the plan goes back to him. The plan's one offer, the 30-day free
// trial, was approved for the earlier buyer only. What a shop is offered is not decided, so a shop buyer has no plan (docs/SHOP-BUYER.md).
export const WAVE_DAYS = 14;
const DAY = 86_400_000;
const SCHEMA = JSON.parse(readFileSync(new URL('../../specs/wave-spec.schema.json', import.meta.url), 'utf8'));
const day = ms => new Date(ms).toISOString().slice(0, 10);
const same = (a, b) => canonical(a) === canonical(b);

/** The Monday (UTC) of the week `at` falls in. */
export function weekStart(at) {
  const ms = Date.parse(`${new Date(at).toISOString().slice(0, 10)}T00:00:00Z`);
  return day(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY);
}

const typeOf = v => v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v;
/** The first way `value` breaks the parts of JSON Schema the spec uses, as a path, or null. */
export function schemaBreak(value, schema = SCHEMA, path = 'spec') {
  if ('const' in schema) return same(value ?? null, schema.const) ? null : path;
  if (typeOf(value) !== schema.type) return path;
  if (schema.type === 'string' && ((schema.minLength ?? 0) > value.length || value.length > (schema.maxLength ?? Infinity) || (schema.pattern && !new RegExp(schema.pattern).test(value)))) return path;
  if (schema.type === 'integer' && (value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) return path;
  if (schema.type === 'array') {
    if (value.length < schema.minItems || value.length > schema.maxItems) return path;
    return value.map((v, i) => schemaBreak(v, schema.items, `${path}[${i}]`)).find(Boolean) ?? null;
  }
  if (schema.type === 'object') {
    const extra = Object.keys(value).find(k => !Object.hasOwn(schema.properties, k));
    if (extra) return `${path}.unknown`;
    return Object.entries(schema.properties).map(([k, s]) => Object.hasOwn(value, k) ? schemaBreak(value[k], s, `${path}.${k}`) : `${path}.${k}`).find(Boolean) ?? null;
  }
  return null;
}

/** A spec that holds: the schema, real dates in order, and at most 31 days. Throws `spec_invalid:<path>`. */
export function validateSpec(spec) {
  const at = schemaBreak(spec);
  if (at) throw new Error(`spec_invalid:${at}`);
  const { starts, ends } = spec.window;
  if (!calendarDay(starts) || !calendarDay(ends) || ends < starts || Date.parse(ends) - Date.parse(starts) > 31 * DAY) throw new Error('spec_invalid:spec.window');
  return spec;
}

/** The spec for the wave that starts on the Monday `starts`, or null when no approved buyer, no template revision or no decided offer is known. */
export function compileSpec({ starts, buyer, template, policy, northStar = null }) {
  if (buyer?.status !== 'approved' || !buyer.revision || !/^[0-9a-f]{40}$/.test(template?.sha ?? '') || buyerKind(buyer) !== 'earlier') return null;
  const ends = day(Date.parse(`${starts}T00:00:00Z`) + (WAVE_DAYS - 1) * DAY);
  const perRun = Math.min(policy.max_actions, 5);
  const rung = ladderRung(northStar, `${ends}T00:00:00Z`);
  const success = rung === null ? [{ metric:'first_trusted_reads', source:'app_export', at_least:1 }] : [{ metric:'weekly_builders', source:'app_export', at_least:rung }];
  return validateSpec({
    spec_version:'1.0.0', wave_id:`wave-${starts}`,
    why:'Invite named people who fit the approved buyer to a 30-day free trial, one researched email at a time, and learn whether any of them makes a trusted read. Each email comes to Krish first, and he sends it.',
    objectives:['activated', 'returning', 'net'], window:{ starts, ends, tz:'UTC' },
    audience:{ icp_ref:`control-center:product_icp@${buyer.revision}`, fixed:true },
    play:{ id:'named_invitation', template:`docs/OUTREACH-TEMPLATE.md@${template.sha}`, max_items:perRun * 4 },
    offer:{ kind:'free_trial_30_days_for_feedback', fixed:true },
    channel:{ kind:'email_draft_he_sends', mailbox:'control-center:mailbox:krish' },
    budgets:{ items_per_run:perRun, spend_usd:0 },
    gates:['plan', 'each_go_live', 'check_in_monday_and_thursday'], success,
  });
}

export const specPayload = spec => canonical(spec);

/**
 * The spec his yes stands for, or a code. `ours` is the same wave compiled again now. His yes is always to our digest; when
 * he changed it first, amended_sha256 must be the digest of his version, which must still be a whole spec for the same wave,
 * buyer, template and dates no longer than ours.
 */
export function signedSpec(decision, ours) {
  if (!ours || decision.payload_sha256 !== sha256(specPayload(ours))) return { ok:false, reason:'plan_changed_since_approval' };
  if (!decision.amended) return { ok:true, spec:ours, amended:false };
  if (!amendmentHolds(decision)) return { ok:false, reason:'amended_spec_invalid' };
  try {
    const spec = validateSpec(JSON.parse(decision.exact_payload));
    if (spec.wave_id !== ours.wave_id || !same(spec.audience, ours.audience) || spec.play.template !== ours.play.template || spec.window.ends > ours.window.ends) throw new Error('spec_invalid:spec.bound');
    return { ok:true, spec, amended:true };
  } catch { return { ok:false, reason:'amended_spec_invalid' }; }
}

/** Whether amended_sha256 is the digest of exactly his version (ENGINE-PROTOCOL.md, "Amend"). */
export function amendmentHolds({ exact_payload = null, amount_usd = null, amended_sha256 }) {
  return typeof exact_payload === 'string' && amended_sha256 === sha256({ amount_usd, exact_payload });
}
