import { readFileSync } from 'node:fs';
import { utcInstant } from './guards/wire.mjs';

// Legibility's AI answers through AEO-Engine, the one AI-answers specialist (protocol 1.22.0; Ruling, Krish,
// 2026-11-12: "AEO-Engine becomes the one specialist that every venture's growth engine calls for its AI-answer
// work."). This engine never asks an AI assistant itself. Each run reads Legibility's standing from the directive
// (`ai_answers`) and, when it is not held, no request is on file and config/ai-answer-questions.json holds real buyer
// questions, asks AEO once to track them (`POST answers`). Never fatal: a failure is one summary line.

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const unavailable = 'AI answers: standing unavailable.';
const count = n => Number.isSafeInteger(n) && n >= 0;
function day(value) {
  if (typeof value !== 'string') return null;
  const at = value.length === 10 ? value + 'T00:00:00Z' : value;
  return utcInstant(at) ? `${Number(at.slice(8,10))} ${MONTHS[Number(at.slice(5,7)) - 1]}` : null;
}
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The directive's standing, read loosely, or null. Pure. */
export function readAiAnswers(directive) {
  const s = directive?.ai_answers?.standing;
  return s && typeof s === 'object' && !Array.isArray(s) ? s : null;
}

/** Whether the directive serves AI answers (features.ai_answers). Pure. */
export function servesAiAnswers(directive) {
  const slug = directive?.ai_answers?.standing?.product_slug;
  if (directive?.features?.ai_answers === false || (slug !== undefined && slug !== 'legibility')) return false;
  return directive?.features?.ai_answers === true || !!(directive?.ai_answers && typeof directive.ai_answers === 'object');
}

function noRequest(directive) {
  const standing = readAiAnswers(directive);
  return directive?.ai_answers?.standing === null || (standing?.request === null && answersLine(standing) !== unavailable);
}

/** Legibility's AI answers in one line, the words Control Center's tile uses. Pure. */
export function answersLine(s) {
  if (!s) return 'AI answers: not tracked yet.';
  if (s.latest !== undefined && s.latest !== null) {
    const { asked,cited_first,as_of } = s.latest;
    const date = day(as_of);
    if (!date || !count(asked) || !count(cited_first) || cited_first > asked) return unavailable;
    return `AI answers: cited first on ${cited_first} of ${plural(asked, 'question')}, ${date}.`;
  }
  if (s.request?.state === 'open') {
    if (!count(s.request.questions)) return unavailable;
    return `AI answers: AEO tracks ${plural(s.request.questions, 'question')} from its next research run.`;
  }
  return s.tracked ? 'AI answers: tracked, not asked yet.' : 'AI answers: not tracked yet.';
}

/**
 * What the 1.26.0 detail (features.ai_answers_detail) brings counted and never quoted: this repository's Actions logs are
 * public. Kits go to Krish through src/lib/answer-kits.mjs; the cited pages are not acted on yet. AEO-Engine proposes no kit of its own once venture engines carry
 * them, so a kit that waits here is said out loud on every run, never dropped in silence. Pure.
 */
export function detailLines(directive) {
  if (!servesAiAnswers(directive) || directive?.features?.ai_answers_detail !== true) return [];
  const s = readAiAnswers(directive);
  const count = v => (Array.isArray(v) ? v.length : 0);
  const lines = [];
  if (count(s?.kits)) lines.push(`AEO-Engine has ${plural(count(s.kits), 'win kit')} for Legibility. This engine brings Krish the best one he has not answered.`);
  if (count(s?.cited_pages)) lines.push(`AEO-Engine names ${plural(count(s.cited_pages), 'cited page')} worth reaching out to. This engine does not draft from them yet.`);
  return lines;
}

/** The questions and hosts on file, each question 8 to 300 characters, at most 25. */
export function configured(path = new URL('../config/ai-answer-questions.json', import.meta.url)) {
  let data;
  try { data = JSON.parse(readFileSync(path, 'utf8')); } catch { return { questions: [], domains: [] }; }
  const list = values => Array.isArray(values) ? values : [];
  const questions = [...new Set(list(data?.questions)
    .map(q => typeof q === 'string' ? q : q?.question).filter(q => typeof q === 'string')
    .map(q => q.replace(/\s+/g,' ').trim()).filter(q => q.length >= 8 && q.length <= 300))].slice(0,25);
  const domains = list(data?.domains).filter(d => typeof d === 'string').slice(0, 5);
  return { questions, domains };
}

/** The run's AI-answer lines; asks AEO once when it may. Never throws. */
export async function answersStep({ client, directive, held, features, mayContinue, file = configured() }) {
  if (features?.ai_answers !== true || !servesAiAnswers(directive)) return [];
  const s = readAiAnswers(directive);
  const lines = [answersLine(s), ...(features.ai_answers_detail === true ? detailLines(directive) : [])];
  // An omitted standing means the source could not be read. Only an explicit null proves absence.
  if (directive?.ai_answers?.standing !== null && !s) return [unavailable];
  if (held !== false || !noRequest(directive) || typeof mayContinue !== 'function') return lines;
  if (!file.questions.length) return [...lines, 'No buyer question is on file to ask AEO-Engine about yet.'];
  // A newly served request, withdrawn capability or late hold wins before the one possible write.
  let current, cap;
  try {
    ({ directive:current } = await client.directive());
    cap = await client.capabilities();
  } catch {
    mayContinue(null);
    return [...lines,'AEO permission could not be confirmed.'];
  }
  if (!mayContinue(current ? cap?.activation : null,current) || cap?.features?.ai_answers !== true
    || !servesAiAnswers(current) || !noRequest(current)) return lines;
  try {
    const out = await client.answers({ questions: file.questions, domains: file.domains });
    if (out?.questions !== file.questions.length) return [...lines, 'AEO request count unconfirmed. Check the next standing before retrying.'];
    return [...lines, `Asked AEO-Engine to track ${plural(out.questions, 'buyer question')} from its next research run.`];
  } catch { return [...lines, 'Could not ask AEO-Engine to track Legibility\'s buyer questions this run.']; }
}
