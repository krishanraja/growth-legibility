# Producer release 1.0.0

Built 18 October 2026 for the explicitly requested growth-legibility repository.

## December 2026 preparation

**22 December. The engine stays held.** The [starting revision](https://github.com/krishanraja/growth-legibility/tree/f345a639831e6fab1dbdad867bcd3169c3dcf347) and the repository history preserve the before and after for each change. This work adds no dispatch, campaign start, credential or deployment.

| Change | Operator consequence |
|---|---|
| [Hold checks](https://github.com/krishanraja/growth-legibility/pull/73) | Check both switches and the current directive. A later hold stops a prepared action. An unconfirmed receiver can leave a row local. |
| [Attribution](https://github.com/krishanraja/growth-legibility/pull/74) | Keep the account series separate from the optional key count. Ask for the additional fields only with permission. Preserve the previous private scorecard and delivery identity. |
| [Trusted return](https://github.com/krishanraja/growth-legibility/pull/75) | Run the fictional two-week comparison locally. Missing identity or an incomplete week prevents a conclusion. |
| [Private CLI and coverage](https://github.com/krishanraja/growth-legibility/pull/76) | Use a private destination. Read `directive.has_next_action` for presence. Use Control Center for the private reference. The test gate covers all engine modules. |
| [Attempt confirmation](https://github.com/krishanraja/growth-legibility/pull/77) | Confirm each timestamp and field. Preserve a matched report if the terminal record conflicts. Follow [attempt recovery](OPERATIONS.md#attempt-recovery) if either stage fails. |
| [Client result](https://github.com/krishanraja/growth-legibility/pull/78) | Check [what reached the developer](TRUSTED-RETURN.md#what-reached-the-developer) against the original meter. A counted account alone cannot establish a trusted return or a known cost. |

**23 December.** [The six merged changes](https://github.com/krishanraja/growth-legibility/compare/f345a639831e6fab1dbdad867bcd3169c3dcf347...11c720c9f6e6fcf17fb9ac7b8f30d0a2c4eac06e) include the [Linux and Windows checks and closeout fold for PR 78](https://github.com/krishanraja/growth-legibility/actions/runs/51202354852). The [app handoff](handoff/APP-PHASE-1.md#the-body) now has executable examples with and without attribution. [Export recovery](OPERATIONS.md#checking-a-future-export) covers a refused interval. These checks add no live reading.

### Rollback

1. Leave both holds and the campaign clock untouched. Preserve the last verified files and original outbox. Identify the affected squash commit from the merged pull request. Keep its parent, tested revision and any later dependent commits in view.
2. On a separate branch from current main, revert the affected squash commit with `git revert`. Handle dependent changes newest first. If reverting would restore unsafe behaviour or lose evidence, keep the engine held and prepare a forward fix. Never roll back the journal to reuse a delivery ID.
3. Resolve any folded closeout note with a fresh dated note. Leave `NOW.md` to the existing fold job. Compare affected files with their expected prior revision, then repeat the [offline checks](VERIFICATION.md#offline-contract-checks), including the demo twice against the same outbox. Confirm the digests repeat. Obtain independent review before merging.
4. Check the merged files, Linux and Windows results and folded note. Use the [operating guide](OPERATIONS.md#recovery-without-a-duplicate) to reconcile any outstanding report with its owner. A code rollback cannot undo a remote write or grant permission to run.

## Verified locally

The release is accepted only after check, all focused/integration tests, conveyor topology validation and the full synthetic CLI demonstration pass. Tests exercise actual loopback HTTP receiver persistence and independent readback, ambiguous-response recovery and restart-persistent retry limits. Corpus bytes are compared to the supplied attachment and the manifest.

The October baseline passed 75 tests (54 at the first release, 17 for the Control Center protocol and 4 for the copywriting corpus). Use `npm test` for today's count and [Verification](VERIFICATION.md#offline-contract-checks) for the coverage gates. The original suite checked syntax, policy, the snapshot, privacy, corpus integrity, six-stage topology and the synthetic CLI. Independent review exposed timestamp, identity, product binding, projection and concurrency defects. Regressions include a stale process resuming after lease expiry.

## Status boundaries

- Built: executable measurement, targeting, report planning and guarded transport.
- Live business data: not supplied; fixture metrics remain synthetic.
- Control Center protocol client (2026-10-19): built and tested against a local stand-in; the daily dispatch workflow is in place. Its first live run succeeded on 2026-10-19 and the daily dispatch ran every day until Krish held the engine on 2026-10-29; the last dispatched run was that morning's, and one held run was started by hand on 2026-11-14 (update, 2026-12-21; `docs/history/LOG.md`). Control Center's attribution allowlist still omits Legibility; the buyer has arrived in the 1.13.0 directive since control-center PR 588 deployed on 28 October.
- Live measurement: since 27 October a dispatch run reads the app's export and measures `weekly_builders`; what it still lacks is in OPERATIONS.md, "What a dispatch measures today".
- App testbench, email verification/report saving, referral and event exporter: app-owned activation prerequisites; not changed here.
- External sends/posts, paid services, production mutation and deployment: not activated. The only recurring run is Control Center's daily dispatch, which reports and holds, and it has sent none since Krish held the engine on 29 October. CI's `fold` job (below) writes NOW.md on a push to main, never on a clock.
- Growth impact and March 2027 ambition: unproven; measured only after real use and independently reconciled sources.
- Copy doctrine (2026-10-19): the Copywriting, Offers and Demand Corpus and its summary are preserved byte-for-byte in _corpus and verified by check and doctor; docs/COPY-DOCTRINE.md applies it to builder drafts. Built and tested locally, then merged as 9feded1 (PR 3). It is guidance only: no draft, policy, contract or protocol behaviour changed, and no draft written under it has been sent or measured.

- Reader Check (2026-11-10, Ruling, Krish): built and tested, 7 tests in tests/reader.test.mjs. `npm run reader` writes one brief per candidate draft for fresh sub-agents in a Claude session, reads their answers by fixed rules, tallies by impact angle and keeps a private ledger with no words; `calibrate` scores it against a typed outcomes file. In shadow: nothing is held, proposed or counted. Proved end to end on the synthetic fixture invitation with one real sub-agent (answer in shape, tally in codes, ledger with no words; about 137,000 sub-agent tokens for that reader). Not run on a live invitation; its standing is `too_early`, and the ledger lives in the runtime/ of the machine that runs it.

- Held (2026-10-29, Ruling, Krish): built and tested in tests/hold.test.mjs. `config/activation.json` ships held, and Control Center has held the engine since that day: no wake, so no dispatched run has exercised it. The run started by hand on 2026-11-14 proved the held path live.
- Prepaid credits, protocol 1.16.0 (2026-10-29): built and tested in tests/credits.test.mjs. The runner reads its share and spends none; the credits session (CREDITS-SESSION.md) waits on the release. No live run has read a credits block yet.
- Krish's instruction and the engine's state, protocol 1.20.0 (2026-11-11, Ruling, Krish): built and tested in tests/engine-state.test.mjs, merged as 46769b7 (PR 26). The held run of 2026-11-14 reported at schema 1.20.0; not run on a released engine: while Control Center holds the engine it sends no wake and its directive carries no instruction. Since 2026-11-12 a next step whose own deadline has passed is left out of `next_steps`.
- Closeout fold (2026-11-12): the `fold` job in `.github/workflows/ci.yml` folds `now-notes/` into NOW.md on every push to main with ai-harness's closeout hook (OPERATIONS.md, "Closeout notes"). Since 2026-11-14 it also runs after each merge: `auto-merge.yml` merges with the Actions token, whose push starts no workflow, so the drive-library and one-address notes waited on main until `auto-merge.yml` began starting ci.yml on main by `workflow_dispatch` after each merge (FAILURES.md F50).

See CONTROL-CENTER-BRIEF.md for the protocol this engine now follows; CONTROL-CENTER-HANDOFF.md is kept for history.
