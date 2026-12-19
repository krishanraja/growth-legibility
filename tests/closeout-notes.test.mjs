// Closeout notes (now-notes/YYYY-MM-DD-<slug>.md) are folded into NOW.md on main by ai-harness's
// harness-closeout.mjs --fold, run by ci.yml's fold job. That job runs only after a merge, so a note it cannot parse
// used to fail main for weeks while every pull request stayed green: two notes opened with a "# heading" line and the
// fold failed on every main run from 2026-11-24 to 2026-12-15, leaving NOW.md stale. This test applies the fold's own
// line rules at pull request time, so a note the fold would refuse fails here first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, 'now-notes');
const NAME = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/;
const LABELS = ['Status', 'Changed', 'Next'];
const CHECK = /^North Star check \(\d{4}-\d{2}-\d{2}\): (holds\.|recalibration proposed\.\s+\S.*)$/;

export function noteProblems(name, text) {
  const problems = [];
  if (!NAME.test(name)) problems.push(`${name} is not named YYYY-MM-DD-<slug>.md`);
  const seen = {};
  let field = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { field = null; continue; }
    const label = LABELS.find(l => line.startsWith(`${l}:`));
    if (label) { field = label; seen[label] = line.slice(label.length + 1).trim(); }
    else if (CHECK.test(line)) { field = null; seen.check = true; }
    else if (field) seen[field] = `${seen[field]} ${line}`;
    else problems.push(`${name}: the fold cannot place "${line.slice(0, 60)}"`);
  }
  if (!seen.Status || seen.Status.length < 20) problems.push(`${name}: needs a Status: sentence`);
  if (!seen.Next || seen.Next.length < 5) problems.push(`${name}: needs a Next: line`);
  if (!seen.check) problems.push(`${name}: needs a North Star check line`);
  if (/\u2014/.test(String(text))) problems.push(`${name}: contains an em dash`);
  return problems;
}

test('the rules refuse a heading line, as the fold does', () => {
  const ok = 'Status: a sentence that is long enough.\nNext: do it.\nNorth Star check (2026-12-19): holds.\n';
  assert.deepEqual(noteProblems('2026-12-19-x.md', ok), []);
  assert.equal(noteProblems('2026-12-19-x.md', `# Heading\n\n${ok}`).length, 1);
});

test('every closeout note in now-notes/ is one the fold can place', () => {
  if (!existsSync(dir)) return;
  const problems = readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .flatMap(f => noteProblems(f, readFileSync(join(dir, f), 'utf8')));
  assert.deepEqual(problems, []);
});
