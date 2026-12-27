// The Librarian's scan over the library Control Center serves (protocol 1.35.0, fleet integration I-25). Synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scan, knownFolder, taxonomy } from '../src/lib/librarian.mjs';

const TAXONOMY = taxonomy();

const part = (files, folders = []) => ({ available: true, complete: true, as_of: '2026-11-14T06:02:00Z',
  roots: [{ root: 'Ventures/Active Ventures/Legibility/01_Growth', id: 'synthetic', folders, files }] });

test('the root is declared in drive-map/1, by path only', () => {
  assert.deepEqual(TAXONOMY.drive_map.roots, [{ path: 'Ventures/Active Ventures/Legibility/01_Growth' }]);
  assert.equal(JSON.stringify(TAXONOMY.drive_map).includes('"id"'), false);
});

test('a wave folder counts as 02_Waves/<wave-folder>; anything else outside the map does not', () => {
  assert.equal(knownFolder('01_Growth/02_Waves/Wave-01_2026-10-27_first-wave'), true);
  assert.equal(knownFolder('01_Growth/02_Waves/notes'), false);
  assert.equal(knownFolder('01_Growth/01_Strategy'), true);
});

test('the brand is read from the kit; the kit and the retired library are both read only', () => {
  const { source, start_page, retired } = TAXONOMY.brand_library;
  assert.equal(source, '1 Brand kit (permanent)');
  assert.equal(start_page, '00 START HERE.md');
  assert.deepEqual(retired, ['00_Brand-Assets']);
  assert.deepEqual(TAXONOMY.reads_only, [source, ...retired]);
  for (const library of TAXONOMY.reads_only) {
    // Neither is a folder the Librarian may file into, at the root or inside 01_Growth.
    for (const folder of [library, `${library}/logos`, `01_Growth/${library}`, `01_Growth/${library}/logos`]) assert.equal(knownFolder(folder), false, folder);
    assert.equal(TAXONOMY.folders.includes(library) || Object.values(TAXONOMY.kinds).includes(library), false, library);
  }
});

test('the scan counts strays, bad names and copies, and findability is the share that conform', () => {
  const r = scan(part([
    { folder: '01_Growth', title: '00_START-HERE', mime: 'x' },
    { folder: '01_Growth/01_Strategy', title: '2026-10-27_offer_waitlist_v1', mime: 'x' },
    { folder: '01_Growth', title: 'Untitled document', mime: 'x' },
    { folder: '01_Growth/Elsewhere', title: 'Copy of 2026-10-27_offer_waitlist_v1', mime: 'x' }
  ], [{ folder: '01_Growth/a/b/c/d' }]));
  assert.equal(r.state, 'scanned');
  assert.equal(r.files, 4);
  assert.equal(r.conform, 2);
  assert.equal(r.findability, 50);
  assert.deepEqual(r.counts, { loose_at_root: 1, outside_map: 1, bad_names: 2, copies_or_untitled: 2, duplicates: 0, too_deep: 1 });
  assert.equal(r.private_content, 'unknown');
});

test('a library Control Center cannot vouch for is unknown, never clean', () => {
  assert.deepEqual(scan(undefined), { state: 'not_served', reason: 'library_not_served' });
  assert.deepEqual(scan({ available: false, complete: false, reason: 'read_stale', as_of: null }), { state: 'unknown', reason: 'read_stale' });
  assert.equal(scan({ available: true, complete: true, roots: [{ root: 'Ventures/Other', files: [] }] }).state, 'unknown');
});

test('the public library scan keeps only documented reasons and a real observation time', () => {
  for (const reason of ['no_complete_read','latest_read_partial','read_stale','no_declared_folders',
    'declared_folder_not_found','files_not_read','store_unreadable']) {
    assert.deepEqual(scan({available:false,reason}),{ state:'unknown',reason });
  }
  for (const reason of [null,'private-canary',{ title:'private-canary' }]) {
    assert.deepEqual(scan({available:false,reason}),{ state:'unknown',reason:'not_available' });
  }
  for (const as_of of [null,'private-canary','2026-02-30T01:00:00Z']) {
    assert.equal(scan({ ...part([]),as_of }).state,'unknown');
  }
});

test('a partial, ambiguous or foreign library cannot masquerade as a verified empty root', () => {
  for (const edit of [
    x => { x.roots = null; }, x => { x.roots.push(x.roots[0]); },
    x => { x.roots[0].root = 'Other/01_Growth'; }, x => { delete x.roots[0].files; },
    x => { x.roots[0].folders = false; }, x => { x.roots[0].files = [null]; },
    x => { x.roots[0].files = [{folder:'01_Growth'}]; }, x => { x.roots[0].folders = [null]; },
  ]) {
    const x = part([]); edit(x);
    assert.equal(scan(x).state,'unknown');
  }
  const empty = scan(part([]));
  assert.deepEqual([empty.state,empty.files,empty.findability],['scanned',0,null]);
  assert.equal(knownFolder('other/01_Growth'),false);
  assert.equal(knownFolder('01_Growth/02_Waves/bad/extra'),false);
});

test('duplicate and depth counts disclose no file titles or identifiers', () => {
  const f = { title:'private-canary.md',folder:'01_Growth/01_Strategy' };
  const result = scan(part([f,{ ...f,title:'PRIVATE-CANARY.pdf' }],[{folder:'01_Growth/a'}]));
  assert.equal(result.counts.duplicates,1);
  assert.equal(result.counts.too_deep,0);
  assert.doesNotMatch(JSON.stringify(result),/canary|synthetic/i);
});
