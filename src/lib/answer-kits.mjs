import { sha256 } from '../guards/wire.mjs';
import { seal } from '../orchestrator.mjs';
import { publicHttpsUrl } from './market-watch.mjs';

// AEO-Engine's win kits, brought to Krish one at a time (GET-GOING, L8a; protocol 1.26.0; Ruling, Krish, 2026-11-13: AEO's
// win kits reach him through each venture's own growth engine). A kit says which page to make or fix so an AI assistant cites
// it first. Pure: `operate` passes the directive's kits and his decisions. This engine writes and publishes no page: a yes
// settles only that the page is worth making, and the page itself is the product repository's work.
//
// A kit's words go to his private list only, never to a summary or a log. One he has answered is not asked again.
const KIT = /^kit:legibility:([0-9a-f]{8})$/;
const text = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const texts = (v, max, each) => Array.isArray(v) && v.length <= max && v.every(x => text(x, each));
const DAY = 86_400_000;

/** Whether a kit is one this engine can bring him: whole, Legibility's own, about a page on one of our hosts. */
export function usableKit(k, hosts) {
  return Boolean(k) && KIT.test(k.kit_id ?? '') && k.v === 1 && k.product_slug === 'legibility' && k.owned_by_platform === false
    && text(k.question, 400) && text(k.title, 120) && Number.isFinite(k.priority) && k.priority >= 0
    && ['new_page', 'update_page'].includes(k.target?.kind) && hosts.includes(k.target.host)
    && (k.target.kind === 'new_page' ? text(k.target.suggested_path, 120) : publicHttpsUrl(k.target.url) && new URL(k.target.url).hostname === k.target.host)
    && texts(k.capsule?.rules, 10, 200) && (k.capsule.must_cover === null || texts(k.capsule.must_cover, 10, 200)) && texts(k.h2s, 6, 120)
    && Array.isArray(k.site_fixes) && k.site_fixes.length <= 12 && k.site_fixes.every(f => text(f?.fix, 400)) && text(k.verify?.success, 200) && texts(k.evidence, 6, 200);
}

function proposal(k, at) {
  const part = (head, items) => items?.length ? [`${head}:`, ...items.map(i => `- ${i}`)] : [];
  const make = k.target.kind === 'new_page', where = make ? `${k.target.host}${k.target.suggested_path.replace(/^\/?/, '/')}` : k.target.url;
  const words = [
    `${make ? 'Make a new page' : 'Change the page'} at ${where}.`,
    `Title: ${k.title}`,
    `The question it answers: ${k.question}`,
    ...part('What the opening answer must do', k.capsule.rules), ...part('What it must cover', k.capsule.must_cover), ...part('Sections', k.h2s),
    ...part('Fixes the site needs first', k.site_fixes.map(f => f.fix)), `It worked if: ${k.verify.success}`,
  ].join('\n');
  return {
    proposal_id:`legibility:answer_page:${KIT.exec(k.kit_id)[1]}`, title:`${make ? 'Make' : 'Fix'} the page that answers: ${k.question}`.slice(0, 160),
    why:'When someone asks an AI assistant this question, the assistant does not name Legibility first. AEO-Engine, which asks the assistants, says this page is the best next one to win. A yes settles that the page is worth making. It publishes nothing: the page is written in the product repository and comes back to you before it goes live.',
    kind:'prepared', wall:'strategy', amount_usd:null, channel:null, objective_key:'activated', exact_payload:words, payload_sha256:sha256(words),
    evidence:k.evidence.map(label => ({ label, url:null })), close_condition:{ event:'answer_page_live', reference:k.kit_id }, expires_at:new Date(Date.parse(at) + 14 * DAY).toISOString(),
  };
}

/**
 * The report with at most one kit in it, the best he has not answered, sealed again; and a summary of counts. `decisions` is
 * null when they could not be read: then nothing is asked, because he may already have answered.
 */
export function withKit(envelope, { kits, decisions, hosts, at }) {
  const all = Array.isArray(kits) ? kits : [], usable = all.filter(k => usableKit(k, hosts)).sort((a, b) => b.priority - a.priority)
    .map(k => proposal(k, at)).filter(p => p.exact_payload.length <= 8000);
  const summary = { state:'none', kits:all.length, unusable:all.length - usable.length, proposed:0 };
  if (!usable.length) return { envelope, summary };
  if (decisions === null) return { envelope, summary:{ ...summary, state:'decisions_unread' } };
  const answered = new Set(decisions.map(d => d.proposal_id));
  const next = usable.find(p => !answered.has(p.proposal_id));
  if (!next) return { envelope, summary:{ ...summary, state:'all_answered' } };
  if (envelope.proposals.length >= 10) return { envelope, summary:{ ...summary, state:'report_full' } };
  const { payload_sha256, ...body } = envelope;
  return { envelope:seal({ ...body, proposals:[...body.proposals, next] }), summary:{ ...summary, state:'proposed', proposed:1 } };
}
