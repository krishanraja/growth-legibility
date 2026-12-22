import { randomBytes } from 'node:crypto';
import { closeSync, lstatSync, mkdirSync, openSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, isAbsolute, join, relative, sep } from 'node:path';

function refuse() { throw new Error('output_must_be_private_runtime'); }

// Reject links before following them, including directory junctions on Windows. Check each
// segment before creating its child so an invalid path cannot create even an empty folder outside.
export function prepareSpool(root,output) {
  const runtime = join(root,'runtime');
  const rel = relative(runtime,output);
  if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) refuse();
  let dir = root;
  for (const segment of ['runtime', ...rel.split(sep).filter(Boolean)]) {
    dir = join(dir,segment);
    mkdirSync(dir,{ recursive:true,mode:0o700 });
    const info = lstatSync(dir);
    if (!info.isDirectory()) refuse();
    // mkdir does not tighten the mode of an existing directory. Never change its permissions.
    if (process.platform !== 'win32') {
      const blocked = relative(dir,output) === '' ? 0o077 : 0o022;
      if (info.uid !== process.geteuid() || (info.mode & blocked)) refuse();
    }
  }
  for (const suffix of ['','-journal','-shm','-wal']) privateFile(dir,'outbox.sqlite' + suffix);
  return join(dir,'outbox.sqlite');
}

export function privateFile(dir,name) {
  if (!name || name !== basename(name) || name.includes(':') || name.includes('\\')) refuse();
  const path = join(dir,name);
  const existing = lstatSync(path,{ throwIfNoEntry:false });
  if (existing && (!existing.isFile() || existing.nlink !== 1)) refuse();
  return path;
}

// A single-file replacement preserves the old receipt on a failed write and sets private
// permissions on the new file even if the prior version was created with a different umask.
export function writePrivateJson(dir,name,value) {
  const path = privateFile(dir,name);
  const temporary = join(dir,'.pending-' + randomBytes(12).toString('hex'));
  const fd = openSync(temporary,'wx',0o600);
  try {
    try { writeFileSync(fd,JSON.stringify(value,null,2) + '\n'); }
    finally { closeSync(fd); }
    renameSync(temporary,path);
  } finally { rmSync(temporary,{ force:true }); }
}
