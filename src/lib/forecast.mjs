import { readFileSync } from 'node:fs';
import { FORECAST_VERSION, validateForecast } from '../guards/wire.mjs';
import { seal } from '../orchestrator.mjs';
import { isoWeek, trustedReads } from '../stages/measure.mjs';
import { ladderRung, longDate } from './engine-state.mjs';

// Whether the present way of working reaches this week's step of the North Star ladder (GET-GOING, L2). The 27 October
// budget in docs/ENGINE-ARCHITECTURE.md rested on assumed rates; this replaces them with the rates of the last whole weeks.
// It moves no target and no date. An input nobody measured makes the answer unknown, never a guess and never a zero.
//
// Two rates carry it: how many builders make a first trusted read in a week, and what share of the builders seen before a
// week come back in it. A builder counts as new when no trusted read of theirs is in the weeks read, so someone back after a
// longer gap counts as new too. The invitations behind the new builders are not an input: nothing serves those counts yet.
const DAY = 86_400_000, WEEK = 7 * DAY;
const dayOf = t => new Date(t).toISOString().slice(0, 10);
const one = n => String(Math.round(n * 10) / 10);
const s = (n, word) => `${n} ${word}${n === 1 || n === '1' ? '' : 's'}`;

export function readForecastConfig(path = new URL('../../config/forecast.json', import.meta.url)) {
  const c = JSON.parse(readFileSync(path, 'utf8'));
  const a = c?.october_assumptions;
  if (c?.schema_version !== 1 || !Number.isInteger(c.weeks) || c.weeks < 2 || c.weeks > 11 || !(a?.earlier_builders_active_share > 0 && a.earlier_builders_active_share <= 1)) throw new Error('forecast_config_invalid');
  return c;
}

/**
 * The rates of the last `weeks` whole ISO weeks: { ok, first_reads, share, earlier, back, fresh } or { ok:false, reason }.
 * One more week is read before them, only to know who had been seen before. `share` is null when nobody had been.
 */
export function observedRates(snapshot, { at, policy, weeks }) {
  const blind = reason => ({ ok:false, reason });
  if (!snapshot) return blind('no reading of the app');
  const now = Math.min(Date.parse(at), Date.parse(snapshot.window.end)), monday = isoWeek(now).start;
  if (snapshot.window.complete !== true || !['accounts', 'reads'].every(k => snapshot.coverage[k] === true)) return blind('the reading of the app is not whole');
  if (Date.parse(snapshot.window.start) > monday - (weeks + 1) * WEEK) return blind(`the reading of the app does not reach back ${weeks + 1} weeks`);
  const byWeek = new Map(), first = new Map();
  for (const r of trustedReads(snapshot, policy)) {
    const t = Date.parse(r.at);
    if (t >= now || t < monday - (weeks + 1) * WEEK) continue;
    const w = isoWeek(t).start;
    if (!byWeek.has(w)) byWeek.set(w, new Set());
    byWeek.get(w).add(r.builder);
    if (!first.has(r.builder) || w < first.get(r.builder)) first.set(r.builder, w);
  }
  const seenBefore = w => [...first.values()].filter(f => f < w).length;
  const freshIn = w => [...first.values()].filter(f => f === w).length;
  let fresh = 0, chances = 0, returns = 0;
  for (let i = weeks; i >= 1; i--) {
    const w = monday - i * WEEK;
    fresh += freshIn(w); chances += seenBefore(w);
    returns += [...(byWeek.get(w) ?? [])].filter(b => first.get(b) < w).length;
  }
  return { ok:true, first_reads:fresh / weeks, share:chances ? returns / chances : null, earlier:seenBefore(monday), fresh:freshIn(monday),
    back:[...(byWeek.get(monday) ?? [])].filter(b => first.get(b) < monday).length };
}

/** The ladder from this week on at the observed rates: [{ week, needed, expected }]. Empty when a rate is missing. Pure. */
export function project(rates, { at, northStar }) {
  if (!rates.ok || (rates.share === null && (rates.earlier > 0 || rates.first_reads > 0))) return [];
  const monday = isoWeek(Date.parse(at)).start, rows = [];
  let seen = rates.earlier;
  for (let w = monday; dayOf(w) <= northStar.deadline; w += WEEK) {
    const fresh = w === monday ? Math.max(rates.first_reads, rates.fresh) : rates.first_reads;
    const expected = (rates.share ?? 0) * seen + fresh;
    rows.push({ week:dayOf(w), needed:ladderRung(northStar, w), expected:w === monday ? Math.max(expected, rates.back + rates.fresh) : expected });
    seen += fresh;
  }
  return rows;
}

/** The forecast for this week, in Control Center's 1.62.0 shape, with the plain line the activity carries. `history` is null when the longer reading failed. Pure. */
export function forecastWeek({ history, at, policy, northStar, config = readForecastConfig() }) {
  const monday = isoWeek(Date.parse(at)).start, from = dayOf(monday), to = dayOf(monday + 6 * DAY);
  const needed = ladderRung(northStar, monday);
  const rates = observedRates(history, { at, policy, weeks:config.weeks });
  const rows = needed === null ? [] : project(rates, { at, northStar });
  const happened = rates.ok ? rates.back + rates.fresh : null;
  const unknown = why => ({ forecast:validateForecast({ from, to, needed, happened, reaches:'unknown', basis:why, inputs:[] }), rows:[],
    line:`This week's step cannot be forecast. ${why}` });
  if (needed === null) return unknown('The North Star ladder has no step for this week.');
  if (!rates.ok) return unknown(`The rates of the last ${config.weeks} weeks are not known, because ${rates.reason}.`);
  if (!rows.length) return unknown('Every builder seen so far came too recently to know how many come back in a later week.');
  const [week] = rows, reaches = week.expected >= needed ? 'yes' : 'no';
  const back = Math.round((rates.share ?? 0) * rates.earlier);
  const october = config.october_assumptions;
  const basis = [
    `Over the last ${config.weeks} whole weeks, ${s(one(rates.first_reads), 'builder')} a week made a first trusted read${rates.share === null ? ', and nobody had been seen before them' : `, and ${Math.round(rates.share * 100)} percent of the builders seen before came back in any week`}.`,
    `${s(rates.earlier, 'builder')} had been seen before this week, so about ${one(week.expected)} are expected this week, and the step is ${needed}.`,
    `The plan of 27 October assumed ${Math.round(october.earlier_builders_active_share * 100)} percent coming back.`,
  ].join(' ');
  const forecast = validateForecast({ from, to, needed, happened, reaches, basis, inputs:[
    { measure:'builders seen before who come back this week', needed:Math.min(back, needed), happened:rates.back },
    { measure:'builders making a first trusted read this week', needed:Math.max(0, needed - back), happened:rates.fresh },
  ] });
  const miss = rows.find(r => r.needed !== null && r.expected < r.needed), last = rows.at(-1);
  const line = `Forecast for the week of ${longDate(from)}: about ${s(one(week.expected), 'builder')} expected against a step of ${needed}. `
    + (miss ? `At these rates the ladder is first missed in the week of ${longDate(miss.week)}, and the week of ${longDate(last.week)} would have about ${one(last.expected)} of ${northStar.target}.`
      : `At these rates every step to ${longDate(northStar.deadline)} is reached.`);
  return { forecast, rows, line };
}

/** The report with the forecast: always one plain line, and the field itself on weekly_builders only where Control Center takes it. Sealed again. */
export function withForecast(envelope, { forecast, line }, { served }) {
  const { payload_sha256, ...body } = envelope;
  const on = served && body.objectives.some(o => o.key === 'weekly_builders');
  return seal({ ...body, ...(on ? { schema_version:FORECAST_VERSION, objectives:body.objectives.map(o => o.key === 'weekly_builders' ? { ...o, forecast } : o) } : {}),
    activity:[...body.activity.slice(0, 39), { line:line.slice(0, 500), evidence_url:null }] });
}
