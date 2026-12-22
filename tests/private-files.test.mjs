import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, mkdtempSync, linkSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync, symlinkSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { privateFile, prepareSpool, writePrivateJson } from '../src/lib/private-spool.mjs';
import { verifySources } from '../src/lib/reference-sources.mjs';

function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(),'growth-private-files-'));
  t.after(() => rmSync(dir,{ recursive:true,force:true,maxRetries:5 }));
  return dir;
}

test('source verification checks the primary and every other row against real dates and exact bytes', t => {
  const dir = workspace(t);
  const body = 'Synthetic text.\r\n';
  const first = { file:'first.md', received_at:'2026-12-22', sha256:createHash('sha256').update(body).digest('hex') };
  const second = { ...first, file:'second.md',bytes:Buffer.byteLength(body) };
  for (const row of [first,second]) writeFileSync(join(dir,row.file),body);
  const verify = sources => verifySources(dir,{ ...first, sources });
  assert.deepEqual(verify(undefined),[{file:first.file,received_at:first.received_at,integrity:'pass'}]);
  assert.equal(verify([second,first]).length,2);
  for (const extra of [null,{ file:'../nested.md' },{ file:12 },{sha256:null},{ sha256:'abc' },
    { received_at:false },{ received_at:'2026-02-30' },{file:'absent.md'}]) {
    assert.throws(() => verify([first,extra && { ...second,...extra }]),/corpus_source_invalid/);
  }
  assert.throws(() => verify({}),/corpus_source_invalid/);
  assert.throws(() => verify([second]),/primary_unlisted/);
  assert.throws(() => verify([first,first]),/duplicate_source/);
  assert.throws(() => verify([first,{...second,bytes:1}]),/integrity_failed:second.md/);
  writeFileSync(join(dir,first.file),body.replace('\r',''));
  assert.throws(() => verify([first]),/corpus_integrity_failed$/);
});

test('a private receipt is replaced atomically and an interrupted encode preserves the earlier file', t => {
  const dir = workspace(t), out = join(dir,'runtime','nested','spool');
  assert.equal(prepareSpool(dir,out),join(out,'outbox.sqlite'));
  const file = join(out,'report.json');
  writeFileSync(file,'old',{ mode:0o644 });
  assert.throws(() => writePrivateJson(out,'report.json',{ invalid:1n }),TypeError);
  assert.deepEqual(readdirSync(out),['report.json']);
  assert.equal(readFileSync(file,'utf8'),'old');
  writePrivateJson(out,'report.json',{ state:'synthetic' });
  assert.equal(JSON.parse(readFileSync(file,'utf8')).state,'synthetic');
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o077,0);
});

test('only direct spool files and checked runtime subdirectories can receive a report', t => {
  const dir = workspace(t), out = join(dir,'runtime');
  const reject = /output_must_be_private_runtime/;
  assert.throws(() => prepareSpool(dir,dir),reject);
  assert.throws(() => prepareSpool(dir,join(dir,'runtime-other')),reject);
  prepareSpool(dir,out);
  for (const name of ['','../public','with:stream','one\\two']) assert.throws(() => privateFile(out,name),reject);
  const other = join(dir,'elsewhere');
  mkdirSync(other);
  symlinkSync(other,join(out,'link'),'junction');
  assert.throws(() => prepareSpool(dir,join(out,'link','nested')),reject);
  assert.deepEqual(readdirSync(other),[]);
  const anchor = join(other,'original');
  writeFileSync(anchor,'unchanged');
  linkSync(anchor,join(out,'report.json'));
  assert.throws(() => writePrivateJson(out,'report.json',{}),reject);
  assert.equal(readFileSync(anchor,'utf8'),'unchanged');
});

test('spool checks honour POSIX permissions without treating Windows mode bits as ACLs', t => {
  const root = workspace(t), runtime = join(root,'runtime');
  mkdirSync(runtime,{mode:0o700});
  const shared = join(runtime,'shared');
  mkdirSync(shared,{mode:0o700});
  if (process.platform === 'win32') {
    assert.equal(prepareSpool(root,shared),join(shared,'outbox.sqlite'));
    return;
  }
  chmodSync(shared,0o755);
  assert.throws(() => prepareSpool(root,shared), /output_must_be_private_runtime/);
  assert.deepEqual(readdirSync(shared),[]);
  assert.equal(statSync(shared).mode & 0o777,0o755);
  chmodSync(runtime,0o755);
  assert.throws(() => prepareSpool(root,runtime), /output_must_be_private_runtime/);
});
