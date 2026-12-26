import { readFileSync } from 'node:fs';
import { sha256 } from '../guards/wire.mjs';
import { researchRequests } from './candidate-source.mjs';

// Questions for Control Center's research desk about the shop buyer, prepared and unsent (config/shop-research.json; GET-GOING,
// S4). Nothing here asks anything: `askResearch` in src/lib/candidate-source.mjs is the one door to the desk, it refuses while
// the engine is held, and nothing calls it.
const KINDS = ['search', 'question'];

/** The prepared questions, checked by the desk's own rules: { buyer, rivals }. Throws a code. */
export function preparedQuestions(path = new URL('../../config/shop-research.json', import.meta.url)) {
  const c = JSON.parse(readFileSync(path, 'utf8'));
  if (c?.schema_version !== 1 || !Array.isArray(c.buyer) || !Array.isArray(c.rivals)) throw new Error('shop_research_config_invalid');
  const all = researchRequests([...c.buyer, ...c.rivals], KINDS);
  return { buyer:all.slice(0, c.buyer.length), rivals:all.slice(c.buyer.length) };
}

// What to ask when one part of a person's fit is unknown (src/lib/shop-fit.mjs). A person's name is never in a question.
const ASK = {
  retailer:c => [`Does ${c.shop.site} sell products to shoppers from its own website? Give the page on that site that shows it.`, 'Decides whether this is a retailer with its own online shop.'],
  size:c => [`How many staff does the company behind ${c.shop.site} have? Give the public page that states the number, and its date.`, 'Decides whether the shop is big enough for the buyer Krish saved.'],
  platform:c => [`Which ecommerce platform does ${c.shop.site} run on? Give a public page that names it. If no page names it, say so.`, 'Decides whether the shop is not on Shopify, which finding no sign of Shopify cannot prove.'],
  agency:c => [`Does the agency ${c.company} build or run the online shop at ${c.shop.site}? Give the public page that says so.`, 'Decides whether this agency may be written to about this shop.'],
};

/**
 * The desk's requests for what is unknown about one shop, or [] when nothing it can ask is. The person's own job is left out:
 * the desk opened to this engine looks nobody up. Private, because it names a shop: never committed, printed or logged. Pure.
 */
export function fitQuestions(candidate, gaps) {
  if (!candidate?.shop?.site) return [];
  const parts = gaps.filter(g => g.endsWith('_unknown')).map(g => g.slice(0, -'_unknown'.length)).filter(p => Object.hasOwn(ASK, p) && (p !== 'agency' || candidate.company));
  if (!parts.length) return [];
  return researchRequests(parts.map(p => {
    const [query, why] = ASK[p](candidate);
    return { request_id:`shop-fit-${p}-${sha256(`${candidate.shop.site}|${candidate.company ?? ''}`).slice(0, 16)}`, kind:'question', subject_ref:null, query, why };
  }), KINDS);
}
