// Own-pull-requests-only auto-merge (Ruling, Krish, 2026-11-14, decision 1.11).
// Runs the real jq rule .github/workflows/auto-merge.yml runs: only a ready
// pull request of ours, at the commit whose checks passed, merges itself.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const RULE = '.github/scripts/auto-merge-pick.jq'
const SHA = 'a'.repeat(40)
const OWNER = 'krishanraja'
const ours = {
  number: 7, headRefOid: SHA, isDraft: false, isCrossRepository: false,
  author: { login: 'krishanraja' }, headRepositoryOwner: { login: OWNER }, labels: [],
}
const pick = (prs) =>
  execFileSync('jq', ['-r', '--arg', 'sha', SHA, '--arg', 'owner', OWNER, '-f', RULE], { input: JSON.stringify(prs) }).toString().trim()

test('merges our own ready pull request at the green commit', () => {
  assert.equal(pick([ours]), '7')
})
test('merges a pull request the Actions bot opened', () => {
  assert.equal(pick([{ ...ours, author: { login: 'app/github-actions', is_bot: true } }]), '7')
})
test('never merges a fork', () => {
  assert.equal(pick([{ ...ours, isCrossRepository: true }]), '')
  assert.equal(pick([{ ...ours, headRepositoryOwner: { login: 'stranger' } }]), '')
})
test('never merges a stranger, even on our own branch', () => {
  assert.equal(pick([{ ...ours, author: { login: 'stranger' } }]), '')
  assert.equal(pick([{ ...ours, author: null }]), '')
})
test('leaves drafts and other commits alone', () => {
  assert.equal(pick([{ ...ours, isDraft: true }]), '')
  assert.equal(pick([{ ...ours, headRefOid: 'b'.repeat(40) }]), '')
  assert.equal(pick([]), '')
})

// A pull request Krish labelled keep waits for him (AGENTS.md, "Authority"). Until 22 December 2026 the label was never
// read, so a green one merged itself.
test('leaves a pull request labelled keep for Krish, whatever the letter case', () => {
  for (const name of ['keep', 'Keep', 'KEEP']) assert.equal(pick([{ ...ours, labels: [{ name: 'bug' }, { name }] }]), '', name)
  assert.equal(pick([{ ...ours, labels: [{ name: 'bug' }, { name: 'keep-warm' }] }]), '7')
})
test('holds when the label list was never asked for, and the workflow asks for it', () => {
  const { labels, ...unasked } = ours
  assert.equal(pick([unasked]), '')
  assert.equal(pick([{ ...ours, labels: null }]), '')
  assert.match(readFileSync('.github/workflows/auto-merge.yml', 'utf8'), /headRepositoryOwner,labels\)/)
})
// Runs the workflow's own merge step, its real shell and jq, against a stand-in `gh`. Each argument is the label list one
// look at the pull request returns, in order; the last one repeats.
function mergeStep(...looks) {
  const dir = mkdtempSync(join(tmpdir(), 'auto-merge-'))
  try {
    const step = /\n {8}run: \|\n((?: {10}[^\n]*\n|\n)+)/.exec(readFileSync('.github/workflows/auto-merge.yml', 'utf8'))[1]
    writeFileSync(join(dir, 'step.sh'), step.replace(/^ {10}/gm, ''))
    looks.forEach((labels, i) => writeFileSync(join(dir, `prs${i + 1}.json`), JSON.stringify([{ ...ours, labels }])))
    const CHECKS = 'Verify growth producer'
    writeFileSync(join(dir, 'runs.json'), JSON.stringify({ workflow_runs: [{ name: CHECKS, status: 'completed', conclusion: 'success' }] }))
    writeFileSync(join(dir, 'gh'), `#!/bin/sh
echo "$*" >> "${dir}/calls"
case "$1 $2" in
  "pr list") n=$(grep -c '^pr list' "${dir}/calls"); [ -f "${dir}/prs$n.json" ] || n=${looks.length}; cat "${dir}/prs$n.json" ;;
  "api "*) q=.; while [ $# -gt 0 ]; do [ "$1" = --jq ] && q=$2; shift; done; jq -r "$q" "${dir}/runs.json" ;;
esac
`, { mode: 0o755 })
    execFileSync('bash', ['-e', join(dir, 'step.sh')], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GH_TOKEN: 'none', REPO: `${OWNER}/repo`, SHA, BRANCH: 'claude/x', OWNER, CHECKS },
    })
    return readFileSync(join(dir, 'calls'), 'utf8').includes('pr merge 7 ')
  } finally { rmSync(dir, { recursive: true, force: true }) }
}
test('the merge step reads the label, and looks again just before merging', { skip: process.platform === 'win32' && 'the merge step runs on Linux' }, () => {
  assert.equal(mergeStep([]), true)
  assert.equal(mergeStep([{ name: 'bug' }]), true)
  assert.equal(mergeStep([{ name: 'keep' }]), false)
  assert.equal(mergeStep([], [{ name: 'Keep' }]), false, 'the label was added after the first look')
})

test('the workflow waits on this repository\'s own checks and refuses a run from elsewhere', () => {
  const wf = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
  assert.match(wf, /workflows: \["Verify growth producer"\]/)
  assert.match(wf, /CHECKS: Verify growth producer\n/)
  assert.match(wf, /workflow_run\.head_repository\.full_name == github\.repository/)
  assert.match(wf, /workflow_run\.event == 'pull_request'/)
  assert.match(wf, /-f \.github\/scripts\/auto-merge-pick\.jq/)
  assert.match(wf, /isCrossRepository,author,headRepositoryOwner/)
})

// A merge made with the Actions token starts no push workflow, so ci.yml's fold job never ran after one and closeout
// notes waited on main (found 2026-11-14). The merge now starts ci.yml on main by workflow_dispatch, and the fold runs on it.
test('a merge starts CI on main, and its fold job runs on that start', () => {
  const wf = readFileSync('.github/workflows/auto-merge.yml', 'utf8')
  assert.match(wf, /\n  actions: write\n/)
  assert.match(wf, /gh pr merge "\$pr"[^\n]*\n[^\n]*\n\s*#[^\n]*\n\s*gh workflow run ci\.yml -R "\$REPO" --ref main/)
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8')
  assert.match(ci, /^on: \[[^\]]*\bworkflow_dispatch\b[^\]]*\]$/m)
  const fold = ci.slice(ci.indexOf('\n  fold:\n'))
  assert.match(fold, /\n    if: \(github\.event_name == 'push' \|\| github\.event_name == 'workflow_dispatch'\) && github\.ref == 'refs\/heads\/main'\n/)
  assert.match(fold, /node "\$hook" --fold/)
})
