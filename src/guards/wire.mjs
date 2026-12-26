import { createHash } from 'node:crypto';

export const VERSION = '1.0.0';
// Control Center protocol 1.1.0: a proposal may carry stage and parent_proposal_id, the steps of the approval loop
// (ENGINE-PROTOCOL.md, "Autonomy: plan, then go-live"). The report says 1.1.0 only for them, or a later version it needs anyway.
export const STAGE_VERSION = '1.1.0';
// 1.62.0: a forecast on an objective (features.forecast), whether the present way of working reaches this week's step.
export const FORECAST_VERSION = '1.62.0';
export const READING_STALE = 'reading_stale';
// Control Center protocol 1.12.0: a send may carry a version 2 email action, which Krish's Clear drafts into his own Gmail
// (ENGINE-PROTOCOL.md, "Legibility drafts in his own box"). This engine raises its report to 1.12.0 only for that field, only
// when the capabilities serve it (features.draft_press), and otherwise sends 1.0.0 exactly as before.
export const DRAFT_PRESS_VERSION = '1.12.0';
// Control Center protocol 1.16.0: a report may carry credits_spent[], the prepaid credits the run spent of this engine's
// share (ENGINE-PROTOCOL.md, "Prepaid credits"). The report says 1.16.0 only for that field, and only when it carries one.
export const CREDITS_VERSION = '1.16.0';
// Control Center protocol 1.20.0: a report may carry priorities, obsessions, next_steps and instruction_acks, the engine's
// state on every place in Control Center and what it did with Krish's instruction (ENGINE-PROTOCOL.md, "Krish's instruction
// and the engine's state"). They travel only when the directive says features.engine_state, and the report says 1.20.0 only
// when it carries one of them. Within 1.x Control Center only adds, so a 1.20.0 report may also carry a version 2 email
// action or credits_spent.
export const ENGINE_STATE_VERSION = '1.20.0';
export const ENGINE_STATE_KEYS = Object.freeze(['priorities', 'obsessions', 'next_steps', 'instruction_acks']);
// Control Center's limits (src/lib/growthEngines.ts, PRIORITIES_MAX and its neighbours).
export const STATE_LIMITS = Object.freeze({ priorities:5, obsessions:3, next_steps:5, instruction_acks:5, line:200, ack_line:280 });
/** Krish's instruction id, as Control Center mints it: ki_ and 24 hex characters. */
export const INSTRUCTION_ID = /^ki_[0-9a-f]{24}$/;
// Control Center refuses the whole report when a state line names an address or a phone number (lineCarriesContact), so
// this boundary refuses it first, by the same two patterns.
const EMAIL_IN_TEXT = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
const PHONE_RUN = /\+?\d[\d\s().-]{8,}\d/g;
/** Whether a line names an address or a phone number, by Control Center's own rule. */
export const lineCarriesContact = t => EMAIL_IN_TEXT.test(t) || (t.match(PHONE_RUN) ?? []).some(r => r.replace(/\D/g, '').length >= 10);
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/;
/** One plain state line: text on one line, trimmed, at most `max`, with no address or phone number. */
export const stateLine = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && v.trim() === v && !CONTROL_CHAR.test(v) && !lineCarriesContact(v);
const ymd = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
export { ymd as calendarDay };
// Control Center only ever adds within 1.x (ENGINE-PROTOCOL.md, "Versions"), so what it
// serves may be any 1.x while this engine sends 1.0.0. On 2026-10-19 it began serving 1.1.0
// and an exact match here stopped every run with receiver_contract_mismatch.
export const SERVED = /^1\.\d+\.\d+$/;
/** Whether Control Center takes the version this engine sends (1.0.0 unless another is named). */
export function receiverTakes(cap, version = VERSION) {
  return Array.isArray(cap?.schema_versions) ? cap.schema_versions.includes(version) : cap?.schema_version === version;
}
/** Is the 1.x version `v` at least `min`? Anything that is not 1.x.y is not. */
export function atLeast(v, min) {
  if (!SERVED.test(v ?? '') || !SERVED.test(min)) return false;
  const [a, b] = [v, min].map(s => s.split('.').map(Number));
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return true;
}
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  }
  if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) throw new Error('non_json_value');
  return JSON.stringify(value);
}
export const sha256 = value => createHash('sha256').update(typeof value === 'string' ? value : canonical(value)).digest('hex');
export const fail = (condition, label) => { if (!condition) throw new Error(`invalid_contract:${label}`); };
const text = (v, max = 2000) => typeof v === 'string' && v.length > 0 && v.length <= max;
const date = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v) || !Number.isFinite(Date.parse(v))) return false;
  return new Date(v).toISOString() === (v.includes('.') ? v : v.replace('Z','.000Z'));
};
export { date as utcInstant };
// A real UTC instant no later than the capture.
export const capturedBy = capturedAt => v => date(v) && Date.parse(v) <= Date.parse(capturedAt);
const num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const id = v => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/.test(v);
const bool = v => typeof v === 'boolean';
const allowed = (v, items) => items.includes(v);
function keys(v, permitted, label) {
  fail(v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).every(k=>permitted.includes(k)), `unknown_fields_${label}`);
}
export function validatePolicy(p) {
  keys(p,['schema_version','trust_gate','max_actions','max_candidate_age_days','max_followups','max_snapshot_age_hours','source_review_due','campaign'],'policy');
  fail(p?.schema_version === VERSION, 'policy_version');
  fail(p.trust_gate === 0.7, 'trust_gate_locked');
  fail(Number.isInteger(p.max_actions) && p.max_actions > 0 && p.max_actions <= 5, 'action_cap');
  fail(p.max_followups === 1 && p.max_candidate_age_days > 0 && p.max_candidate_age_days <= 30, 'contact_limits');
  fail(p.max_snapshot_age_hours > 0 && p.max_snapshot_age_hours <= 24, 'snapshot_freshness');
  fail(date(p.source_review_due), 'source_review_due');
  fail(p.campaign && (p.campaign.activated_at === null || date(p.campaign.activated_at)), 'activation');
  fail(p.campaign.duration_days === 30, 'campaign_duration');
  for (const k of ['gross','net','keys','activated','returning','feedback','partners']) fail(Number.isInteger(p.campaign.targets?.[k]) && p.campaign.targets[k]>0, `target_${k}`);
  return p;
}
// A4 opt-in. A touch may predate enrolment or be inherited from an earlier landing.
// It is a private source hint, never an experiment assignment, receipt or permission.
const TOUCH_FIELDS = ['invitation_id','utm_source','utm_medium','utm_campaign','referrer_host','directory','client','touched_at'];
const DIRECTORIES = ['mcp_registry','claude_directory','smithery','glama','pulsemcp'];
const UTM = /^[a-z0-9][a-z0-9._:-]{0,99}$/;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const PRIVATE_VALUE = /(?:^|[^\d])\d{1,3}(?:\.\d{1,3}){3}(?:$|[^\d])|:\/\/|::|(?:[a-f0-9]{1,4}:){7}[a-f0-9]{1,4}|(?:^|[^a-z0-9])(?:lgk_|bearer\s)|@/i;
function attributionTouch(t, before, firstKey) {
  if (t === null) return;
  keys(t, TOUCH_FIELDS, 'attribution_touch');
  fail(TOUCH_FIELDS.every(k => Object.hasOwn(t, k)) && before(t.touched_at), 'attribution_touch');
  const label = (v, pattern, max) => v === null || text(v, max) && pattern.test(v) && !PRIVATE_VALUE.test(v) && !lineCarriesContact(v);
  fail(label(t.invitation_id, /^legibility:[A-Za-z0-9:._-]+$/, 120), 'attribution_invitation');
  fail([t.utm_source, t.utm_medium, t.utm_campaign].every(v => label(v, UTM, 100)), 'attribution_utm');
  const host = t.referrer_host;
  fail(host === null || label(host, /^[a-z0-9.-]+$/, 253) && host.split('.').every(part => HOST_LABEL.test(part)), 'attribution_host');
  fail(t.directory === null || DIRECTORIES.includes(t.directory), 'attribution_directory');
  fail(t.client === null || firstKey && label(t.client, /^[A-Za-z0-9][A-Za-z0-9 ._:/-]{0,99}$/, 100), 'attribution_client');
}

export const hasAttribution = s => s.accounts.some(a => Object.hasOwn(a, 'attribution')) || s.reads.some(r => Object.hasOwn(r, 'key_id'));

export function validateSnapshot(s, at) {
  keys(s,['schema_version','snapshot_id','mode','captured_at','app_revision','window','coverage','icp','accounts','reads','events','settlements','billing','partners','spend','feedback','benchmark','suppressions','candidates','opportunities'],'snapshot');
  fail(date(at), 'run_clock');
  fail(s?.schema_version === VERSION && id(s.snapshot_id), 'snapshot_version_id');
  fail(allowed(s.mode, ['synthetic','live']) && date(s.captured_at), 'mode_capture');
  fail(Date.parse(s.captured_at) <= Date.parse(at), 'future_capture');
  fail(text(s.app_revision, 100), 'app_revision');
  fail(s.window && date(s.window.start) && date(s.window.end) && bool(s.window.complete), 'window');
  keys(s.window,['start','end','complete'],'window');
  fail(Date.parse(s.window.start) < Date.parse(s.window.end) && Date.parse(s.window.end) <= Date.parse(s.captured_at), 'window_order');
  fail(s.coverage && typeof s.coverage === 'object', 'coverage');
  for (const k of ['events','accounts','reads','settlements','billing','partners','spend','feedback','candidates','opportunities']) fail(bool(s.coverage[k]), `coverage_${k}`);
  for (const k of ['accounts','reads','events','settlements','billing','partners','feedback','candidates','opportunities','suppressions']) {
    fail(Array.isArray(s[k]) && s[k].length <= 100000, k);
    if (k !== 'suppressions') {
      const seen = new Map();
      for (const row of s[k]) {
        fail(row && id(row.id), `${k}_id`);
        if (seen.has(row.id)) fail(canonical(seen.get(row.id)) === canonical(row), `${k}_conflicting_duplicate`);
        seen.set(row.id, row);
      }
      s[k] = [...seen.values()];
    }
  }
  const before = capturedBy(s.captured_at);
  const attributed = hasAttribution(s);
  if (attributed) fail(s.accounts.every(a => Object.hasOwn(a,'attribution')) && s.reads.every(r => Object.hasOwn(r,'key_id')), 'attribution_incomplete');
  for (const a of s.accounts) {
    keys(a,['id','canonical_id','email_verified','use_case','relevant_context','is_internal','enrolled_at','api_key_created_at','acquisition_source','production_agent','attribution'],'account');
    fail(bool(a.email_verified) && bool(a.relevant_context) && bool(a.is_internal) && bool(a.production_agent), 'account_flags');
    fail(typeof a.use_case === 'string' && a.use_case.length <= 2000 && text(a.acquisition_source, 120), 'account_context');
    fail(before(a.enrolled_at) && (a.api_key_created_at === null || before(a.api_key_created_at)), 'account_dates');
    fail(a.canonical_id === undefined || id(a.canonical_id), 'canonical_identity');
    if (attributed) {
      keys(a.attribution, ['enrolment','first_key'], 'attribution');
      attributionTouch(a.attribution.enrolment, before, false);
      attributionTouch(a.attribution.first_key, before, true);
      fail(a.attribution.first_key === null || a.api_key_created_at !== null, 'attribution_key_absent');
    }
  }
  const accountIds = new Set(s.accounts.map(a => a.id));
  const byId = new Map(s.accounts.map(a => [a.id,a]));
  const owners = new Map(), keyOwners = new Map();
  for (const a of s.accounts) {
    const seen = new Set(); let current = a;
    while (current.canonical_id && current.canonical_id !== current.id) {
      fail(accountIds.has(current.canonical_id), 'dangling_canonical_identity');
      fail(!seen.has(current.id), 'cyclic_canonical_identity');
      seen.add(current.id); current=byId.get(current.canonical_id);
    }
    owners.set(a.id, current.id);
  }
  for (const r of s.reads) {
    keys(r,['id','account_id','occurred_at','interface','product_present','confidence','calibration_version','cost_usd','method','failure_reason','session_id','key_id'],'read');
    fail(accountIds.has(r.account_id) && before(r.occurred_at), 'read_identity_date');
    if (attributed && r.key_id !== null) {
      fail(typeof r.key_id === 'string' && /^key_[0-9a-f]{64}$/.test(r.key_id), 'read_key');
      const owner = owners.get(r.account_id);
      fail(!keyOwners.has(r.key_id) || keyOwners.get(r.key_id) === owner, 'read_key_owner');
      keyOwners.set(r.key_id, owner);
    }
    fail(allowed(r.interface, ['api','mcp','testbench']) && bool(r.product_present), 'read_type');
    fail(num(r.confidence) && r.confidence <= 1 && num(r.cost_usd), 'read_numbers');
    fail(typeof r.calibration_version === 'string' && text(r.method, 100) && text(r.session_id, 160), 'read_provenance');
    fail(r.failure_reason === null || text(r.failure_reason, 200), 'read_failure');
    fail(r.failure_reason === null || !r.product_present || r.confidence < 0.7 || !r.calibration_version.trim(), 'read_conflicting_success');
  }
  for (const e of s.events) {keys(e,['id','type','account_id','occurred_at','source'],'event');fail(before(e.occurred_at) && text(e.type, 100) && text(e.source, 120) && (e.account_id === null || accountIds.has(e.account_id)), 'event');}
  for (const b of s.billing) {keys(b,['id','occurred_at','status','amount_usd','source'],'billing');fail(before(b.occurred_at) && allowed(b.status,['settled','refunded','failed']) && num(b.amount_usd) && b.source === 'human_signup', 'billing');}
  for (const x of s.settlements) {keys(x,['id','occurred_at','network','status','payer','amount_usd'],'settlement');fail(before(x.occurred_at) && allowed(x.network,['base-mainnet','base-sepolia']) && allowed(x.status,['settled','failed']) && allowed(x.payer,['agent','human']) && num(x.amount_usd), 'settlement');}
  for (const p of s.partners) {keys(p,['id','distributed_at'],'partner');fail(p.distributed_at === null || before(p.distributed_at), 'partner');}
  for (const f of s.feedback) {keys(f,['id','account_id','occurred_at'],'feedback');fail(accountIds.has(f.account_id) && before(f.occurred_at), 'feedback');}
  keys(s.spend,['paid_media_usd'],'spend');
  fail(num(s.spend?.paid_media_usd), 'spend');
  validateIcp(s.icp, before);
  fail(s.benchmark && typeof s.benchmark.selection_method === 'string' && bool(s.benchmark.consented), 'benchmark');
  keys(s.benchmark,['selection_method','consented'],'benchmark');
  for(const c of s.candidates) validateCandidate(c, before);
  for(const o of s.opportunities) {keys(o,['id','kind','title','url','evidence_url','observed_at','status','effort_minutes'],'opportunity');fail(date(o.observed_at),'opportunity_date');}
  for(const x of s.suppressions) {keys(x,['candidate_id','reason'],'suppression');fail(id(x.candidate_id)&&text(x.reason,500),'suppression');}
  return s;
}
// The buyer, as snapshot.icp and as Control Center serves it in the directive (protocol 1.13.0, `icp`): one rule for both.
// `before` bounds reviewed_at by the capture (or, for the directive, the run clock).
export const ICP_KEYS = Object.freeze(['product_slug','source','buyer_definition','status','revision','reviewed_at']);
export function validateIcp(icp, before) {
  fail(icp && allowed(icp.status,['approved','proposed','missing']), 'icp');
  keys(icp,ICP_KEYS,'icp');
  if (icp.status === 'approved') {
    fail(icp.product_slug === 'legibility' && icp.source === 'control-center:product_icp', 'icp_product_source');
    fail(text(icp.revision,200) && before(icp.reviewed_at) && text(icp.buyer_definition,4000), 'icp_definition_provenance');
  }
  return icp;
}
// contact.prior_mindmake is Control Center's Mindmake record for the person, copied unchanged from its reader.
// Absent means unknown, which prepare holds; null is refused, so a failed join can never read as none.
const MINDMAKE_RECORD = ['state','by','state_at','last_touch_at','record_url'];
const MINDMAKE_STATES = ['none','unknown','open','client','drafted','sent','replied','met'];
const recordLink = v => {
  if (!text(v, 2000) || !/^https:\/\/\S+$/.test(v)) return false;
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
};
// contact.contact_id is the person's Control Center contact id, the only key the runner reads their Mindmake record by
// (src/lib/prior-outreach.mjs). Optional: absent, no record can be read and the candidate holds as unknown. A lowercase
// uuid only, never a name, an address or a guess.
export const isContactId = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
/** One Mindmake record, by the rules of the table in contracts/README.md; `before` bounds its dates by the capture. */
export function validateMindmakeRecord(m, before) {
  keys(m,MINDMAKE_RECORD,'candidate_prior_mindmake');
  fail(MINDMAKE_RECORD.every(k=>Object.hasOwn(m,k)), 'candidate_prior_mindmake_shape');
  fail(allowed(m.state,MINDMAKE_STATES), 'candidate_prior_mindmake_state');
  fail(m.state==='unknown' ? m.record_url===null : recordLink(m.record_url), 'candidate_prior_mindmake_record');
  const sender = m.state==='met' ? m.by==='krish' : ['sent','replied'].includes(m.state) ? allowed(m.by,['krish','other']) : m.by===null;
  const dated = ['none','unknown'].includes(m.state) ? m.state_at===null && m.last_touch_at===null
    : ['open','client'].includes(m.state) ? (m.state_at===null||before(m.state_at)) && (m.last_touch_at===null||before(m.last_touch_at))
    : before(m.state_at) && before(m.last_touch_at);
  fail(sender && dated && (m.state_at===null||m.last_touch_at===null||Date.parse(m.last_touch_at)>=Date.parse(m.state_at)), 'candidate_prior_mindmake_shape');
  return m;
}
export function validateCandidate(c, before) {
  keys(c,['id','account_id','pool','company','project','channel','current_signal','relationship','scores','draft','contact','partner_id','shop','visit'],'candidate');
  keys(c.current_signal,['text','url','observed_at'],'candidate_signal');
  keys(c.relationship,['kind','evidence','url'],'candidate_relationship');
  keys(c.scores,['fit','project','relationship','distribution','timing'],'candidate_scores');
  keys(c.contact,['status','last_sent_at','followups','contact_id','prior_mindmake'],'candidate_contact');
  if(c.draft!==null)keys(c.draft,['text','source_refs'],'candidate_draft');
  fail(date(c.current_signal.observed_at) && (c.contact.last_sent_at===null||before(c.contact.last_sent_at)), 'candidate_dates');
  fail(!Object.hasOwn(c.contact,'contact_id') || isContactId(c.contact.contact_id), 'candidate_contact_id');
  if(Object.hasOwn(c.contact,'prior_mindmake')) validateMindmakeRecord(c.contact.prior_mindmake, before);
  if(Object.hasOwn(c,'shop')) validateShop(c.shop, before);
  if(Object.hasOwn(c,'visit')) validateVisit(c.visit, before);
  return c;
}
// What was read about the shop a person answers for (docs/SHOP-BUYER.md, "Who fits"): each fact is a value or null for unknown,
// with the public page it was read on and when. The shape only; src/lib/shop-fit.mjs decides what the facts mean.
const shopHost = v => text(v,253) && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(v) && !v.startsWith('www.');
const SHOP_FACTS = { sells_online:bool, staff:v => Number.isSafeInteger(v) && v >= 0, platform:v => text(v,120), title:v => text(v,160), agency_runs:bool };
// One visit, in the words of the product's own public answer about a shop: where it stopped, and whether it could buy.
function validateVisit(v, before) {
  keys(v,['shop','visited_at','can_buy','stopped_at','record_url'],'candidate_visit');
  fail(shopHost(v.shop) && before(v.visited_at) && allowed(v.can_buy,['yes','no','not_known']) && (v.stopped_at === null || text(v.stopped_at,60)) && recordLink(v.record_url), 'candidate_visit');
}
function validateShop(s, before) {
  keys(s,['site','first_name',...Object.keys(SHOP_FACTS)],'candidate_shop');
  fail(shopHost(s.site), 'candidate_shop_site');
  fail(!Object.hasOwn(s,'first_name') || (text(s.first_name,40) && /^\p{L}[\p{L}\p{M}'\u2019 -]*$/u.test(s.first_name)), 'candidate_shop_first_name');
  for (const [name, valid] of Object.entries(SHOP_FACTS)) {
    if (!Object.hasOwn(s,name)) continue;
    keys(s[name],['value','url','observed_at'],'candidate_shop_fact');
    fail((s[name].value === null || valid(s[name].value)) && recordLink(s[name].url) && before(s[name].observed_at), 'candidate_shop_fact');
  }
}
export function validateReport(r) {
  keys(r,['schema_version','engine_id','product_slug','run_id','mode','observed_at','source','status','scorecard','actions','holds','opportunities','payload_sha256'],'report');
  fail(r?.schema_version === VERSION && r.engine_id === 'growth-legibility' && r.product_slug === 'legibility', 'report_identity');
  fail(/^gl_[a-f0-9]{64}$/.test(r.run_id) && date(r.observed_at), 'report_run');
  fail(allowed(r.mode,['live','synthetic']) && allowed(r.status,['ready','held','degraded']), 'report_status');
  fail(r.source && text(r.source.snapshot_id) && /^[a-f0-9]{64}$/.test(r.source.snapshot_sha256) && date(r.source.captured_at) && text(r.source.app_revision) && /^[a-f0-9]{64}$/.test(r.source.corpus_sha256), 'report_source');
  keys(r.source,['snapshot_id','snapshot_sha256','captured_at','app_revision','corpus_sha256'],'report_source');
  fail(r.scorecard?.metrics && r.scorecard?.recommendation && Array.isArray(r.scorecard.tripwires), 'report_scorecard');
  fail(Array.isArray(r.actions) && r.actions.length <= 5 && Array.isArray(r.holds) && Array.isArray(r.opportunities), 'report_work');
  for (const a of r.actions) fail(['pending_human','work_required'].includes(a.status), 'action_authority');
  const { payload_sha256, ...body } = r;
  fail(payload_sha256 === sha256(body), 'report_digest');
  return r;
}

// Control Center growth engine protocol 1.0.0 (ADR-038). docs/control-center/engine-report.schema.json is the wire shape.
// Every object is closed: the server refuses an unknown field, so this boundary refuses it first.
export const PROTOCOL = Object.freeze({ slug:'legibility', engine_id:'growth-legibility', product_slug:'legibility' });
const protocolId = v => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9:._-]{0,119}$/.test(v);
const snake = v => typeof v === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(v);
const hex64 = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const dateTime = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v));
const str = (v, max) => typeof v === 'string' && v.length <= max;
const line = (v, max) => str(v, max) && v.length > 0;
const orNull = (v, test) => v === null || v === undefined || test(v);
const https = v => typeof v === 'string' && /^https:\/\/\S+$/.test(v);
const list = (v, max, label) => fail(v === undefined || (Array.isArray(v) && v.length <= max), label);

// The version 2 email action (protocol 1.6.0 shape, 1.12.0 basis), exactly as Control Center's parseActionV2 reads it, and
// stricter where this engine is: its own box, its contact, and the Mindmake record it was written from, always.
export const ACTION_V2_KEYS = Object.freeze(['version','channel','recipient_contact_id','subject','body','form','mailbox','prior_mindmake']);
// Only a record that lets an invitation through travels as a basis; unknown, open and client are held before this point.
const BASIS_STATES = ['none','drafted','sent','replied','met'];
/** The person's own record in Control Center, the one link its reader gives (api/_priorOutreach.ts). */
export const controlCenterPersonLink = id => `https://controlcenter.krishraja.com/#/people?person=${id}`;
/** Whether exact words are meant as a version 2 action (JSON naming version 2), as Control Center decides it. */
export function isActionV2Text(v) {
  if (typeof v !== 'string' || !v.trimStart().startsWith('{')) return false;
  try { const a = JSON.parse(v); return a !== null && typeof a === 'object' && !Array.isArray(a) && a.version === 2; } catch { return false; }
}
// Control Center trims the subject and the words before it drafts; ours carry no edge whitespace, so what Krish sees is what
// lands in Gmail.
const trimmed = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && v.trim() === v;
/**
 * One version 2 email action, as text. `capturedAt` bounds the record's dates by the snapshot's capture.
 * Returns the parsed action; anything else is refused with an invalid_contract code.
 */
export function validateActionV2(text, capturedAt) {
  fail(typeof text === 'string' && text.length <= 8000, 'action_v2_text');
  let a; try { a = JSON.parse(text); } catch { a = null; }
  keys(a, ACTION_V2_KEYS, 'action_v2');
  fail(ACTION_V2_KEYS.every(k => Object.hasOwn(a, k)), 'action_v2_shape');
  fail(a.version === 2 && a.channel === 'email' && a.form === null, 'action_v2_email');
  fail(isContactId(a.recipient_contact_id), 'action_v2_recipient');
  fail(trimmed(a.subject, 200) && !/[\r\n]/.test(a.subject), 'action_v2_subject');
  fail(trimmed(a.body, 7000), 'action_v2_body');
  fail(a.mailbox === 'krish', 'action_v2_mailbox');
  fail(date(capturedAt), 'action_v2_capture');
  validateMindmakeRecord(a.prior_mindmake, capturedBy(capturedAt));
  fail(allowed(a.prior_mindmake.state, BASIS_STATES) && a.prior_mindmake.record_url === controlCenterPersonLink(a.recipient_contact_id), 'action_v2_basis');
  return a;
}
// Every file the words were written from, by its git blob SHA on the default branch, as Control Center re-reads it before his
// press (api/_sourceRevision.ts). Paths use '/' on every platform, never '..'.
const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
export function validateSourceRevision(revs) {
  fail(Array.isArray(revs) && revs.length >= 1 && revs.length <= 8, 'source_revision_count');
  for (const s of revs) {
    keys(s, ['repo','path','sha'], 'source_revision');
    fail(typeof s.repo === 'string' && REPO.test(s.repo) && line(s.path, 300) && !/\\/.test(s.path) && !/(^|\/)\.\.(\/|$)/.test(s.path) && !s.path.startsWith('/') && /^[0-9a-f]{40}$/.test(s.sha ?? ''), 'source_revision_entry');
  }
  return revs;
}
const SUBJECT_REF = /^contact:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const civilDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
/** A forecast on an objective (1.62.0), as Control Center's parseForecast reads it: anything not measured makes the answer unknown. */
export function validateForecast(f) {
  const count = v => v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
  keys(f, ['from','to','needed','happened','reaches','basis','inputs'], 'engine_forecast');
  fail(civilDay(f.from) && civilDay(f.to) && f.to >= f.from, 'engine_forecast_days');
  fail(count(f.needed) && count(f.happened) && allowed(f.reaches, ['yes','no','unknown']), 'engine_forecast_counts');
  fail(line(f.basis, 1000) && f.basis.trim() === f.basis, 'engine_forecast_basis');
  fail(Array.isArray(f.inputs) && f.inputs.length <= 8, 'engine_forecast_inputs');
  for (const i of f.inputs) { keys(i, ['measure','needed','happened'], 'engine_forecast_input'); fail(line(i.measure, 120) && count(i.needed) && count(i.happened), 'engine_forecast_input'); }
  fail(f.reaches === 'unknown' || ![f, ...f.inputs].some(x => x.needed === null || x.happened === null), 'engine_forecast_blind');
  return f;
}

export function validateEngineEnvelope(r) {
  keys(r,['schema_version','engine_id','product_slug','run_id','mode','observed_at','source','status','objectives','activity','proposals','events','holds','credits_spent',...ENGINE_STATE_KEYS,'payload_sha256'],'engine_report');
  fail([VERSION, STAGE_VERSION, DRAFT_PRESS_VERSION, CREDITS_VERSION, ENGINE_STATE_VERSION, FORECAST_VERSION].includes(r.schema_version) && line(r.engine_id, 64) && line(r.product_slug, 64), 'engine_report_identity');
  const draftPress = [DRAFT_PRESS_VERSION, CREDITS_VERSION, ENGINE_STATE_VERSION, FORECAST_VERSION].includes(r.schema_version);
  fail(protocolId(r.run_id) && allowed(r.mode,['live','synthetic']) && dateTime(r.observed_at), 'engine_report_run');
  fail(allowed(r.status,['ready','held','degraded']), 'engine_report_status');
  keys(r.source,['revision','captured_at'],'engine_report_source');
  fail(str(r.source.revision, 128) && dateTime(r.source.captured_at), 'engine_report_source');
  list(r.objectives, 20, 'engine_report_objectives');
  for (const o of r.objectives ?? []) {
    keys(o,['key','value','unit','window_start','window_end','timezone','availability','reason',...(r.schema_version === FORECAST_VERSION ? ['forecast'] : [])],'engine_objective');
    if (o.forecast !== undefined) validateForecast(o.forecast);
    fail(snake(o.key) && (o.value === null || (typeof o.value === 'number' && Number.isFinite(o.value))) && str(o.unit, 40), 'engine_objective_value');
    fail(allowed(o.availability,['measured','missing','stale']) && orNull(o.reason, v => str(v, 500)), 'engine_objective_availability');
    fail(o.availability === 'measured' ? o.value !== null : line(o.reason ?? '', 500), 'engine_objective_unknown_needs_reason');
    fail(orNull(o.window_start, dateTime) && orNull(o.window_end, dateTime) && orNull(o.timezone, v => str(v, 64)), 'engine_objective_window');
  }
  // 1.62.0: the version only for a forecast or an old reading.
  fail(r.schema_version !== FORECAST_VERSION || (r.objectives ?? []).some(o => o.forecast) || (r.holds ?? []).some(h => h.reason === READING_STALE), 'engine_report_1_62_0_without_forecast');
  list(r.activity, 40, 'engine_report_activity');
  for (const a of r.activity ?? []) { keys(a,['line','evidence_url'],'engine_activity'); fail(line(a.line, 500) && orNull(a.evidence_url, https), 'engine_activity'); }
  list(r.proposals, 10, 'engine_report_proposals');
  const proposalIds = new Set();
  for (const p of r.proposals ?? []) {
    keys(p,['proposal_id','title','why','kind','wall','amount_usd','channel','objective_key','exact_payload','payload_sha256','evidence','close_condition','expires_at',
      ...(r.schema_version === VERSION ? [] : ['stage','parent_proposal_id']), ...(draftPress ? ['subject_ref','source_revision'] : [])],'engine_proposal');
    // 1.1.0, as Control Center's parseProposal reads it: a plan waits behind a wall, a go-live goes out through one and names its
    // plan, a check-in is a strategy call on its plan with its progress in words.
    fail(orNull(p.stage, v => allowed(v, ['plan','go_live','check_in'])) && orNull(p.parent_proposal_id, v => protocolId(v) && v !== p.proposal_id), 'engine_proposal_stage');
    fail(p.stage !== 'plan' || p.wall !== 'none', 'engine_proposal_plan_wall');
    fail(p.stage !== 'go_live' || (allowed(p.wall, ['send','post','spend']) && p.parent_proposal_id), 'engine_proposal_go_live');
    fail(p.stage !== 'check_in' || (p.wall === 'strategy' && p.parent_proposal_id && line(p.exact_payload ?? '', 8000)), 'engine_proposal_check_in');
    // 1.12.0: a version 2 email action travels only at 1.12.0, only on a prepared send, naming the same person in subject_ref,
    // with the files its words were written from, and its digest binding exactly that action. Nothing else carries these.
    if (isActionV2Text(p.exact_payload)) {
      fail(draftPress, 'engine_proposal_action_v2_needs_1_12_0');
      fail(p.wall === 'send' && p.kind === 'prepared' && p.channel === 'email', 'engine_proposal_action_v2_send');
      const action = validateActionV2(p.exact_payload, r.source?.captured_at);
      fail(p.subject_ref === `contact:${action.recipient_contact_id}`, 'engine_proposal_action_v2_subject');
      validateSourceRevision(p.source_revision);
      fail(p.payload_sha256 === sha256(p.exact_payload), 'engine_proposal_action_v2_digest');
    } else {
      fail(p.subject_ref === undefined && p.source_revision === undefined, 'engine_proposal_v2_fields_without_action');
    }
    if (p.subject_ref !== undefined) fail(SUBJECT_REF.test(p.subject_ref), 'engine_proposal_subject_ref');
    fail(protocolId(p.proposal_id) && !proposalIds.has(p.proposal_id), 'engine_proposal_id'); proposalIds.add(p.proposal_id);
    fail(line(p.title, 160) && line(p.why, 1000) && allowed(p.kind,['advice','prepared','autonomous']) && allowed(p.wall,['none','spend','send','post','strategy']), 'engine_proposal_shape');
    fail(orNull(p.amount_usd, v => typeof v === 'number' && Number.isFinite(v) && v >= 0) && orNull(p.channel, v => str(v, 60)) && orNull(p.objective_key, snake) && orNull(p.exact_payload, v => str(v, 8000)), 'engine_proposal_fields');
    fail(hex64(p.payload_sha256) && orNull(p.expires_at, dateTime), 'engine_proposal_digest');
    fail(!(p.kind === 'autonomous' && p.wall !== 'none'), 'engine_proposal_autonomous_behind_wall');
    fail(!['send','post'].includes(p.wall) || line(p.exact_payload ?? '', 8000), 'engine_proposal_exact_payload_required');
    fail(p.wall !== 'spend' || typeof p.amount_usd === 'number', 'engine_proposal_amount_required');
    list(p.evidence, 12, 'engine_proposal_evidence');
    for (const e of p.evidence ?? []) { keys(e,['label','url'],'engine_evidence'); fail(line(e.label, 500) && orNull(e.url, https), 'engine_evidence'); }
    keys(p.close_condition,['event','reference'],'engine_close_condition');
    fail(snake(p.close_condition.event) && orNull(p.close_condition.reference, v => str(v, 500)), 'engine_close_condition');
  }
  fail(r.schema_version !== STAGE_VERSION || (r.proposals ?? []).some(p => p.stage), 'engine_report_1_1_0_without_stage');
  // Raise the version only for the field it is for: a 1.12.0 report carries at least one version 2 email action.
  fail(r.schema_version !== DRAFT_PRESS_VERSION || (r.proposals ?? []).some(p => isActionV2Text(p.exact_payload)), 'engine_report_1_12_0_without_action_v2');
  // 1.16.0: the credits this run spent, at most 40, and the version only for them (or 1.20.0, which also carries the state).
  fail(r.credits_spent === undefined ? r.schema_version !== CREDITS_VERSION : [CREDITS_VERSION, ENGINE_STATE_VERSION, FORECAST_VERSION].includes(r.schema_version) && Array.isArray(r.credits_spent) && r.credits_spent.length >= 1 && r.credits_spent.length <= 40, 'engine_report_credits_spent_version');
  validateEngineState(r);
  for (const c of r.credits_spent ?? []) {
    keys(c,['pool','amount','asset','objective_key'],'engine_credit_spent');
    fail(typeof c.pool === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(c.pool) && typeof c.amount === 'number' && Number.isFinite(c.amount) && c.amount > 0
      && line(c.asset, 300) && !/@|https?:\/\//i.test(c.asset) && orNull(c.objective_key, snake), 'engine_credit_spent');
  }
  list(r.events, 40, 'engine_report_events');
  for (const e of r.events ?? []) { keys(e,['event','proposal_id','at','evidence_url'],'engine_event'); fail(snake(e.event) && orNull(e.proposal_id, v => typeof v === 'string') && dateTime(e.at) && orNull(e.evidence_url, https), 'engine_event'); }
  list(r.holds, 40, 'engine_report_holds');
  for (const h of r.holds ?? []) {
    // 1.62.0: an old reading names whose number it is and its age in days, null when it was never read; no other hold carries them.
    const stale = r.schema_version === FORECAST_VERSION && h.reason === READING_STALE;
    keys(h,['reason','detail',...(stale ? ['objective_key','age_days'] : [])],'engine_hold');
    fail(!stale || (snake(h.objective_key) && (h.age_days === null || (Number.isFinite(h.age_days) && h.age_days >= 0))), 'engine_hold_reading_stale');
    fail(line(h.reason, 200) && orNull(h.detail, v => str(v, 1000)), 'engine_hold'); }
  const { payload_sha256, ...body } = r;
  fail(hex64(payload_sha256) && payload_sha256 === sha256(body), 'engine_report_digest');
  return r;
}
// 1.20.0: the engine's state, each field optional, each entry closed, and the version only for them: a 1.20.0 report carries
// at least one, and none travels at any other version. Control Center refuses the whole report on one bad entry, so this
// boundary refuses it first.
export function validateEngineState(r) {
  const has = ENGINE_STATE_KEYS.some(k => r[k] !== undefined);
  fail(has ? [ENGINE_STATE_VERSION, FORECAST_VERSION].includes(r.schema_version) : r.schema_version !== ENGINE_STATE_VERSION, 'engine_report_state_version');
  const max = STATE_LIMITS;
  for (const k of ENGINE_STATE_KEYS) fail(r[k] === undefined || (Array.isArray(r[k]) && r[k].length <= max[k]), `engine_report_${k}`);
  for (const p of r.priorities ?? []) {
    keys(p, ['rank','line','objective_key'], 'engine_priority');
    fail(Number.isInteger(p.rank) && p.rank >= 1 && p.rank <= max.priorities && stateLine(p.line, max.line) && orNull(p.objective_key, snake), 'engine_priority');
  }
  for (const o of r.obsessions ?? []) { keys(o, ['line','since'], 'engine_obsession'); fail(stateLine(o.line, max.line) && orNull(o.since, ymd), 'engine_obsession'); }
  for (const n of r.next_steps ?? []) {
    keys(n, ['line','waits_on','when'], 'engine_next_step');
    fail(stateLine(n.line, max.line) && allowed(n.waits_on, ['engine','krish','other']) && orNull(n.when, ymd), 'engine_next_step');
  }
  for (const a of r.instruction_acks ?? []) {
    keys(a, ['instruction_id','state','line','at','evidence_url'], 'engine_instruction_ack');
    fail(typeof a.instruction_id === 'string' && INSTRUCTION_ID.test(a.instruction_id) && allowed(a.state, ['received','started','done','blocked'])
      && stateLine(a.line, max.ack_line) && dateTime(a.at) && orNull(a.evidence_url, https), 'engine_instruction_ack');
  }
  return r;
}
// The envelope this engine may send: bound to its own registry row and carrying every collection.
export function validateEngineReport(r) {
  validateEngineEnvelope(r);
  fail(r.engine_id === PROTOCOL.engine_id && r.product_slug === PROTOCOL.product_slug, 'engine_report_binding');
  for (const k of ['objectives','activity','proposals','events','holds']) fail(Array.isArray(r[k]), `engine_report_${k}_required`);
  return r;
}
const ATTEMPT_STATES = ['started','succeeded','failed','unknown'];
export function validateAttempt(a) {
  keys(a,['attempt_id','command','run_id','status','phase','error_code','started_at','finished_at'],'engine_attempt');
  fail(protocolId(a.attempt_id) && snake(a.command) && orNull(a.run_id, protocolId) && allowed(a.status, ATTEMPT_STATES) && snake(a.phase), 'engine_attempt_shape');
  fail(dateTime(a.started_at) && (a.status === 'started' ? a.finished_at === undefined : dateTime(a.finished_at)), 'engine_attempt_times');
  fail(a.status === 'failed' ? snake(a.error_code) : orNull(a.error_code, snake), 'engine_attempt_error_code');
  return a;
}
export function validateDirective(d) {
  fail(d && typeof d === 'object' && SERVED.test(d.schema_version ?? '') && typeof d.directive_id === 'string' && d.directive_id.startsWith(`${PROTOCOL.slug}:`), 'directive_identity');
  fail(d.engine_id === PROTOCOL.engine_id && /^\d{4}-\d{2}-\d{2}$/.test(d.for_date ?? ''), 'directive_engine');
  fail(Array.isArray(d.objectives) && Array.isArray(d.decisions_since) && d.constraints && typeof d.constraints.walls === 'string', 'directive_shape');
  const n = d.next_action;
  fail(n && typeof n === 'object' && orNull(n.proposal_id, v => typeof v === 'string') && typeof n.instruction === 'string', 'directive_next_action');
  return d;
}
export function validateDecision(x) {
  fail(x && typeof x === 'object' && typeof x.proposal_id === 'string' && allowed(x.decision,['approved','declined','done']) && dateTime(x.decided_at) && orNull(x.payload_sha256, hex64), 'decision_shape');
  // 1.1.0 and later: the step it answers, his own version when he changed it, how he carried it out and why he said no.
  fail(orNull(x.stage, v => allowed(v, ['plan','go_live','check_in'])) && orNull(x.amended, v => typeof v === 'boolean') && orNull(x.exact_payload, v => str(v, 8000))
    && orNull(x.amount_usd, Number.isFinite) && orNull(x.amended_sha256, hex64) && orNull(x.carried_out, snake) && orNull(x.reason_code, snake), 'decision_fields');
  return x;
}
