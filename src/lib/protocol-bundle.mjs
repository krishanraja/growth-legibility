// Control Center's protocol bundle, kept byte for byte in docs/control-center/: ENGINE-PROTOCOL.md, both schemas, the
// example and bundle.json. Never edited here; refreshed by copying Control Center's docs/app/growth/protocol-bundle/ whole
// from its main. The copy was 22 versions behind on 21 Dec 2026 and nothing said so, because the test proves only that
// the copy is whole. `verifyBundle` proves that; `bundleLine` says on each run whether it is the one served.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BUNDLE_DIR = join(import.meta.dirname, '..', '..', 'docs', 'control-center');
const sha = b => createHash('sha256').update(b).digest('hex');
// Line endings as the bundle has them (LF): a Windows checkout may hand back CRLF.
const text = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

/** The bundle's own digest, from its version and its files' digests. Pure. */
export const bundleDigest = (version, files) => sha(`version ${version}\n${Object.keys(files).sort().map(f => `${f} ${files[f]}\n`).join('')}`);

/** Whether the copy is whole: { ok, version, bundle_sha256, failures }. Never throws. */
export function verifyBundle(dir = BUNDLE_DIR) {
  let b;
  try { b = JSON.parse(text(join(dir, 'bundle.json'))); } catch { b = null; }
  if (typeof b?.version !== 'string' || !b.files || typeof b.files !== 'object' || typeof b.bundle_sha256 !== 'string') {
    return { ok:false, version:null, bundle_sha256:null, failures:['bundle.json is missing or malformed'] };
  }
  const failures = [];
  for (const [f, want] of Object.entries(b.files)) {
    try { if (sha(text(join(dir, f))) !== want) failures.push(`${f} is not the bundle's bytes`); } catch { failures.push(`${f} is missing`); }
  }
  if (bundleDigest(b.version, b.files) !== b.bundle_sha256) failures.push('bundle_sha256 does not match its files');
  return { ok:failures.length === 0, version:b.version, bundle_sha256:b.bundle_sha256, failures };
}

/** One line: current, behind, or unknown. `served` is the capabilities' protocol_bundle { version, bundle_sha256 }. Pure. */
export function bundleLine(local, served) {
  if (!local?.ok) return `Protocol copy: unknown (this repository's copy is not whole: ${local?.failures?.[0] ?? 'unread'}).`;
  if (!/^[0-9a-f]{64}$/.test(served?.bundle_sha256 ?? '')) return `Protocol copy: unknown (Control Center served no bundle to compare); this repository holds ${local.version}.`;
  if (served.bundle_sha256 === local.bundle_sha256) return `Protocol copy: current (${local.version}).`;
  const version = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(served.version ?? '') ? served.version : 'another version';
  return `Protocol copy: differs. Control Center serves ${version}; this repository holds ${local.version}.`;
}
