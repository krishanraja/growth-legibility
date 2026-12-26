// Who counts as a fit for the shop buyer (docs/SHOP-BUYER.md, "Who fits"; Ruling, Krish, 2026-12-26: "yes, treat them as the
// buyer and build the steps"). Each part is read from evidence on the person's own record: a value, the public page it came
// from and the day it was read. A part with no evidence, old evidence or a page it cannot accept is unknown, never a yes.
//
// Two parts are read from the buyer Krish saved, never decided here: how big a shop must be, and which job titles count.
// If his saved words give no number of staff, every shop's size is unknown. Pure: it looks nothing up and buys no list.
import { isShopPool } from './shop-buyer.mjs';

const DAY = 86_400_000;
const text = v => typeof v === 'string' && v.trim().length > 0;
const plain = v => String(v).toLowerCase().replace(/&/g, ' and ').replace(/\be-commerce\b/g, 'ecommerce').replace(/[^a-z0-9]+/g, ' ').trim();
const line = (words, label) => new RegExp(`^${label}: (.+)$`, 'm').exec(String(words ?? ''))?.[1] ?? null;

/** The smallest number of staff his saved words accept, or null when they give none. Pure. */
export function smallestShop(words) {
  const n = /\b(\d[\d,]*) or more (?:staff|employees|people)\b/i.exec(line(words, 'Companies') ?? '')?.[1];
  return n ? Number(n.replace(/,/g, '')) : null;
}

/** The job titles his saved words name. Pure. */
export const buyerTitles = words => (line(words, 'Buyer titles') ?? '').replace(/\.$/, '').split(',').map(plain).filter(Boolean);

const hostOf = url => { try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password ? u.hostname.replace(/^www\./, '') : null; } catch { return null; } };
const onSite = (url, site) => { const host = hostOf(url); return host !== null && (host === site || host.endsWith(`.${site}`)); };

/**
 * Whether a person at a shop, or at its agency, fits: { verdict, parts }. `verdict` is 'fits' only when every part is yes,
 * 'does_not_fit' when any part is a certain no, else 'unknown'. `parts` says yes, no or unknown for:
 *   retailer   the shop sells to shoppers from its own site, read on that site
 *   size       it has at least the staff his saved words ask for
 *   platform   it runs on a named platform that is not Shopify. No sign of Shopify is not evidence, so it stays unknown, and so does the shopper's own answer "unknown"
 *   person     their present job title is one his saved words name. Someone who used to hold it, or assists them, is a no
 *   agency     for a person at an agency only: a public page says the agency builds or runs this shop
 */
export function shopFit(candidate, { words, at, maxAgeDays = 30 }) {
  const shop = candidate?.shop, now = Date.parse(at);
  const known = f => {
    const seen = Date.parse(f?.observed_at ?? '');
    return hostOf(f?.url) !== null && Number.isFinite(seen) && seen <= now && now - seen <= maxAgeDays * DAY ? f.value : null;
  };
  const say = (v, yes) => (v === null || v === undefined ? 'unknown' : yes(v) ? 'yes' : 'no');
  const smallest = smallestShop(words), titles = buyerTitles(words);
  const sells = onSite(shop?.sells_online?.url, shop?.site) ? known(shop.sells_online) : null;
  const staff = known(shop?.staff), platform = known(shop?.platform), title = known(shop?.title);
  const parts = {
    retailer:say(typeof sells === 'boolean' ? sells : null, v => v),
    size:say(smallest !== null && Number.isInteger(staff) ? staff : null, v => v >= smallest),
    platform:say(text(platform) && plain(platform) !== 'unknown' ? plain(platform) : null, v => !/\bshopify\b/.test(v)),
    person:say(titles.length && text(title) ? ` ${plain(title)} ` : null, v => !/ (?:former|formerly|ex|previously|assistant) /.test(v) && titles.some(t => v.includes(` ${t} `))),
  };
  if (candidate?.pool === 'agency') { const runs = known(shop?.agency_runs); parts.agency = say(typeof runs === 'boolean' ? runs : null, v => v); }
  const all = isShopPool(candidate?.pool) ? Object.values(parts) : ['unknown'];
  return { verdict:all.includes('no') ? 'does_not_fit' : all.every(v => v === 'yes') ? 'fits' : 'unknown', parts };
}

/** The parts that are not yes, as codes for the private hold: `size_unknown`, `platform_no`. Pure. */
export const fitGaps = ({ parts }) => Object.entries(parts).filter(([, v]) => v !== 'yes').map(([k, v]) => `${k}_${v}`);
