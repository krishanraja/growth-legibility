# Producer verification

## Offline contract checks

23 December 2026. Run the repository checks from the root on Node 24. CI applies the same coverage floors to the engine under `src/`. Each of lines, branches and functions must reach 85% overall and in every engine module. Code coverage measures which paths the suite exercises. It says nothing about the number of builders.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run check
npm run check:docs
npm run check:manual
npm test
npm run conveyor
npm run demo
```

Node checks the aggregate floors. [The second reporter](../scripts/coverage-floor.mjs) checks unrounded percentages against the same thresholds and matches them to the files on disk. A missing report or unmeasured module fails the suite. To debug one test, use `node --test tests/coverage-floor.test.mjs`. Run the complete `npm test` before merging.

| Operator check | What the test proves |
|---|---|
| [Real CLI](../tests/public-cli.test.mjs) | A disposable private directory, explicit child environment and loopback receiver exercise the entry point. The held report has one hold, no proposal and matching readback. Replay creates no second submission. No production endpoint is used. |
| [Private files](../tests/private-files.test.mjs) | Invalid paths, redirected directories, linked files and unsafe POSIX destinations fail. An interrupted file replacement leaves the earlier receipt intact. Both the CLI and repository checks verify every reference against its bytes. |
| [Summary privacy](../tests/cc-signals.test.mjs) | The summary carries a dated directive ID and proposal presence only. Free-form revision strings stay private. |
| [AEO](../tests/ai-answers.test.mjs) and [library](../tests/librarian.test.mjs) | A foreign standing, missing capability, partial inventory, malformed count or unavailable permission cannot become a valid reading or authorise work. |
| [Previous contact](../tests/prior-outreach.test.mjs) | Losing permission between batches discards prior records. A refused credential stops further reads. Existing consent and suppression checks still apply. |
| [Attempt journal](../tests/guards-transport.test.mjs) | ID and status alone cannot confirm a write. A wrong phase, altered time, malformed readback or 429 stops the retry. A lost reply with a matching stored record needs no second POST. The final allowed write exhausts the bound. |
| [Dispatch recovery](../tests/protocol.test.mjs) | A conflicting start prevents source reads. A 401 at close stops after one refusal and preserves the matched receipt. A later clean cycle closes under its own ID. A truncated reporting interval stays missing. A fully covered old campaign remains dated. |
| [Response limits](../tests/guards-transport.test.mjs) | Declared and streamed bodies stop above 20 MiB, including multibyte text. Invalid UTF-8 and a failed stream cannot confirm a receipt or print the remote failure message. |
| [App export](../tests/export-client.test.mjs) | Run the [three JSON blocks](handoff/APP-PHASE-1.md#the-body) through capture and measurement. Expect one synthetic account in both cases and a key count only in the attributed case. A 400 or 413 gets one request, a missing weekly objective and no weekly activity line even with a matched report and a closed journal. |

For the [attempt recovery](OPERATIONS.md#attempt-recovery) checks alone, run `node --test tests/guards-transport.test.mjs tests/protocol.test.mjs tests/public-cli.test.mjs`. The CLI must exit nonzero when a closing record conflicts, even with a matched report. A separate local replay then confirms exactly one report POST.

For the cross-repository check, point the following command at an existing local Legibility app checkout. The example assumes it is named `product` beside this checkout.

```sh
npm run verify:examples -- ../product
```

The script verifies seven module digests reviewed at app revision `a82e8581afacbf1b6333e6ae6d8421f821959cdd` before loading their source from memory. It refuses a changed module. Review the upstream diff and repeat the acceptance cases before updating any pin. The command fetches nothing, executes no generated curl and needs no credential. It uses invented inputs, a placeholder and synthetic meter responses.

| Proof | Required outcome |
|---|---|
| Demo and own-input curl | The generated POST uses `/api/v1/read_product` and the right JSON body. The standard demo is excluded from own-input evidence. |
| Generated MCP configuration | The server uses `/api/mcp` with the expected authorization header shape. The advertised `read_product` tool accepts the input fields in the examples. |
| Twelve scenarios × two interfaces × two export shapes | A calibrated product at 0.70 passes. A score of 0.69, a missing product, missing or whitespace-only calibration and malformed JSON each yield no trusted account. |
| [Client result](TRUSTED-RETURN.md#what-reached-the-developer) | A product string, invalid cache flag or HTTP 201 can pass the meter. Reject each for attribution. The app's MCP formatter returns tool errors. A valid reply with no source cost still needs a cost check. |
| Optional attribution | A complete response yields separate account and key counts. Private markers never reach summaries. Unknown or conflicting links are covered by `tests/attribution.test.mjs`. |
| Recovery | Compare two identical demos. The private and protocol digests repeat. A changed scorecard revision preserves earlier files and the live delivery identity. `tests/guards-cli.test.mjs` protects a conflicting receipt. |

Expect 48 synthetic checks. Twelve have a counted account without client proof. Four have a valid response without source cost. These counts describe deliberately constructed cases. Neither is an estimate of live frequency.

The reference page at that revision abbreviates the path to `POST /v1/read_product`. The generated commands and the MCP discovery document agree on `https://legibility.io/api/v1` as the REST base. This checks the strings offline. Live routing, a genuine own-input match, the verified owner link and acquisition credit remain unproved. The billing stamp can pass a product without calibration.

### Trusted return

Run `npm run verify:cohort` to reproduce the [invented two-week case](TRUSTED-RETURN.md#read-the-fixture) without the product checkout. The full suite tests recovery, missing mappings, UTC boundaries and independent statistical reference values. Expect one external account, two keys, two reviewed deployments and three trusted rows in the first week. The second week contains one fresh trusted operation. Only one builder was assigned to A and none to B, so the comparison must remain inconclusive. A pass carries no acquisition credit.

## Historical producer verification

18 October 2026. Verdict: **producer behavior verified locally; live integrations and growth outcomes unverified**.

| Acceptance condition | Result and evidence |
|---|---|
| Original corpus retained | PASS: supplied attachment and repository copy compare by SHA-256; doctor/check verify the committed manifest |
| Deterministic complete cycle | PASS: synthetic CLI run executes capture, measure, prepare and report planning; report digest independently rederived |
| Meaningful measurement | PASS: fixtures test verification, qualification, alias deduplication, internal exclusion, API-versus-testbench trust, calibrated threshold, retention maturity and campaign boundaries |
| North Star accounting | PASS: active accounts with zero trusted reads remain in weekly denominator; Sepolia volume excluded from revenue; signup refunds and missing sources handled |
| Targeting boundary | PASS: product-bound canonical ICP, current individual evidence, suppression, exact-message/source hashing, follow-up cap, expiry and maximum five shared items |
| Privacy | PASS: strict input field validation, nested projection canaries, aggregate-only presentation and receipt projection; no actual people or credentials in fixtures |
| Persistence proof | PASS: actual loopback HTTP writes followed by independent stored digest readback; false HTTP success remains unverified |
| Recovery and concurrency | PASS: lost POST response reconciles without another write; three-attempt budget survives restart; simultaneous caller and stale reservation completion cannot reopen an active lease |
| Control Center protocol (2026-10-19) | PASS: canonical digest reproduces the protocol worked example; envelopes validate against engine-report.schema.json with no unknown fields; a local stand-in proves attempt started then terminal, directive, report, replay, readback digest match, a 409 with no blind retry, a 401 as a failed attempt with a lower_snake code, and no bearer in any output |
| Topology | PASS: canonical checker validates 6 stages, 7 joins and 3 regression-backed lessons (4 since 27 October, when `unknown-mindmake-history-is-not-none` was added; `npm run conveyor` prints the current count) |
| Copywriting corpus (2026-10-19) | PASS: both new sources compare equal to the supplied uploads; check and doctor verify every manifest source's SHA-256 and byte count and reject unregistered corpus files; a one-byte alteration fails check and doctor, and the restored copy is identical to the upload. The playbook digest that seals reports is unchanged, so frozen examples and contract hashes are untouched |
| Mechanical checks | PASS: Node syntax, policy, snapshot, corpus, source credential-shape scan and required documents |

Local suite: **75 tests, 75 passing** at the time of this record. The suite has grown since; run `npm test` for the current count rather than trusting a number written here. CI defines the same checks on Windows and Linux Node 24; a successful remote CI run must be checked separately after push.

The demonstration is synthetic, not a benchmark result. Its two qualified accounts, one trusted API activation and one return exist solely to verify behavior. The campaign remains inactive and target progress unknown. Demo approval text concerns an invented project and must never enter a live human queue.

Independent review corrections were verified by reproducing each failed condition and adding adjacent checks: timezone-less or invalid dates, cyclic/dangling identities, cross-product buyer definitions, unknown nested export fields, synthetic test helper escaping to production, receiver debug metadata, overlapping deliveries and stale lease owners.

Not verified here: production site rendering, app testbench/verification/key flow, source exporter completeness, current private ICP/roster, dashboard projection, real cost, settlement, revenue or campaign impact. (Update, 2026-10-27: the live Control Center routes and the first dispatch run are now verified: the first live run succeeded on 2026-10-19; see `docs/history/LOG.md`.) The precise acceptance work is in CONTROL-CENTER-HANDOFF.md. No production mutation or external campaign action was used for verification.
