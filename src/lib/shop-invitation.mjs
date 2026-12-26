import { readFileSync } from 'node:fs';
import { canonical, sha256 } from '../guards/wire.mjs';
import { SHOP_IMPACTS } from './shop-buyer.mjs';

// The first note to one named person at a shop, or at its agency (docs/SHOP-INVITATION.md; Ruling, Krish, 2026-12-26: "yes,
// treat them as the buyer and build the steps"). It is written by rule from one dated visit on the product's public record, so
// it cannot say anything about a shop that the record does not. It makes no offer and names no price: neither is decided.
//
// Only a certain stop is quoted. The product says a step is shut where the shop's own rules say no or the shop refused, so
// those two steps are the only ones here; a thing the shopper could not find is never told to a shop as a fact. Pure, but for
// reading the two switches at start. It sends nothing.
const DAY = 86_400_000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The product calls a visit old after 7 days, so an older one is not quoted. */
export const VISIT_DAYS = 7;
export const OPENING = Object.freeze(JSON.parse(readFileSync(new URL('../../config/shop-invitation.json', import.meta.url), 'utf8')));

/** The words, held equal to docs/SHOP-INVITATION.md by tests/shop-invitation.test.mjs. */
export const SHOP_COPY = Object.freeze({
  subject:'AI shoppers',
  opening:"At Legibility I've built an AI shopper that goes round online shops the way a customer's assistant would, and writes down where it has to stop. It gives its real name and never pays.",
  visit:Object.freeze({ shop:"On [day] it went to [company]'s shop, [site], and [stop].", agency:'On [day] it went to [site], one of the shops [company] looks after, and [stop].' }),
  limits:"That's one visit by one shopper, and another assistant may get further.",
  // Keyed by the product's own words for the step, as its public answer gives them.
  stop:Object.freeze({
    'Let in':'the shop turned it away before it saw a product',
    'Basket open to machines':"had to stop before the basket, because the shop's own rules keep machines out",
  }),
  angle:Object.freeze({
    unseen_stop:"A customer whose assistant stops there won't show up in the shop's figures as a lost sale.",
    own_rules:'An assistant that follows the same rules stops in the same place, even with a customer behind it.',
  }),
  question:Object.freeze({ shop:'Is that on purpose?', agency:'Is that what your client wants?' }),
  close:'Krish',
});

/** The digest his approval is recorded against. */
export const templateSha = (copy = SHOP_COPY) => sha256(canonical(copy));

const onRecord = url => { try { const u = new URL(url); return u.protocol === 'https:' && (u.hostname === 'legibility.io' || u.hostname.endsWith('.legibility.io')); } catch { return false; } };

/** Why this person's visit may not be quoted, as one code, or null when it may. Pure. */
export function visitHold(candidate, { at, opening = OPENING }) {
  if (opening?.visits?.state !== 'open') return 'visits_not_open';
  const visit = candidate?.visit, seen = Date.parse(visit?.visited_at ?? ''), now = Date.parse(at);
  if (!visit || !onRecord(visit.record_url) || !Number.isFinite(seen) || seen > now) return 'visit_not_on_record';
  if (visit.shop !== candidate.shop?.site) return 'visit_of_another_shop';
  if (now - seen > VISIT_DAYS * DAY) return 'visit_too_old';
  if (visit.can_buy !== 'no' || !Object.hasOwn(SHOP_COPY.stop, visit.stopped_at ?? '')) return 'visit_not_quotable';
  return null;
}

/**
 * The note for one person: { ok:true, text, source_refs, impact }, or { ok:false, reason }. `angle` is one of the three in
 * src/lib/shop-buyer.mjs. `beside_rivals` has no words yet, because no reading of rival shops is on record.
 */
export function writeInvitation(candidate, { at, opening = OPENING, angle = 'unseen_stop' }) {
  const no = reason => ({ ok:false, reason });
  const hold = visitHold(candidate, { at, opening });
  if (hold) return no(hold);
  if (opening.template?.approved_sha256 !== templateSha()) return no('template_not_approved');
  if (!SHOP_IMPACTS.includes(angle) || !Object.hasOwn(SHOP_COPY.angle, angle)) return no('angle_not_ready');
  // A refusal at the door may not come from a rule, so the angle about rules is only for a stop the shop's rules made.
  if (angle === 'own_rules' && candidate.visit.stopped_at !== 'Basket open to machines') return no('angle_not_ready');
  if (candidate.contact?.last_sent_at !== null || candidate.relationship?.kind === 'introducer') return no('only_a_first_note_is_written');
  const name = candidate.shop?.first_name;
  if (!name || !candidate.company) return no('name_or_company_missing');
  const seen = new Date(candidate.visit.visited_at), who = candidate.pool === 'agency' ? 'agency' : 'shop';
  const fill = { day:`${seen.getUTCDate()} ${MONTHS[seen.getUTCMonth()]}`, company:candidate.company, site:candidate.visit.shop, stop:SHOP_COPY.stop[candidate.visit.stopped_at] };
  const visit = SHOP_COPY.visit[who].replace(/\[(day|company|site|stop)\]/g, (_, k) => fill[k]);
  const body = [`Hi ${name},`, SHOP_COPY.opening, `${visit} ${SHOP_COPY.limits}`, SHOP_COPY.angle[angle], SHOP_COPY.question[who], SHOP_COPY.close];
  const refs = [candidate.visit.record_url, candidate.current_signal?.url, candidate.relationship?.kind === 'cold' ? null : candidate.relationship?.url, candidate.contact.prior_mindmake?.record_url];
  return { ok:true, text:`Subject: ${SHOP_COPY.subject}\n\n${body.join('\n\n')}`, source_refs:[...new Set(refs.filter(Boolean))], impact:angle };
}

/** Whether a draft is exactly what the rule writes for this person, on either angle that has words. Pure. */
export const wordsFromVisit = (candidate, { at, opening = OPENING }) => Object.keys(SHOP_COPY.angle).some(angle => writeInvitation(candidate, { at, opening, angle }).text === candidate?.draft?.text);
