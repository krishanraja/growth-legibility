import { DRAFT_PRESS_VERSION, STAGE_VERSION, VERSION, sha256 } from '../guards/wire.mjs';
import { seal } from '../orchestrator.mjs';
import { longDate } from './engine-state.mjs';
import { outcomesLine } from './outcomes.mjs';
import { buyerKind } from './shop-buyer.mjs';
import { amendmentHolds, compileSpec, signedSpec, specPayload, weekStart } from './spec.mjs';

// The approval loop (AGENTS.md, "Autonomy"; protocol 1.1.0): a plan, then each go-live under it, with a check-in every Monday
// and Thursday, acting on Krish's decisions instead of counting them. Pure: `operate` reads the decisions and passes them in.
// This module sends nothing and calls nothing. The go-live channel is Control Center's Draft press: his Clear writes the exact
// words into his own Gmail, and he sends them. What the engine owes is that it asks for nothing without an approved plan,
// asks about each invitation once, never acts on a yes whose digest is not today's payload, and stops when he says stop.
const DAY = 86_400_000;
const PLAN = /^legibility:plan:wave-(\d{4}-\d{2}-\d{2})$/;
const CHECK_IN = /^legibility:check_in:wave-(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/;
const INVITE = 'legibility:invite:';
const planId = starts => `legibility:plan:wave-${starts}`;
const dayOf = at => new Date(at).toISOString().slice(0, 10);
const plus = (day, n) => dayOf(Date.parse(`${day}T00:00:00Z`) + n * DAY);
const s = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Whether this run may use stages at all: Control Center serves them and says the engine is autonomous. */
export function autonomyServed(directive, features) {
  return features?.stages === true && directive?.constraints?.autonomy === 'autonomous';
}

/** The newest decision on each proposal. */
function newest(decisions) {
  const by = new Map();
  for (const d of decisions) if (!by.has(d.proposal_id) || Date.parse(d.decided_at) >= Date.parse(by.get(d.proposal_id).decided_at)) by.set(d.proposal_id, d);
  return by;
}

/** The last Monday or Thursday on or before `at`. */
export function checkInDay(at) {
  const monday = weekStart(at), thursday = plus(monday, 3);
  return dayOf(at) >= thursday ? thursday : monday;
}

/**
 * Where his plan stands: { state, reason, plan }. `compile(starts)` compiles a wave again from today's facts.
 *   none      no plan he has answered covers today
 *   open      approved, its digest still ours, inside its window
 *   paused    open, but he rewrote the last check-in, and this runner has no model to carry out free words
 *   stopped   he declined a check-in on it (for good), or declined the plan itself, and nothing in it has changed since
 *   changed   approved, but what it was compiled from has moved, so his yes no longer applies
 */
export function planState(decisions, { at, compile }) {
  const by = newest(decisions);
  const plans = [...by.values()].filter(d => PLAN.test(d.proposal_id)).sort((a, b) => b.proposal_id.localeCompare(a.proposal_id));
  const last = plans[0];
  if (!last) return { state:'none', reason:null, plan:null };
  const starts = PLAN.exec(last.proposal_id)[1];
  const ours = compile(starts);
  const unchanged = Boolean(ours) && last.payload_sha256 === sha256(specPayload(ours));
  const checkIns = [...by.values()].filter(d => CHECK_IN.exec(d.proposal_id)?.[1] === starts).sort((a, b) => Date.parse(b.decided_at) - Date.parse(a.decided_at));
  const said = { proposal_id:last.proposal_id, starts, decided_at:last.decided_at };
  // A no is for good: the same plan is never asked again under a new week's name, only one whose substance has changed.
  if (last.decision === 'declined') return unchanged ? { state:'stopped', reason:'plan_declined', plan:said } : { state:'none', reason:null, plan:said };
  if (checkIns.some(d => d.decision === 'declined')) return unchanged || dayOf(at) <= plus(starts, 13) ? { state:'stopped', reason:'check_in_declined', plan:said } : { state:'none', reason:null, plan:said };
  if (dayOf(at) > plus(starts, 13)) return { state:'none', reason:null, plan:{ ...said, finished:last.decision === 'approved' } };
  if (last.decision === 'done') return { state:'none', reason:null, plan:said };
  const signed = signedSpec(last, ours);
  if (!signed.ok) return { state:'changed', reason:signed.reason, plan:said };
  const plan = { ...said, spec:signed.spec, amended:signed.amended };
  if (dayOf(at) > signed.spec.window.ends || dayOf(at) < signed.spec.window.starts) return { state:'none', reason:null, plan:{ ...plan, finished:dayOf(at) > signed.spec.window.ends } };
  if (checkIns[0]?.amended) return { state:'paused', reason:'check_in_rewritten', plan };
  return { state:'open', reason:null, plan };
}

/**
 * The one gate an approved go-live passes: exactly what may go live, once, or why not. `placed` are the ids already carried
 * out. An amended yes gives his version and never the engine's. A plan, a check-in, a no and a changed payload give nothing.
 */
export function liveWords(decision, proposal, { plan, placed = new Set() }) {
  const no = reason => ({ ok:false, reason });
  if (plan?.state !== 'open') return no('plan_not_open');
  if (proposal?.stage !== 'go_live' || decision?.stage !== 'go_live' || decision.proposal_id !== proposal.proposal_id) return no('not_a_go_live');
  if (proposal.parent_proposal_id !== plan.plan.proposal_id) return no('other_plan');
  if (decision.decision !== 'approved') return no(decision.decision === 'done' ? 'already_live' : 'declined');
  if (decision.carried_out || placed.has(decision.proposal_id)) return no('already_live');
  if (decision.payload_sha256 !== proposal.payload_sha256) return no('payload_changed');
  if (!decision.amended) return { ok:true, words:proposal.exact_payload, sha256:proposal.payload_sha256, amended:false };
  return amendmentHolds(decision) ? { ok:true, words:decision.exact_payload, sha256:decision.amended_sha256, amended:true } : no('amended_digest_mismatch');
}

const HOLD = {
  decisions_unread:'Krish\'s decisions could not be read before this report, so no plan, go-live or check-in was proposed.',
  go_live_waits_on_plan:'Prepared invitations wait: nothing is proposed to go live until Krish approves the plan for this wave.',
  plan_declined:'Krish declined the plan. Nothing in it has changed since, so it is not asked again.',
  check_in_declined:'Krish answered no at a check-in, so this plan has stopped for good.',
  check_in_rewritten:'Krish rewrote the last check-in. This runner works by rule and cannot carry out free words, so nothing new goes live until a session has acted on them and he approves a later check-in.',
  plan_changed_since_approval:'The buyer, the template or a limit has changed since Krish approved this plan, so his yes no longer applies and the plan goes back to him.',
  amended_spec_invalid:'Krish changed the plan before approving it, and his version is not a whole plan the engine can follow, so nothing goes live from it.',
  payload_changed:'An invitation Krish approved has changed since, so his yes no longer covers it. It is not asked again.',
  amended_digest_mismatch:'The digest of the version Krish approved does not match its words, so that invitation goes nowhere.',
  plan_needs_buyer:'No plan can be written: it needs an approved buyer from Control Center and the approved template.',
  plan_needs_offer:'No plan can be written for the buyer now saved: what a shop is offered, its price and what counts as a success are not decided. The 30-day free trial was approved for the earlier buyer only.',
  plan_needs_measurement:'No plan was proposed, because this run could not measure or prepare anything to rest it on.',
};
const holdFor = reason => ({ reason, detail:HOLD[reason] });

function planProposal(spec, expires) {
  const { starts, ends } = spec.window, payload = specPayload(spec), goal = spec.success[0];
  return {
    proposal_id:planId(starts), title:`Plan: named invitations from ${longDate(starts)} to ${longDate(ends)}`,
    why:`${spec.why} At most ${spec.play.max_items} emails in the two weeks, ${spec.budgets.items_per_run} at a time, and no money spent. It works if the app shows at least ${goal.at_least} for ${goal.metric.replace(/_/g, ' ')} by the end. A yes approves the plan only: every email still comes back to you.`,
    kind:'prepared', wall:'strategy', amount_usd:null, channel:null, objective_key:'activated', exact_payload:payload, payload_sha256:sha256(payload),
    evidence:[{ label:'The approved words every email starts from', url:'https://github.com/krishanraja/growth-legibility/blob/main/docs/OUTREACH-TEMPLATE.md' }],
    close_condition:{ event:'wave_finished', reference:spec.wave_id }, expires_at:`${expires}T00:00:00Z`, stage:'plan', parent_proposal_id:null,
  };
}

function checkInProposal(plan, on, { tally, builders, next, outcomes, outcomesKnown }) {
  const goal = plan.spec.success[0];
  const words = [
    `The plan runs from ${longDate(plan.spec.window.starts)} to ${longDate(plan.spec.window.ends)}.`,
    `Weekly builders: ${builders}. The plan aims for ${goal.metric.replace(/_/g, ' ')} of at least ${goal.at_least}.`,
    `Invitations you answered: ${tally.drafted} drafted into your Gmail, ${tally.approved} approved and not yet drafted, ${tally.declined} declined${tally.reasons.length ? ` (${tally.reasons.join(', ')})` : ''}.`,
    outcomes ? outcomesLine(outcomes, outcomesKnown) : 'What happened after each draft is not known: Control Center does not serve it to this engine yet, or it could not be read.',
    `Next: ${next}`,
  ].join('\n');
  return {
    proposal_id:`legibility:check_in:${plan.spec.wave_id}:${on}`, title:`Check-in, ${longDate(on)}: is the invitation plan on track?`,
    why:'Yes keeps the plan going. Change it first to redirect it. No stops the plan for good.',
    kind:'prepared', wall:'strategy', amount_usd:null, channel:null, objective_key:'activated', exact_payload:words, payload_sha256:sha256(words), evidence:[],
    close_condition:{ event:'check_in_answered', reference:on }, expires_at:`${plus(on, new Date(`${on}T00:00:00Z`).getUTCDay() === 1 ? 3 : 4)}T00:00:00Z`,
    stage:'check_in', parent_proposal_id:plan.proposal_id,
  };
}

/** What he said to invitations since the plan was approved: counts and reason codes only, never his words. */
export function goLiveTally(decisions, since) {
  const mine = [...newest(decisions).values()].filter(d => d.proposal_id.startsWith(INVITE) && d.stage === 'go_live' && Date.parse(d.decided_at) >= Date.parse(since));
  const no = mine.filter(d => d.decision === 'declined'), reasons = new Map();
  for (const d of no) if (d.reason_code) reasons.set(d.reason_code, (reasons.get(d.reason_code) ?? 0) + 1);
  return { answered:mine.length, drafted:mine.filter(d => d.carried_out).length, approved:mine.filter(d => d.decision === 'approved' && !d.carried_out).length,
    amended:mine.filter(d => d.amended).length, declined:no.length, reasons:[...reasons].sort().map(([code, n]) => `${code} ${n}`) };
}

/**
 * The report with the loop applied, sealed again, and a public summary of counts and codes. `decisions` is every decision
 * read before this report, or null when they could not be read. `actions` are prepare's packets, by the proposal id each
 * became. Invitations leave the report unless an open plan covers them.
 */
export function withAutonomy(envelope, { decisions, at, buyer, template, policy, northStar = null, measured, builders = null, outcomes = null, outcomesKnown = null, actions = new Map() }) {
  const invites = envelope.proposals.filter(p => p.proposal_id.startsWith(INVITE) && p.wall === 'send');
  const rest = envelope.proposals.filter(p => !invites.includes(p));
  const staged = [], events = [], holds = [];
  const summary = { state:'unread', reason:null, plan:0, go_live:0, check_in:0, live:0, answered:0 };
  if (decisions === null) {
    holds.push(holdFor('decisions_unread')); summary.reason = 'decisions_unread';
  } else {
    const compile = starts => compileSpec({ starts, buyer, template, policy, northStar });
    const by = newest(decisions);
    const now = planState(decisions, { at, compile });
    Object.assign(summary, { state:now.state, reason:now.reason });
    if (now.reason) holds.push(holdFor(now.reason));
    if (now.plan?.finished) events.push({ event:'wave_finished', proposal_id:now.plan.proposal_id, at:new Date(at).toISOString(), evidence_url:null });
    for (const d of by.values()) if (CHECK_IN.test(d.proposal_id) && d.decision === 'approved') events.push({ event:'check_in_answered', proposal_id:d.proposal_id, at:d.decided_at, evidence_url:null });
    // The closing event, with its evidence: he sent the draft. Control Center closes it only after his yes, so one still open is named.
    for (const r of outcomes ?? []) if (r.sent_at && by.get(r.proposal_id)?.decision === 'approved') events.push({ event:'invitation_sent', proposal_id:r.proposal_id, at:r.sent_at, evidence_url:null });
    if (now.state === 'none' || now.state === 'changed') {
      const spec = compile(now.state === 'changed' ? now.plan.starts : weekStart(at));
      // The week's own plan, already answered and finished early, is not asked a second time.
      const again = now.state === 'none' && spec && by.get(planId(spec.window.starts))?.payload_sha256 === sha256(specPayload(spec));
      if (!measured) holds.push(holdFor('plan_needs_measurement'));
      else if (!spec) holds.push(holdFor(['shop', 'unrecognised'].includes(buyerKind(buyer)) ? 'plan_needs_offer' : 'plan_needs_buyer'));
      else if (!again && now.reason !== 'amended_spec_invalid') staged.push(planProposal(spec, now.state === 'changed' ? plus(spec.window.ends, 1) : plus(spec.window.starts, 7)));
      if (invites.length) holds.push(holdFor('go_live_waits_on_plan'));
    }
    if (now.state === 'open' || now.state === 'paused') {
      const tally = goLiveTally(decisions, now.plan.decided_at);
      summary.answered = tally.answered;
      const room = Math.max(0, now.plan.spec.play.max_items - tally.answered + tally.declined);
      if (now.state === 'open') {
        for (const p of invites) {
          const go = { ...p, stage:'go_live', parent_proposal_id:now.plan.proposal_id,
            evidence:[{ label:`Quality check: ${p.why.split('. ')[0]}, and its words passed every check in src/stages/prepare.mjs`.slice(0, 500), url:null }, ...p.evidence].slice(0, 12) };
          const d = by.get(p.proposal_id);
          const live = d ? liveWords(d, go, { plan:now }) : null;
          if (live?.ok) summary.live++;
          else if (HOLD[live?.reason] && !holds.some(h => h.reason === live.reason)) holds.push(holdFor(live.reason));
          // Asked once: an answered invitation returns only as a follow-up to one he has sent since a yes.
          const sent = actions.get(p.proposal_id)?.candidate?.contact?.last_sent_at;
          const followUp = d && d.decision !== 'declined' && sent && Date.parse(sent) > Date.parse(d.decided_at);
          if ((!d || followUp) && summary.go_live < Math.min(now.plan.spec.budgets.items_per_run, room)) { staged.push(go); summary.go_live++; }
        }
      }
      const on = checkInDay(at);
      const id = `legibility:check_in:${now.plan.spec.wave_id}:${on}`;
      if (on > dayOf(now.plan.decided_at) && !by.has(id)) {
        staged.push(checkInProposal(now.plan, on, { tally, outcomes, outcomesKnown, builders:Number.isFinite(builders) ? `${builders} this week` : 'unknown, because this run could not read the count',
          next:now.state === 'paused' ? 'nothing new until your last change has been acted on.' : summary.go_live ? `${s(summary.go_live, 'invitation')} waiting for your yes.` : 'no invitation is ready yet.' }));
      }
    }
  }
  summary.plan = staged.filter(p => p.stage === 'plan').length; summary.check_in = staged.filter(p => p.stage === 'check_in').length;
  const { payload_sha256, ...body } = envelope;
  const proposals = [...staged, ...rest].slice(0, 10);
  // The version follows the fields: 1.12.0 only while an email action is still in the report, 1.1.0 for a stage alone.
  const base = body.schema_version === DRAFT_PRESS_VERSION && !proposals.some(p => p.source_revision) ? VERSION : body.schema_version;
  const schema_version = base === VERSION && staged.length ? STAGE_VERSION : base;
  return { summary, envelope:seal({ ...body, schema_version, proposals, events:[...body.events, ...events].slice(0, 40), holds:[...body.holds, ...holds].slice(0, 40),
    activity:body.activity.map(a => /^Prepared \d+ named invitation/.test(a.line) ? { ...a, line:`${a.line} ${s(summary.go_live, 'invitation')} ${summary.go_live === 1 ? 'is' : 'are'} proposed under an approved plan.`.slice(0, 500) } : a) }) };
}
