// Which buyer the saved words describe. Ruling (Krish, 2026-12-26): "yes, treat them as the buyer and build the steps", his
// answer when asked whether this engine should treat online sales leads at mid-sized and large retailers not on Shopify, and
// their agencies, as its buyer and build its steps for them while it stays on hold (docs/SHOP-BUYER.md).
//
// The buyer this engine works for is still the one saved in Control Center, and only Krish saves it. So the answer is read
// from the saved row: one saved before his ruling is the earlier buyer, and one saved since is the shop buyer only when its
// words say so. Anything else saved since is `unrecognised` and holds, because a guess here would write to the wrong people.
export const RULED_AT = '2026-12-26T21:33:58Z';
export const EARLIER_POOLS = Object.freeze(['builder', 'buyer', 'multiplier', 'amplifier', 'introducer', 'subject']);
/** A person who runs online sales at a retailer, and a person at an agency that runs a retailer's shop. */
export const SHOP_POOLS = Object.freeze(['shop', 'agency']);
/** What an invitation to this buyer may lead on; each is explained in docs/SHOP-BUYER.md, and a draft names one. */
export const SHOP_IMPACTS = Object.freeze(['unseen_stop', 'own_rules', 'beside_rivals']);

export const isShopPool = pool => SHOP_POOLS.includes(pool);

/** 'earlier', 'shop', 'unrecognised', or null when no saved buyer, or no time it was saved, is known. Pure. */
export function buyerKind(icp) {
  const saved = Date.parse(icp?.reviewed_at ?? '');
  if (!Number.isFinite(saved)) return null;
  if (saved < Date.parse(RULED_AT)) return 'earlier';
  const words = String(icp.buyer_definition ?? '');
  return /\bretailers?\b/i.test(words) && /\bnot on Shopify\b/i.test(words) ? 'shop' : 'unrecognised';
}

/** Whether a person's pool belongs to the saved buyer. Pure. */
export const poolFits = (pool, kind) => (kind === 'shop' ? SHOP_POOLS : kind === 'earlier' ? EARLIER_POOLS : []).includes(pool);
