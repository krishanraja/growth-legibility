// How old the North Star number is. The number is weekly, so a reading more than READING_MAX_DAYS old says nothing about
// this week, and a run that could not take a new one says so first, with why, before anything else it reports. The
// reading is NOW.md's own (parseReading in src/lib/engine-state.mjs). `npm run check` warns by the same rule and never
// fails for it: an old number is a reason to read it again, not to stop a build. It is an activity line,
// and once the engine is released also Control Center's own hold for it, reading_stale (protocol 1.62.0): a held report
// carries engine_held and nothing else.
import { FORECAST_VERSION, READING_STALE } from '../guards/wire.mjs';
import { seal } from '../orchestrator.mjs';
import { longDate, READING_MAX_DAYS } from './engine-state.mjs';

export { READING_MAX_DAYS };
const DAY = 86_400_000;
const days = n => `${n} day${n === 1 ? '' : 's'}`;

/**
 * { state: 'current' | 'stale' | 'unknown', days, value, as_of }. A count this run measured is current whatever NOW.md says.
 * No reading, one with no usable date, and one dated after `at` are all unknown, never fresh.
 */
export function readingAge({ reading = null, measured = false, at }) {
  const today = Date.parse(`${new Date(at).toISOString().slice(0, 10)}T00:00:00Z`);
  if (measured) return { state:'current', days:0, value:null, as_of:new Date(today).toISOString().slice(0, 10) };
  const age = reading ? (today - Date.parse(`${reading.as_of}T00:00:00Z`)) / DAY : NaN;
  if (!(age >= 0)) return { state:'unknown', days:null, value:null, as_of:null };
  return { state:age > READING_MAX_DAYS ? 'stale' : 'current', days:age, value:reading.value, as_of:reading.as_of };
}

/** The one plain sentence about an old or undated reading, or null while it is current. */
export function readingAgeText(age) {
  if (age.state === 'current') return null;
  if (age.state === 'unknown') return 'Nobody can say how old the weekly count of builders is: no dated reading of it is recorded.';
  return `The weekly count of builders is ${days(age.days)} old: it was ${age.value} when last read on ${longDate(age.as_of)}. It says nothing about this week.`;
}

/**
 * The report with the age as its first line and why this run could not read the number again, sealed again; the same report
 * when the reading is current. Only Krish's own instruction stays ahead of it, because the run puts that first (AGENTS.md).
 */
export function withReadingAge(envelope, age, { why, held = false, instructed = false, served = false }) {
  const text = readingAgeText(age);
  if (!text) return envelope;
  const line = `${text} This run could not read it again: ${why}${held ? ' The engine is held, so nothing wakes it to read the number each day.' : ''}`;
  const { payload_sha256, ...body } = envelope;
  const first = instructed ? 1 : 0;
  const activity = [...body.activity.slice(0, first), { line:line.slice(0, 500), evidence_url:null }, ...body.activity.slice(first)].slice(0, 40);
  if (held || !served) return seal({ ...body, activity });
  const hold = { reason:READING_STALE, objective_key:'weekly_builders', age_days:age.days, detail:line.slice(0, 1000) };
  return seal({ ...body, schema_version:FORECAST_VERSION, activity, holds:[hold, ...body.holds].slice(0, 40) });
}

/** Why the count was not read, in the words the run already has: an old copy, the measure's own reason, the export's hold, or no copy. */
export function whyNotRead({ metric = null, old = false, holds = [] }) {
  if (old) return 'the copy of the app\'s records it was given is itself too old.';
  const said = metric?.reason ?? holds[0]?.detail;
  return said ? `${said.replace(/[.\s]+$/, '')}.` : 'no copy of the app\'s records reached it.';
}
