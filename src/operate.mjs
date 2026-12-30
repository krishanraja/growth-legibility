import { scan as librarianScan } from './lib/librarian.mjs';
import { answersStep, configured, readAiAnswers, servesAiAnswers } from './ai-answers.mjs';
import { STAGE_VERSION, VERSION, utcInstant } from './guards/wire.mjs';
import { bundleLine, verifyBundle } from './lib/protocol-bundle.mjs';
import { deliver } from './transport.mjs';
import { buildReport, engineReport, heldEngineReport, invitationId, protocolRunId, seal } from './orchestrator.mjs';
import { captureExport, exportHold } from './lib/export-client.mjs';
import { dropPriorMindmake, readPriorMindmake } from './lib/prior-outreach.mjs';
import { SHOP_TEMPLATE_SOURCE, emailAction, templateRevision } from './lib/draft-press.mjs';
import { applyIcp, readCredits, readIcp, researchAvailability } from './lib/cc-signals.mjs';
import { activationState, heldBy, heldReport, localFlag } from './lib/hold.mjs';
import { sourceReviewHold } from './lib/review-due.mjs';
import { readingAge, whyNotRead, withReadingAge } from './lib/reading-age.mjs';
import { autonomyServed, withAutonomy } from './lib/autonomy.mjs';
import { forecastWeek, readForecastConfig, withForecast } from './lib/forecast.mjs';
import { trustedReads } from './stages/measure.mjs';
import { withKit } from './lib/answer-kits.mjs';
import { marketWatch } from './lib/market-watch.mjs';
import { askEarlier } from './lib/earlier.mjs';
import { applyCandidates, readCandidates } from './lib/candidate-source.mjs';
import { applyOutcomes, calibrationInput, outcomesLine, readOutcomes } from './lib/outcomes.mjs';
import { icpCurrent } from './stages/prepare.mjs';
import { instructionAcks, instructionSummary, readInstruction, servesEngineState } from './lib/engine-state.mjs';

// One Control Center run, in the protocol's order: journal the attempt, pull the directive, do the engine's own work
// inside the walls, report and read back, read Krish's decisions, close the attempt. Nothing here sends, posts,
// publishes, spends or deletes: an approval only means Krish said yes to exactly that payload, and he acts himself.
const DAY = 86_400_000;
// This engine's first live run: every decision since then is read, because a no stops a plan for good.
const FIRST_RUN = '2026-10-19T00:00:00.000Z';
const SNAKE = /^[a-z][a-z0-9_]{0,63}$/;
// Only a lost response leaves the outcome open; every other failure is definite.
const UNCERTAIN = new Set(['receiver_transport_uncertain']);

/** What a run leaves in the private spool: its report, and what happened after each draft for `npm run reader -- calibrate --outcomes`, ids and times only. */
export function privateFiles({ summary, privateReport, outcomes, readings = null }) {
  return [...(privateReport ? [[`${privateReport.run_id}.json`, privateReport]] : []), ...(outcomes?.outcomes.length ? [[`${summary.run_id}.outcomes.json`, outcomes]] : []), ...(readings ? [['market-watch.json', readings]] : [])];
}

export function errorCode(e) {
  if (SNAKE.test(e?.code ?? '')) return e.code;
  const head = String(e?.message ?? '').split(':')[0];
  return SNAKE.test(head) ? head : 'engine_failed';
}

// Compare decisions with what this run proposed. A yes counts only on the exact payload digest it was made on.
export function matchDecisions(decisions, envelope) {
  const proposals = new Map(envelope.proposals.map(p => [p.proposal_id, p]));
  const tally = { approved_exact:0, approved_changed:0, approved_elsewhere:0, declined:0, done:0 };
  for (const d of decisions) {
    if (d.decision === 'declined') tally.declined++;
    else if (d.decision === 'done') tally.done++;
    else {
      const p = proposals.get(d.proposal_id);
      if (!p) tally.approved_elsewhere++;
      else if (p.payload_sha256 === d.payload_sha256) tally.approved_exact++;
      else tally.approved_changed++;
    }
  }
  return tally;
}

// appExport is exportFromEnv()'s answer (src/lib/export-client.mjs). Absent, the run holds exactly as it did before the
// export client existed, and the summary names attribution_export_missing; a --snapshot file takes precedence.
// activation is this repository's own flag (readActivation in src/lib/hold.mjs, from config/activation.json; the CLI always
// passes it, and a missing file reads as held). Held here or by Control Center, the run measures, proposes nothing and
// reports one hold (Ruling, Krish, 2026-10-29).
// candidateSource is where people would come from (src/lib/candidate-source.mjs). None exists, so the CLI passes none.
// market is the public pages to watch and the last readings of them (src/lib/market-watch.mjs); the list is empty today.
// repo is this repository's own state (readRepoState in src/lib/engine-state.mjs; the CLI passes it): with Control Center's
// 1.20.0 the report carries the engine's priorities, obsessions and next steps from it, and acks Krish's instruction by id
// (Ruling, Krish, 2026-11-11). His words never reach the summary, which is printed: only the id and a digest do.
export async function operate({ client, outbox, policy, corpusSha, at = new Date().toISOString(), loadSnapshot = null, invocation,
  synthetic = false, revision = 'unversioned-local', directiveDate = null, clock = () => new Date().toISOString(), appExport = { state:'absent' },
  sourceRevision = templateRevision, activation, repo = null, candidateSource = { state:'absent' }, market = { watch:[] } }) {
  const command = 'operate';
  const runId = protocolRunId(command, at, invocation);
  const attempt = { attempt_id:runId, command, run_id:runId, status:'started', phase:'start', error_code:null, started_at:new Date(at).toISOString() };
  const summary = { attempt_id:runId, run_id:runId, status:'failed', phase:'start', error_code:null };
  // Written before any source is read, so a failure before the report still shows on Growth > Engines.
  try { await client.postAttempt(attempt); }
  catch (e) { return { summary:{ ...summary, error_code:errorCode(e), journal:'not_started' }, privateReport:null }; }

  let phase = 'directive', status = 'succeeded', error_code = null, privateReport = null, withoutHistory = null, outcomeRows = null, outcomesKnown = null, outcomes = null, readings = null;
  try {
    let directive = null, directiveHold = null;
    try { directive = (await client.directive(directiveDate)).directive; }
    catch (e) {
      if (errorCode(e) === 'receiver_unauthorized') throw e;
      directiveHold = { reason:'directive_unavailable', detail:`Control Center did not return a readable directive (${errorCode(e)}); the run continued inside the walls.` };
    }
    // The summary appears in public logs. A proposal id or unstructured directive suffix can carry private text.
    summary.directive = directive ? {
      directive_id:utcInstant(directive.for_date + 'T00:00:00Z') && directive.directive_id === 'legibility:' + directive.for_date
        ? directive.directive_id : null,
      has_next_action:Boolean(directive.next_action?.proposal_id),
    } : null;
    // 1.13.0: the buyer from Control Center's product_icp, carried in the directive when the capabilities say so, and
    // whether its research desk is open to this engine (recorded only: no research step runs before Phase 2). Any doubt
    // leaves the buyer absent, which holds exactly as before; it never stops the run.
    phase = 'icp';
    let served = { icp:null, state:'not_served', reason:'icp_not_served' };
    let creditsRead = { credits:null, state:'not_served', reason:'credits_not_served' };
    let ccActivation = null, ccFeatures = null, ccBundle = null;
    try {
      const cap = await client.capabilities();
      ccActivation = activationState(cap.activation);
      ccFeatures = cap.features ?? null;
      ccBundle = cap.protocol_bundle ?? null;
      served = readIcp(directive, cap.features, attempt.started_at);
      // 1.16.0: this engine's share of the prepaid credits. The runner spends none of it (docs/CREDITS-SESSION.md).
      creditsRead = readCredits(directive, cap.features);
      summary.research = researchAvailability(cap.features, cap.research);
    } catch (e) {
      if (errorCode(e) === 'receiver_unauthorized') throw e;
      ccActivation = null;
      served = { icp:null, state:'unavailable', reason:errorCode(e) };
      creditsRead = { credits:null, state:'unavailable', reason:errorCode(e) };
      summary.research = { state:'unavailable', kinds:[], per_day:{} };
    }
    // Whether docs/control-center/ is the bundle Control Center serves today. Said, never a hold.
    summary.protocol_copy = bundleLine(verifyBundle(), ccBundle);
    const rev = served.icp?.revision;
    summary.icp = { state:served.state, reason:served.reason, revision:/^sha256:[0-9a-f]{64}$/.test(rev) ? rev : null };
    const local = localFlag(activation);
    const by = heldBy({ local:{ state:local }, activation:ccActivation, directive });
    if (!directive && !by.includes('control_center')) by.push('control_center');
    summary.activation = { state:by.length ? 'held' : 'active', by, local, control_center:ccActivation };
    const credits = { read:creditsRead, held:by.length > 0, spent:[] };
    // A later hold sticks for the entire cycle, even if the receiver recovers before delivery.
    const mayContinue = (remote, current = directive) => {
      if (by.length) return false;
      ccActivation = activationState(remote);
      const local = localFlag(activation);
      by.push(...heldBy({ local:{ state:local }, activation:ccActivation, directive:current }));
      if (!by.length) return true;
      credits.held = true;
      summary.activation = { state:'held', by, local, control_center:ccActivation };
      return false;
    };
    summary.credits = { state:creditsRead.state, reason:creditsRead.reason, pools:creditsRead.credits?.pools.length ?? 0, spent:0 };
    // 1.20.0: Krish's instruction and the engine's state, only when the directive and the capabilities both serve them.
    const instructionRead = readInstruction(directive);
    const state = { served:servesEngineState(directive, ccFeatures), repo, instruction:instructionRead.instruction, by, at:attempt.started_at };
    summary.instruction = instructionSummary(instructionRead, state.served ? instructionAcks(state.instruction, { by, at:state.at }) : []);
    // 1.22.0: Legibility's AI answers are AEO-Engine's (Ruling, Krish, 2026-11-12): its standing, and its buyer questions to AEO
    // once, never while held.
    summary.ai_answers = typeof client.answers === 'function'
      ? await answersStep({ client, directive, held:by.length > 0, features:ccFeatures, mayContinue }) : [];
    // 1.35.0 (I-25): the Librarian's scan over the folders and file titles Control Center serves (library). Counts only.
    summary.library = librarianScan(ccFeatures?.library === true && directive?.features?.library !== false ? directive?.library : null);
    phase = 'capture';
    let snapshot = loadSnapshot ? loadSnapshot() : null;
    let observedAt = attempt.started_at;
    const extraHolds = [];
    if (!snapshot) {
      const source = appExport ?? { state:'absent' };
      if (source.state === 'ready') {
        // F4: a loopback export is synthetic by construction, and never travels to the live origin. Refused before it is read.
        if (source.client.local && !client.local) throw Object.assign(new Error('synthetic_export_refused'), { code:'synthetic_export_refused' });
        // Keep the base measurement while held. Opt in to private attribution only with fresh permission.
        let attribution = false;
        if (mayContinue(ccActivation)) {
          try {
            const { directive:current } = await client.directive();
            attribution = mayContinue(current ? (await client.capabilities()).activation : null, current);
          } catch (e) {
            if (errorCode(e) === 'receiver_unauthorized') throw e;
            mayContinue(null);
          }
        }
        try {
          ({ snapshot, at:observedAt, attribution:summary.attribution } = await captureExport(source.client, { at:attempt.started_at, policy, clock, attribution }));
          summary.export = { state:'read', reason:null };
        } catch (e) {
          const hold = exportHold({ state:'failed', code:errorCode(e), detail:e?.detail ?? null });
          extraHolds.push(hold); summary.export = { state:'held', reason:hold.reason };
        }
      } else if (source.state === 'absent') {
        summary.export = { state:'absent', reason:'attribution_export_missing' };
      } else {
        const hold = exportHold(source);
        extraHolds.push(hold); summary.export = { state:'held', reason:hold.reason };
      }
    }
    phase = 'plan';
    let envelope;
    if (snapshot && served.icp) {
      // Control Center is the one source of the buyer: a served one replaces whatever the snapshot carried.
      const applied = applyIcp(snapshot, served.icp);
      snapshot = applied.snapshot;
      if (applied.reason) summary.icp.reason = applied.reason;
    }
    if (snapshot) {
      // Synthetic fixtures never count as live: they may only travel to a local stand-in.
      if (snapshot.mode !== 'live' && !client.local) throw Object.assign(new Error('synthetic_snapshot_refused'), { code:'synthetic_snapshot_refused' });
      // Each person's Mindmake record, from Control Center's reader only (1.11.0). A failed or partial read leaves the
      // record absent, which prepare holds as unknown. A rejected bearer stops the run.
      // Held, nothing is proposed, so no one's record is read; a record the snapshot brought is still dropped, so every
      // person holds as mindmake_history_unknown and the one hold names it among what readiness needs.
      // People from a source, only when one is attached and nothing holds the engine; none is attached today.
      phase = 'candidates';
      summary.candidates = { state:'absent', reason:'candidate_source_missing', people:0, refused:0 };
      if (candidateSource.state === 'ready' && mayContinue(ccActivation)) {
        const read = await readCandidates(candidateSource, { client, mayContinue, icp:snapshot.icp, at:attempt.started_at });
        summary.candidates = read.summary;
        if (read.summary.state === 'read') {
          const applied = applyCandidates(snapshot, read.answer);
          snapshot = applied.snapshot;
          Object.assign(summary.candidates, { state:applied.reason ? 'refused' : 'read', reason:applied.reason, people:applied.people, refused:applied.refused });
        }
      }
      phase = 'prior_outreach';
      if (!mayContinue(ccActivation)) ({ snapshot } = dropPriorMindmake(snapshot));
      else {
        let read;
        ({ snapshot, summary:read } = await readPriorMindmake(client, snapshot, mayContinue));
        summary.prior_outreach = read;
        // What happened after each draft, before anything new is prepared: held, or not served, it is never asked for.
        summary.outcomes = { state:'not_served', reason:'outcomes_not_served' };
        if (ccFeatures?.proposal_outcomes === true && snapshot.candidates?.length && mayContinue(ccActivation)) {
          phase = 'outcomes';
          ({ rows:outcomeRows, known:outcomesKnown, summary:summary.outcomes } = await readOutcomes(client, { mayContinue, at:attempt.started_at }));
          if (summary.outcomes.state !== 'not_served') snapshot = applyOutcomes(snapshot, outcomeRows);
        }
      }
      phase = 'plan';
      privateReport = buildReport(snapshot, policy, observedAt, corpusSha);
      if (outcomeRows) outcomes = calibrationInput(snapshot, outcomeRows, { at:attempt.started_at, reads:trustedReads(snapshot, policy) });
      // A later hold must also remove the copied records from the CLI's private report.
      if (summary.prior_outreach?.copied) withoutHistory = () => buildReport(dropPriorMindmake(snapshot).snapshot, policy, observedAt, corpusSha);
      // 1.12.0: an invitation that can be a version 2 email action travels as one only when Control Center serves the Draft
      // press. A missing feature or template falls back to a plain report. An unconfirmed activation holds
      // the run, and a rejected bearer stops it.
      phase = 'draft_press';
      let draftPress = null;
      const draftable = by.length ? 0 : privateReport.actions.filter(a => emailAction(a).ok).length;
      summary.draft_press = { state:'not_needed', reason:null, actions:draftable };
      if (draftable) {
        let features = null;
        try {
          const cap = await client.capabilities();
          if (mayContinue(cap.activation)) features = cap.features;
          else Object.assign(summary.draft_press, { state:'unavailable', reason:'engine_held' });
        } catch (e) {
          if (errorCode(e) === 'receiver_unauthorized') throw e;
          mayContinue(null);
          Object.assign(summary.draft_press, { state:'unavailable', reason:errorCode(e) });
        }
        if (features && features.draft_press !== true) Object.assign(summary.draft_press, { state:'not_served', reason:'draft_press_not_served' });
        if (features?.draft_press === true) {
          try {
            draftPress = { source_revision:sourceRevision(), shop_source_revision:templateRevision(undefined, SHOP_TEMPLATE_SOURCE) };
            summary.draft_press.state = 'served';
          } catch { Object.assign(summary.draft_press, { state:'unavailable', reason:'source_revision_unreadable' }); }
        }
      }
      phase = 'plan';
      if (by.length && withoutHistory) {
        privateReport = withoutHistory();
        withoutHistory = null;
        summary.draft_press.actions = 0;
      }
      envelope = engineReport(privateReport, { runId, directive, directiveHold, draftPress, credits, state });
      if (outcomeRows?.length) {
        const { payload_sha256, ...body } = envelope;
        envelope = seal({ ...body, activity:[...body.activity.slice(0, 39), { line:outcomesLine(outcomeRows, outcomesKnown), evidence_url:null }] });
      }
    } else {
      envelope = heldEngineReport({ runId, at:attempt.started_at, revision, mode:synthetic ? 'synthetic' : 'live', policy, directive, directiveHold, extraHolds, icp:served.icp, credits, state });
    }
    // The source review's dated guard (src/lib/review-due.mjs): from the review-by date, one plain hold and one activity line.
    const reviewHold = sourceReviewHold(policy.source_review_due, Date.parse(attempt.started_at));
    summary.source_review = reviewHold ? reviewHold.reason : 'current';
    if (reviewHold && !envelope.holds.some(h => h.reason === reviewHold.reason)) {
      const { payload_sha256, ...body } = envelope;
      envelope = seal({ ...body, holds:[...body.holds, reviewHold].slice(0, 40),
        activity:[...body.activity.slice(0, 39), { line:reviewHold.detail.slice(0, 500), evidence_url:null }] });
    }
    // The approval loop (src/lib/autonomy.mjs), only while Control Center serves its steps, says the engine is autonomous and
    // nothing holds it: a held run reads no decision before its report and proposes no step.
    summary.autonomy = { state:'not_served' };
    let past;
    const readPast = async () => {
      if (past !== undefined) return past;
      try { past = await client.decisionHistory(FIRST_RUN); }
      catch (e) { if (errorCode(e) === 'receiver_unauthorized') throw e; past = null; }
      return past;
    };
    if (autonomyServed(directive, ccFeatures) && mayContinue(ccActivation)) {
      phase = 'autonomy';
      const decisions = await readPast();
      let template = null;
      try { [template] = sourceRevision(); } catch { /* no plan is written without the approved template */ }
      const icp = snapshot?.icp ?? served.icp;
      const measured = Boolean(privateReport) && privateReport.status !== 'held';
      ({ envelope, summary:summary.autonomy } = withAutonomy(envelope, { decisions, at:attempt.started_at, buyer:icpCurrent(icp, attempt.started_at) ? icp : null, template, policy,
        northStar:repo?.northStar ?? null, measured, builders:measured ? privateReport.scorecard.metrics.weekly_builders?.value ?? null : null,
        outcomes:outcomeRows, outcomesKnown, actions:new Map((privateReport?.actions ?? []).filter(a => a.status === 'pending_human').map(a => [invitationId(a), a])) }));
      phase = 'plan';
    }
    // AEO-Engine's best win kit he has not answered, as one ask, and the watch on public pages. Neither while held.
    summary.answer_kits = { state:'not_served', kits:0, unusable:0, proposed:0 };
    if (ccFeatures?.ai_answers_detail === true && directive?.features?.ai_answers_detail === true && servesAiAnswers(directive) && mayContinue(ccActivation)) {
      phase = 'answer_kits';
      const kits = readAiAnswers(directive)?.kits;
      ({ envelope, summary:summary.answer_kits } = withKit(envelope, { kits, decisions:kits?.length ? await readPast() : [], hosts:configured().domains, at:attempt.started_at }));
    }
    summary.market_watch = { state:'held', read:0, unread:0, changed:0, first:0 };
    if (mayContinue(ccActivation)) {
      phase = 'market_watch';
      const watched = await marketWatch({ ...market, client, mayContinue });
      summary.market_watch = watched.summary; readings = watched.readings;
      if (watched.line) {
        const { payload_sha256, ...body } = envelope;
        envelope = seal({ ...body, activity:[...body.activity.slice(0, 39), { line:watched.line, evidence_url:null }] });
      }
    }
    phase = 'plan';
    if (by.length) envelope = heldReport(envelope, { by, policy, unconfirmed:!directive || !['active','held'].includes(ccActivation) });
    // The age of the North Star number comes first when this run did not measure it and the last reading is over a week old.
    if (repo) {
      const metric = privateReport?.scorecard.metrics.weekly_builders ?? null;
      const old = privateReport?.holds.some(h => h.code === 'stale_snapshot') ?? false;
      const age = readingAge({ reading:repo.reading ?? null, measured:Number.isFinite(metric?.value) && !old, at:attempt.started_at });
      summary.reading = { state:age.state, days:age.days };
      envelope = withReadingAge(envelope, age, { why:whyNotRead({ metric, old, holds:extraHolds }), held:by.length > 0, instructed:state.served && Boolean(state.instruction), served:ccFeatures?.reading_stale === true });
    }
    // Whether the present way of working reaches this week's step, from real counts only (src/lib/forecast.mjs). The longer
    // reading of the app it needs is a second request, so a held run never makes it, and its failure never touches the number.
    summary.forecast = { state:'held', reaches:null };
    if (!state.served || !repo?.northStar) summary.forecast.state = 'not_served';
    else if (mayContinue(ccActivation)) {
      const config = readForecastConfig();
      let history = snapshot;
      if (snapshot && !loadSnapshot) try { ({ snapshot:history } = await captureExport(appExport.client, { at:attempt.started_at, policy, clock, weeks:config.weeks + 1 })); } catch { history = null; }
      const said = forecastWeek({ history, at:attempt.started_at, policy, northStar:repo.northStar, config });
      envelope = withForecast(envelope, said, { served:ccFeatures?.forecast === true });
      summary.forecast = { state:said.forecast.reaches === 'unknown' ? 'unknown' : 'measured', reaches:said.forecast.reaches };
    }
    // What he already decided about each ask, before the report is kept (src/lib/earlier.mjs). A held report asks nothing.
    const earlier = await askEarlier(envelope.proposals, { features:ccFeatures, post:client.earlier, withdrawn:(envelope.withdrawn ?? []).map(w => w.proposal_id) });
    if (earlier.line) {
      const { payload_sha256, ...body } = envelope;
      // 1.1.0 is said only for the stage it carries: with the last staged ask left out, the report says 1.0.0 again.
      const schema_version = body.schema_version === STAGE_VERSION && !earlier.kept.some(p => p.stage) ? VERSION : body.schema_version;
      envelope = seal({ ...body, schema_version, proposals:earlier.kept, activity:[...body.activity.slice(0, 39), { line:earlier.line, evidence_url:null }] });
      summary.earlier = { left_out:earlier.held.length };
    }
    outbox.put(envelope);
    summary.report = { status:envelope.status, mode:envelope.mode, schema_version:envelope.schema_version, payload_sha256:envelope.payload_sha256,
      objectives:envelope.objectives.map(o => ({ key:o.key, availability:o.availability })), proposals:envelope.proposals.length, holds:envelope.holds.map(h => h.reason),
      engine_state:{ served:state.served, priorities:envelope.priorities?.length ?? 0, obsessions:envelope.obsessions?.length ?? 0, next_steps:envelope.next_steps?.length ?? 0, instruction_acks:envelope.instruction_acks?.length ?? 0 } };
    phase = 'report';
    const receipt = await deliver(outbox, runId, { client, activation });
    summary.report.readback = 'matched';
    summary.report.replayed = receipt.replayed;
    phase = 'decisions';
    const decisions = await client.decisions(new Date(Date.parse(attempt.started_at) - 7*DAY).toISOString());
    summary.decisions = matchDecisions(decisions, envelope);
    phase = 'done';
  } catch (e) {
    error_code = errorCode(e);
    const stopped = phase === 'report' && !e?.postAttempted;
    if (stopped) summary.report.delivery = 'stopped_before_post';
    if (phase === 'report' && e?.journalUncertain) summary.report.delivery = 'reconcile_outbox';
    if ((stopped || phase === 'draft_press') && withoutHistory) privateReport = withoutHistory();
    status = !stopped && UNCERTAIN.has(error_code) ? 'unknown' : 'failed';
  }
  const terminal = { ...attempt, status, phase, error_code, finished_at:new Date(Math.max(Date.parse(clock()), Date.parse(attempt.started_at))).toISOString() };
  Object.assign(summary, { status, phase, error_code });
  try { await client.postAttempt(terminal); summary.journal = 'closed'; }
  catch (e) { summary.journal = 'unclosed'; summary.journal_error = errorCode(e); }
  // The private report stays with the caller, for the ignored runtime spool only; the summary is safe to print.
  return { summary, privateReport, outcomes, readings };
}
