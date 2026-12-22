import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { utcInstant } from '../guards/wire.mjs';

// Check all paths before reading any reference. Preserve the original bytes, including line endings.
// The same validated primary digest seals reports in both the CLI and the offline contract check.
export function verifySources(directory,register) {
  const sources = register.sources ?? [register];
  if (!Array.isArray(sources) || !lstatSync(directory).isDirectory()) throw new Error('corpus_source_invalid');
  const names = new Set();
  let primary = false;
  for (const row of sources) {
    const { file,sha256,received_at } = row ?? {};
    if (typeof file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/.test(file)
      || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)
      || typeof received_at !== 'string' || !utcInstant(received_at + 'T00:00:00Z')) throw new Error('corpus_source_invalid');
    if (names.has(file)) throw new Error('corpus_duplicate_source');
    names.add(file);
    if (file === register.file && sha256 === register.sha256 && received_at === register.received_at) primary = true;
  }
  if (!primary) throw new Error('corpus_primary_unlisted');
  return sources.map(({ file,sha256,received_at,bytes }) => {
    const path = join(directory,file);
    if (!lstatSync(path,{ throwIfNoEntry:false })?.isFile()) throw new Error('corpus_source_invalid');
    const body = readFileSync(path);
    if ((bytes !== undefined && bytes !== body.length) || createHash('sha256').update(body).digest('hex') !== sha256) {
      throw new Error(file === register.file ? 'corpus_integrity_failed' : 'corpus_integrity_failed:' + file);
    }
    return { file,received_at,integrity:'pass' };
  });
}
