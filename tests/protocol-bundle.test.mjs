// The protocol copy is Control Center's bundle, byte for byte (integration plan I-11, 2026-11-14).
// docs/control-center/ holds Control Center's public-safe protocol bundle and bundle.json, which names each file's
// sha256 and one bundle_sha256. Refresh the copy from Control Center's docs/app/growth/protocol-bundle/; never edit it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bundleDigest, bundleLine, verifyBundle } from '../src/lib/protocol-bundle.mjs'

const DIR = join(import.meta.dirname, '..', 'docs', 'control-center')
const sha = (b) => createHash('sha256').update(b).digest('hex')
// Line endings as the bundle has them (LF): a Windows checkout may hand back CRLF.
const lf = (b) => Buffer.from(b.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')

test('every file of the protocol copy matches its sha256 in bundle.json', () => {
  const bundle = JSON.parse(readFileSync(join(DIR, 'bundle.json'), 'utf8'))
  assert.ok(Object.keys(bundle.files).length, 'a bundle with no files proves nothing')
  for (const [name, want] of Object.entries(bundle.files)) assert.equal(sha(lf(readFileSync(join(DIR, name)))), want, `${name} differs from Control Center's bundle; refresh it, never edit it`)
})

test('the bundle hash is the documented recipe', () => {
  const bundle = JSON.parse(readFileSync(join(DIR, 'bundle.json'), 'utf8'))
  const text = `version ${bundle.version}\n` + Object.keys(bundle.files).sort().map(p => `${p} ${bundle.files[p]}\n`).join('')
  assert.equal(sha(text), bundle.bundle_sha256)
  assert.match(readFileSync(join(DIR, 'ENGINE-PROTOCOL.md'), 'utf8').split('\n')[0], new RegExp(`version ${bundle.version.replace(/\./g, '\\.')}`))
})

test('the runner checks the copy whole, and says when Control Center serves a different one', () => {
  const local = verifyBundle()
  assert.deepEqual(local.failures, [])
  assert.equal(bundleLine(local, { version: local.version, bundle_sha256: local.bundle_sha256 }), `Protocol copy: current (${local.version}).`)
  assert.equal(bundleLine(local, { version: '9.9.0', bundle_sha256: 'a'.repeat(64) }), `Protocol copy: differs. Control Center serves 9.9.0; this repository holds ${local.version}.`)
  assert.match(bundleLine(local, { version: 'x\ny', bundle_sha256: 'a'.repeat(64) }), /serves another version;/, 'a malformed version is never echoed')
  for (const served of [null, undefined, {}, { bundle_sha256: 'short' }]) assert.match(bundleLine(local, served), /^Protocol copy: unknown/)
})

test('a changed, missing or malformed copy is named, never called current', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-'))
  try {
    assert.match(bundleLine(verifyBundle(dir), null), /not whole: bundle\.json is missing/)
    const files = { 'a.md': sha('one\n'), 'b.md': sha('two\n') }
    writeFileSync(join(dir, 'bundle.json'), JSON.stringify({ version: '1.0.0', files, bundle_sha256: bundleDigest('1.0.0', files) }))
    writeFileSync(join(dir, 'a.md'), 'edited\n')
    assert.deepEqual(verifyBundle(dir).failures, ["a.md is not the bundle's bytes", 'b.md is missing'])
    writeFileSync(join(dir, 'a.md'), 'one\r\n')
    writeFileSync(join(dir, 'b.md'), 'two\n')
    assert.equal(verifyBundle(dir).ok, true, 'Windows line endings are the same copy')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
