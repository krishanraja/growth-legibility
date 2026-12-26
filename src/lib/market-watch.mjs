import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// A watch on rivals (GET-GOING, L8a), reading only what anyone may: a public page, or a shop's own public product feed. It is
// free, with no model, no account and no paid reader. The list in config/market-watch.json is empty until the business is
// chosen, and an empty list asks for nothing. A held run asks for nothing either.
//
// It says that something changed, never why. Readings are digests, counts and prices, kept in the private spool; the report
// and the summary carry counts only and name no company. A page that could not be read is unread, never unchanged. The Actions
// runner keeps no spool between runs, so there every reading is a first one until a private place for the last reading exists.
const MAX = 10, MAX_BYTES = 2_000_000, TIMEOUT_MS = 10_000;
const digest = v => createHash('sha256').update(v).digest('hex');
const fault = code => Object.assign(new Error(code), { code });
const s = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A public https page: a named host, with no login, port or address in it. */
export function publicHttpsUrl(v) {
  let u;
  try { u = new URL(v); } catch { return false; }
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) && !/\.(?:local|localhost|internal|test|home|lan)$/.test(u.hostname);
}

export function readWatch(path = new URL('../../config/market-watch.json', import.meta.url)) {
  const c = JSON.parse(readFileSync(path, 'utf8')), ids = new Set();
  const ok = c?.schema_version === 1 && Array.isArray(c.watch) && c.watch.length <= MAX && c.watch.every(w => w && Object.keys(w).length === 3
    && /^[a-z][a-z0-9-]{0,39}$/.test(w.id ?? '') && !ids.has(w.id) && ids.add(w.id) && ['page', 'shop_feed'].includes(w.kind) && publicHttpsUrl(w.url));
  if (!ok) throw new Error('market_watch_config_invalid');
  return c.watch;
}

/** The last readings, or null when there are none to compare with. */
export function lastReadings(path) {
  try { const r = JSON.parse(readFileSync(path, 'utf8')); return Array.isArray(r) ? r : null; } catch { return null; }
}

// Whether a site's robots.txt lets every reader have this path: the rules for `*`, where the longest match wins.
export function robotsAllow(robots, path) {
  let applies = false, naming = false, best = { length:-1, allow:true };
  for (const raw of robots.split('\n')) {
    const [, key, value] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(raw) ?? [];
    if (!key) continue;
    const k = key.toLowerCase(), v = value.trim();
    if (k === 'user-agent') { applies = (naming && applies) || v === '*'; naming = true; continue; }
    naming = false;
    if (!applies || !['allow', 'disallow'].includes(k) || !v) continue;
    const rule = new RegExp(`^${v.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')}`);
    if (rule.test(path) && (v.length > best.length || (v.length === best.length && k === 'allow'))) best = { length:v.length, allow:k === 'allow' };
  }
  return best.allow;
}

// One GET, never following a redirect: the listed address is the only one asked.
async function get(url, fetcher, signal) {
  const res = await fetcher(url, { redirect:'manual', signal, headers:{ accept:'text/html, application/json, text/plain' } });
  const chunks = []; let size = 0;
  for await (const c of res.body ?? []) { size += c.byteLength; if (size > MAX_BYTES) throw fault('too_large'); chunks.push(c); }
  return { status:res.status, body:Buffer.concat(chunks).toString('utf8') };
}

const PRICE = /(?:[$£€]\s?\d[\d,]*(?:\.\d{1,2})?)/g;
/** What a page says, as a digest of its visible words and the prices on it. */
export function pageFacts(html) {
  const words = html.replace(/<(script|style|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!words) throw fault('no_words');
  return { digest:digest(words), prices:[...new Set(words.match(PRICE) ?? [])].sort().slice(0, 40) };
}
/** What a shop's own feed lists: how many products, and each one's price by a digest of its handle. */
export function feedFacts(json) {
  let products;
  try { ({ products } = JSON.parse(json)); } catch { throw fault('not_a_feed'); }
  if (!Array.isArray(products)) throw fault('not_a_feed');
  const prices = products.map(p => `${digest(String(p?.handle)).slice(0, 12)} ${p?.variants?.[0]?.price ?? 'unknown'}`).sort();
  return { digest:digest(prices.join('\n')), products:products.length, prices:prices.slice(0, 250) };
}

async function readOne(w, fetcher) {
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS), url = new URL(w.url);
    const robots = await get(`${url.origin}/robots.txt`, fetcher, signal);
    // A site with no rules allows reading; one whose rules cannot be read is left alone.
    if (![200, 404, 410].includes(robots.status)) throw fault('rules_unread');
    if (robots.status === 200 && !robotsAllow(robots.body, url.pathname + url.search)) throw fault('not_allowed');
    const page = await get(w.url, fetcher, signal);
    if (page.status !== 200) throw fault('unavailable');
    return { id:w.id, state:'read', ...(w.kind === 'page' ? pageFacts(page.body) : feedFacts(page.body)) };
  } catch (e) { return { id:w.id, state:'unread', reason:['rules_unread', 'not_allowed', 'unavailable', 'too_large', 'no_words', 'not_a_feed'].includes(e?.code) ? e.code : 'unreachable' }; }
}

/** Read the list once: { summary, line, readings }. `readings` are for the private spool: an unread page keeps its last reading. Never throws but for a rejected bearer. */
export async function marketWatch({ watch, last = null, client, mayContinue, fetcher = fetch }) {
  const none = state => ({ summary:{ state, read:0, unread:0, changed:0, first:0 }, line:null, readings:null });
  if (!watch.length) return none('nothing_listed');
  try { if (!mayContinue((await client.capabilities()).activation)) return none('held'); }
  catch (e) { if (e?.code === 'receiver_unauthorized') throw e; mayContinue(null); return none('held'); }
  const now = await Promise.all(watch.map(w => readOne(w, fetcher)));
  const before = new Map((last ?? []).filter(r => r?.state === 'read').map(r => [r.id, r]));
  const read = now.filter(r => r.state === 'read'), first = read.filter(r => !before.has(r.id)).length;
  const changed = read.filter(r => before.has(r.id) && before.get(r.id).digest !== r.digest).length;
  const summary = { state:'read', read:read.length, unread:now.length - read.length, changed, first };
  const line = `Market watch: read ${read.length} of ${s(now.length, 'public page')}. ${changed} changed since the last reading${first ? `, and ${first} had no earlier reading to compare with` : ''}.${summary.unread ? ` ${summary.unread} could not be read, so whether they changed is unknown.` : ''}`;
  return { summary, line, readings:now.map(r => r.state === 'read' ? r : before.get(r.id) ?? r) };
}
