# Operate the producer

## Install and baseline

Use Node 24+ and npm ci. Run doctor, check, check:docs, check:manual, test, conveyor and demo. The demo is offline and synthetic. Never copy its counts into live growth reporting. No populated credential file, private snapshot or runtime report belongs in Git or CI artifacts.

The canonical private source owner supplies a complete snapshot matching fixtures/snapshot.json and contracts/README.md. mode=live is an assertion by that authenticated exporter, not a way to upgrade synthetic evidence. The consumer must independently establish source ownership and coverage before accepting it.

Coverage flags must reflect full pagination and reconciliation. Missing sources are false, even when their arrays are empty. A complete empty source measures zero; unavailable data measures null. Usage events come from server metering rather than client first_trusted_read assertions. Every actual call must carry the product-present flag, confidence and calibration. Account canonical_id is explicit identity evidence from the owner, never a name/email guess by this engine.

### Private output

Keep reports and their SQLite delivery journal in the ignored `runtime/` tree. The CLI checks each directory before it creates the next one. A link, junction, sibling path, linked database or linked report is refused. On POSIX the operator must own the path. Ancestors inside `runtime/` must deny group and other writes. The final destination must deny all access to group and others, including when the destination is `runtime/` itself. New directories use mode 0700 and JSON files use 0600. On Windows use a private account directory and check its ACLs separately. Node's POSIX mode bits cannot establish Windows access.

A JSON file is written beside its destination and renamed only after a successful write. This protects each prior file separately. The journal is authoritative for delivery. Keep the same outbox, run ID and digest across restarts. Never use a new output directory to reset an attempt count. The CLI leaves existing permissions untouched.

## Cycle

These steps describe an authorised cycle. While held use the synthetic checks in [Verification](VERIFICATION.md#offline-contract-checks). No new export, contact read or manual dispatch follows from this runbook.

1. Export source-owned accounts, server reads, events, canonical ICP, private candidate evidence, contact/suppression state, each candidate's Control Center contact id (`contact.contact_id`) and Mindmake record (`contact.prior_mindmake`, copied unchanged from Control Center's reader; contracts/README.md; `operate` reads it itself by contact id and drops any record the input carried), partner distribution, feedback, settled payments and actual source coverage. Protect the export under runtime/input/.
2. Run `node src/cli.mjs run --snapshot runtime/input/snapshot.json --out runtime/live`. Inspect the emitted mode, status, unknown reasons, recommended constraint and pending actions in the private report. A hand `run` reads nothing from Control Center: no directive, no buyer from `product_icp` (the snapshot's own `icp` decides), no Mindmake record (the snapshot's own `contact.prior_mindmake` decides) and no Draft press, so its envelope is always protocol 1.0.0 with the three original objectives. It differs from what `operate --snapshot FILE` would report on the same snapshot in the runner, which reads all four.
3. Source gaps, overdue reviews, partial windows, stale live snapshots and detected paid media hold actionable work. Repair the owning source rather than editing the output to look successful.
4. Deliver through the Control Center growth engine protocol: `node src/cli.mjs deliver --run-id CONTROL_CENTER_RUN_ID --out runtime/live`, with `CONTROL_CENTER_ENGINE_TOKEN` injected at run time, only where that secret already lives: the runner. No interactive session may hold the engine token (ENGINE-ARCHITECTURE.md, decision 18). The outbox holds the protocol envelope, not the private report. Do not point the engine at growth/packs, dashboard APIs or a generic table-write endpoint.
5. Confirm the matching stored digest, then the run on Growth > Engines. The engine's delivered status proves only the digest readback; dashboard projection is Control Center's to verify.

### Reading a product alert alongside growth

Compare the timestamps of the source snapshot, publication and final check. A product job can publish aggregates and fail its last check because something is waiting. The total alone cannot identify alert types, establish persistence or date an incident. Never add repeated snapshots together or rerun a job to fill the gap.

The product operations owner checks queue visibility, kind and UTC dates privately. Missing access or partial visibility leaves the queue unknown. A trust-floor check looks at billable calls across all traffic in a rolling window. The weekly growth measure counts distinct external accounts with a calibrated API or MCP product. Neither proves [what reached the developer](TRUSTED-RETURN.md#what-reached-the-developer). Keep the last dated growth receipt. Until the owner reconciles service health, missing meters and cost over the affected interval, leave impact and channel credit unknown. Keep alert details and operational counts out of this repository.

## Approval and suppression

Drafts and distribution assets are written and reviewed under [COPY-DOCTRINE.md](COPY-DOCTRINE.md): awareness-matched lead, one promise and one action, cited proof, no invented urgency or warmth, and the adapted rubric before handoff. The doctrine guides the writer; it grants no approval. Only exact supplied, checked drafts become pending_human packets. The engine can return specific research, source-lineage or draft-production work without fabricating prose. Each pending packet binds candidate, channel, exact text hash and source revision. It expires after 48 hours. The private consumer must re-read the current ICP, source evidence, global suppression, contact history and the Mindmake record immediately before human review and execution; an unknown, open or client record, or a Mindmake touch under 14 days old, holds. Items a session prepares by hand under stable ids (Wave 0) first pass `npm run check:invitation -- --input runtime/input/<file>.json`, which prints only sha256 prefixes and codes; an item with any code is not resubmitted.

A work_required task is not an outbound approval. An old approval flag in input grants no authority. No endpoint in this repository sends, publishes, spends or approves. The human acts from the exact reviewed destination, using their existing approved tools. The source owner records observed delivery and reply outcomes for the next run.

## Recovery

Use `node src/cli.mjs status --run-id RUN_ID --out runtime/live` to see pending, uncertain or delivered and the durable attempt count. Re-run deliver with the same run ID to reconcile. It always GETs the stored digest before any new POST. If an earlier POST persisted but its response was lost, reconciliation acknowledges the existing write and consumes no further POST.

An absent authoritative readback allows a bounded idempotent retry once any existing 120-second reservation has expired. An unavailable or mismatched readback does not. Three attempts survive process restarts; repeated invocations never renew that budget. Investigate exhausted delivery with the Control Center owner rather than deleting the journal or changing the run clock to bypass it. Concurrency uses atomic local reservations fenced by their durable attempt generation, plus server idempotency. A stale resumed process cannot clear a newer reservation. The consumer must enforce uniqueness on run_id and reject digest conflicts transactionally.

Restore an older producer through normal Git review if code fails. Reproduce private reports from their original source, policy, observed_at and corpus digest. Retain source revisions with the source owner. Preserve uncertain outbox rows until authoritative reconciliation. Never delete business records as a recovery technique.

## Operating cadence and useful work

The daily run is Control Center's dispatch (below). No other schedule is enabled: CI's `fold` job (below, "Closeout notes") runs on a push to main and after each merge, never on a clock. The corpus's five London-time moments are suggested work stages, not five required full runs. Keep one active material acquisition experiment, maximum five new approval/work items per run, one human-reviewed follow-up and zero paid media.

Review activation and mature return by source before reach. Work through the minimum-sample tripwires; do not rewrite strategy from tiny denominators. Review honest coverage and high failure methods before adding distribution. Only consented aggregate benchmark evidence can become a public draft, and publication remains a separate approved action.

A production agent flag must be supported by actual deployment evidence retained in the source owner. Sepolia amounts are testnet volume, never revenue. Convert settled amounts to USD using source-owned dated rates before export, remove failed settlement, and reconcile signup revenue including refunds. The engine does not call Stripe or a wallet.

## The Control Center loop

Control Center sends a `cc-growth-directive` repository dispatch at about 05:10 UTC each day, and Krish's instruction (protocol 1.20.0) can send another the same day, with the instruction's id in its payload beside the directive id and the engine id (`operate.yml` passes only the two ids; the instruction itself is read from the directive). While Control Center holds the engine it sends no dispatch at all. `workflow_dispatch` runs the same job by hand. `.github/workflows/operate.yml` checks out the code with read-only permissions, runs `npm run check`, then `node src/cli.mjs operate`. One job runs at a time, for at most 15 minutes, and nothing from `runtime/` is uploaded. The order below is `src/operate.mjs`.

| Step | Request | What the engine does |
|---|---|---|
| 1 | `POST attempts` | Journals `started` with its attempt and run id, before reading any source. Without a journaled start, nothing else runs |
| 2 | `GET directive` | Pulls the next action, objectives and recent decisions; from protocol 1.13.0 the buyer and legibility.io's readings; from 1.16.0 the prepaid credits; from 1.20.0 Krish's instruction (`krish_instruction`, read by `readInstruction`) and `features`, which says whether the engine's state is served. If it cannot be read, the run continues inside the walls and holds `directive_unavailable` |
| 3 | `GET capabilities` | Reads which features Control Center serves and whether it holds the engine (`activation`). With `features.icp` it takes the directive's buyer (`readIcp`); with `features.credits` it reads this engine's share of the credits (`readCredits`) and spends none; it records whether the research desk is open (`research`), and asks it nothing before Phase 2. With `features.engine_state` here and in the directive (`servesEngineState`), the report carries the engine's state and its acks of his instruction (contracts/README.md) |
| 4 | Conditional `GET directive` and `GET capabilities`, then one app export GET | Skip when supplied a snapshot. Add `fields=attribution` only after fresh release checks. Otherwise request the base measurement. A refused export holds with its code. |
| 5 | none | A served buyer replaces the snapshot's (`applyIcp`) |
| 6 | `GET capabilities`, `GET prior-outreach?contacts=` | Check both switches and the feature before each batch of up to 50 linked contacts, at most four batches. Stop on a hold, a rejected bearer or a rate limit. A hold discards any earlier copies. |
| 7 | `GET capabilities` | Only when a prepared invitation could be a version 2 email action: asks whether the Draft press is served (`features.draft_press` at 1.12.0) |
| 8 | `GET capabilities`, `GET reports/<run_id>`, conditional `GET directive`, `GET capabilities`, `POST reports`, `GET reports/<run_id>` | Confirm identity, version and permission. Reconcile by digest. For a new POST, check the current directive unless this is the single held measurement, then confirm permission again before reserving. Post once with `Idempotency-Key` and read back. |
| 9 | `GET decisions?since=` | Counts approvals whose `payload_sha256` equals a payload from this run. It never acts on them |
| 10 | `POST attempts` | Closes the attempt: `succeeded`, `failed` with a lower_snake code, or `unknown` when a response was lost |

**What he already decided (`src/lib/earlier.mjs`, between steps 7 and 8).** Before a report goes, the engine asks Control Center what Krish already decided about each question in it that needs him, by its title (`POST earlier`, only where the capabilities say `features.earlier_answers: true`). The answer is codes, dates and this engine's own proposal ids, never his words. A strategy question goes unasked only when his newest answer to the same title was No ("not now" does not count) or when the same title is already waiting for him under another id. A send, a post, a spend, a go-live and a check-in always go, because the title is not the whole of what he would be approving; a close match is counted and never decides anything. One activity line says what was left out by id and date, and how many could not be checked: a failed read sends every question as before and is never taken as "nothing found". An earlier answer is never a permission.

The loop uses `/api/growth/engines/legibility/` on `CONTROL_CENTER_URL` for engine requests, including the permission checks in step 4. The app export goes to its own pinned origin. The run and attempt share `legibility:<UTC date>:operate:gh<run>.<attempt>`. A rerun creates a new ID. On a report conflict (409), reconcile the digest before any further action. A Control Center 401 stops that operation. If it occurs at step 10, preserve any matched receipt and follow [attempt recovery](#attempt-recovery). Keep all private evidence out of public Actions logs.

### What the hold permits

Only Krish can release this engine. Control Center sends no wake while it holds the engine. He released it in Control Center on 30 December 2026 and in `config/activation.json` on 1 January 2027. A local hold does not withdraw older asks already in Control Center. Those wait for expiry or a decision. A Control Center hold hides them.

| Observed state | What an authorised run may do |
|---|---|
| Both switches explicitly `active`, readable directive without the held rule | Continue through the usual checks. Consent, suppression, approval, source review and every other gate still apply. |
| Local flag missing, unreadable or anything except `active`, Control Center explicitly held, or a held directive | Measure inside the walls. Drop any prior contact records supplied by the snapshot. Skip new contact reads and proposals. The only report allowed while held has one `engine_held` hold, no proposals, no events and no credits spent. |
| Directive unavailable or activation unconfirmed | Keep the cycle held. Name `activation_unconfirmed` among the readiness gaps. A later recovery can allow that held report through. Only a new run can prepare proposals. |
| Receiver still missing activation, paused, inactive or returning an unknown state at delivery | Stop before the report POST. Preserve the local row. A closed attempt alone does not prove delivery. |

The hold lists the gaps that would otherwise have been separate holds, including `campaign_clock_not_activated` while the campaign clock is off. A hand `run` reads only the local flag. A hand `deliver` uses the same two checks as the runner, even for an older row. Local insight checks cannot clear the remote switch. The humour guard and model-backed divergence commands check the current directive, feature and both switches. A held or unavailable directive stops the call.

### Recovery without a duplicate

1. Check `phase`, `error_code`, `journal` and `report.readback`. A proposal count describes the prepared row. Only `readback: matched` proves the receiver held the same digest. A stop during reconciliation can leave a prepared row with `delivery: stopped_before_post`. That label applies only to this invocation. A lost response after a POST stays uncertain. If the local error write also failed, `delivery: reconcile_outbox` means the lease may still be open. Confirm the stored digest before doing anything else. If permission changes during preparation, the private report drops previously copied contact history.
2. Keep the same private outbox, run ID and digest. While held, leave actionable rows alone. If the receiver is unavailable, wait for its owner to restore a confirmed state. Never release a hold to clear an error.
3. In an authorised runner with the original journal, use the same `deliver` command under **Cycle**. A matching remote digest closes the row without another POST. A conflict or unavailable readback stops delivery. Only confirmed absence permits another reservation, after the 120-second lease expires. The three-attempt limit survives restarts. An ephemeral runner without that outbox must reconcile with the receiver owner before any retry.
4. Prove the switch locally with `node --test tests/hold.test.mjs tests/prior-outreach.test.mjs tests/transport.test.mjs`. These tests use synthetic data and loopback receivers. They do not wake the engine.

### Attempt recovery

Read the [attempt protocol](control-center/ENGINE-PROTOCOL.md#the-attempt) separately from the report receipt. The attempt records what the runner did. The stored report digest proves delivery. Neither proves that a builder used the product.

| Summary | What to do |
|---|---|
| `not_started` | The receiver did not confirm the exact start. The runner stopped before the directive or source read. Check `error_code` and the stored attempt ID with the Control Center owner. A lost response leaves the remote state uncertain. |
| `unclosed` | Check `journal_error` and the original attempt in Growth > Engines. A run with `report.readback` equal to `matched` already has a verified delivery. Keep that receipt. Do not rerun the workflow or resubmit the report to repair the attempt. |
| `closed` | Both journal writes were confirmed. Read `status`, `phase`, `error_code` and the report receipt separately. A confirmed terminal failure still needs investigation. |

The CLI succeeds only for a successful run with a closed journal. The client compares every attempt field, including exact times, independent of JSON property order. An uncertain first POST or an initial 409 prompts a GET. An exact match ends reconciliation. A different terminal record, a 409 without a match, a malformed or unavailable readback, and a rate limit all stop further writes. A permanent refusal stops immediately.

Only a 404 on that GET confirms absence. A terminal write may also complete the exact original `started` record. In either case, after an uncertain first write, the client permits one more identical POST at most. That second POST ends reconciliation even if its response is unclear. The start and finish each have this bound per invocation. Report delivery has its own three-reservation limit and 120-second lease. Do not reset either budget by changing the ID or the outbox.

Both declared and streamed Control Center bodies are capped at 20 MiB. A broken stream returns a fixed code. Inspect only the ID, code and digest in public logs. Never copy an error body into a public issue.

### Environment

Every value is read at run time and never printed or written. `.env.example` lists the names for a local run.

| Name | Kind | Default | Read by |
|---|---|---|---|
| `CONTROL_CENTER_ENGINE_TOKEN` | Actions secret | none: `operate` and `deliver` stop with `control_center_engine_token_missing` before any request | `src/cli.mjs` (`credentials`); `operate.yml` also passes it as the export bearer until `LEGIBILITY_EXPORT_TOKEN` exists (FAILURES F44) |
| `CONTROL_CENTER_URL` | Actions variable | `https://controlcenter.krishraja.com`, the only origin `src/transport.mjs` calls | `src/cli.mjs`, `src/transport.mjs` |
| `LEGIBILITY_EXPORT_TOKEN` | Actions secret, optional | in `operate.yml`, `CONTROL_CENTER_ENGINE_TOKEN`; elsewhere unset | `src/lib/export-client.mjs` (`exportFromEnv`) |
| `LEGIBILITY_EXPORT_URL` | Actions variable, optional | in `operate.yml`, `https://legibility.io/api/internal/growth/export`; elsewhere unset | `src/lib/export-client.mjs` (`exportFromEnv`), pinned to `https://legibility.io` |
| `CC_DIRECTIVE_ID`, `CC_ENGINE_ID` | from the dispatch payload, set by `operate.yml` | absent on a hand run | `src/cli.mjs` (`dispatch`), checked as untrusted input |
| `GITHUB_RUN_ID`, `GITHUB_RUN_ATTEMPT`, `GITHUB_SHA` | set by Actions | a random local invocation id and `unversioned-local` | `src/cli.mjs` (`dispatch`), for the run id and the held report's revision |
| `LEGIBILITY_API_KEY` | unused | none | nothing runs on it; `doctor` only says whether it is set |
| `ANTHROPIC_API_KEY` | Actions secret, Phase 2 | not added yet | nothing yet: Phase 2's drafting step (ENGINE-ARCHITECTURE.md, decision 18) |

With neither export variable set, the run is unchanged and its summary names `attribution_export_missing`; with one set alone it holds as `attribution_export_incomplete`.

### Checking a future export

Rehearse with `npm run verify:cohort`. The [two-week fixture](TRUSTED-RETURN.md#read-the-fixture) uses fictional evidence held separately from the export. Keep it offline. It documents how to preserve a prior receipt on outage and the [stops and review](TRUSTED-RETURN.md#stops-and-review) for any future comparison.

Compare the requested UTC interval `[start, end)` with the response. An authorised run using the configured export makes at most one GET to the app. A 400 or 413 ends that read. Keep the interval and failure code, preserve the last verified receipt at its original date and leave this observation missing. A later authorised cycle has its own clock. Never shorten the window, retry by hand or request private fields to fill the gap.

For an accepted body compare both declared meter totals with the row count and the number of distinct read IDs. Mismatches leave read metrics unknown. Equal counts cannot reveal a meter lost before storage. A shifted interval, conflicting success evidence, malformed touch or key shared across canonical accounts yields `export_contract_refused`. Check the [worked example](handoff/APP-PHASE-1.md#the-body) offline with `node --test tests/export-client.test.mjs`.

Use [the table of units](../contracts/README.md#one-week-different-units) before comparing builder and key counts. Review the optional fields only in the private source system. The private channel table can still contain source labels. Record only the coverage state and counts without identifiers. No business decision follows from a synthetic pass.

### What a dispatch measures today (checked 23 December 2026)

**Freshness.** The last live measurement covers a previous ISO week. Treat the current engine reading as unknown. Repository checks, the offline cohort and the app's own scheduled reader cannot refresh it. Keep the observation time with every value.

**One held run since 29 October.** Krish held the engine in Control Center on 29 October (Ruling, Krish, 2026-10-29), and Control Center sends no dispatch while it holds it, so Actions run 40821897430, the daily dispatch at 05:10 UTC that morning, before the hold, is the last dispatched run. On 14 November the job was started by hand once (Actions run 43586077870) to prove the held path live: Control Center stored its report at 10:39 UTC, `live`, `held`, schema 1.20.0, no proposal and exactly one hold, `engine_held` (read back from `growth_engine_reports`). The [run history](https://github.com/krishanraja/growth-legibility/actions/workflows/operate.yml) shows no later run as of 23 December. The next dispatched run happens only after Krish releases the engine.

The 29 October dispatch, like the two on 28 October (Actions runs 40607512910 and 40636474031), read the app's export (A4, legibility PR 47; `export.state: read`) and Legibility's buyer from Control Center's 1.13.0 directive (`icp.state: approved`; control-center PR 588). Its report is `degraded`, not `held`: `weekly_builders` was measured (0 in the ISO week of 26 October) and travels both as an activity line and as an objective, because Control Center's objectives migration `20261112150000` is applied in production and the directive lists it. It came before protocols 1.16.0 and 1.20.0 reached this engine, so its summary has no `activation`, `credits` or `instruction`, and its report no engine state. What the report still lacks, and what clears each:

| In the report | Why | What clears it |
|---|---|---|
| Hold `candidate_coverage_unknown` | The export owns no candidates: `composeSnapshot` leaves them empty with coverage false, and prepare holds every prospect while it is false | A candidate source: Phase 2's research step in the runner, or a `--snapshot` file prepared by hand (Wave 0) |
| Hold `opportunity_coverage_unknown` | The export owns no distribution inventory | An opportunity source (directories and partners, Phase 5) |
| Objectives `activated`, `returning`, `net` `missing` | The campaign clock in `config/policy.json` is not activated, so there is no campaign window to count in | Krish's ruling on the campaign clock (GET-GOING step 4) |
| Objective `conversations_held` `missing` (`calendar_read_missing`) | No read of Krish's calendar exists | Control Center's read-only calendar read (Phase 1 asks) |

An invitation also needs verified candidate coverage. With both switches open, a missing export and no local snapshot leave the objectives unknown. The report identifies the missing snapshot, the export error and any buyer gap. While held, the one `engine_held` hold collects the readiness gaps, subject to [delivery checks](#what-the-hold-permits). The campaign objectives require a separately activated clock. Keep the [next-week comparison](TRUSTED-RETURN.md) separate from the mature seven-day returning cohort.

### Before Krish releases the engine

Held, a run proposes nothing, so these wait for the release; each is checked before it, never left to the first live run (fleet audit, 14 November 2026).

- **The protocol copy is whole, and each run checks it is the one served.** `docs/control-center/` is Control Center's bundle, copied whole from `docs/app/growth/protocol-bundle/` on its `main` and never edited, last on 26 December from `3bb3fcf`. Its version is in `docs/control-center/bundle.json` and is not repeated here, because Control Center can move on within the hour. Each run's `protocol_copy` line says whether Control Center serves a different one. When it does, copy the directory again.
- **AEO's win kits reach Krish.** Since 1.26.0 AEO-Engine leaves its win kits to each venture's own engine, and proposes none of its own. Control Center serves none while the engine is held. `src/ai-answers.mjs` counts the kits and cited pages waiting and says so on every run. Since 26 December 2026 `src/lib/answer-kits.mjs` also brings him the best kit he has not answered, one at a time, as a `strategy` proposal. It proposes none while the engine is held, and this has not yet run against a live kit.
- **The approval loop is built and proposes a plan on the first released run** (`src/lib/autonomy.mjs`). One question is Krish's to answer before then: his ruling of 24 December 2026, in Control Center's portfolio, says Legibility is "autonomous and opportunistic only". If that means this engine should bring him no plan of its own, set it to handcrafted in Control Center when releasing it. It then prepares single invitations as before, with no plan and no check-in.
- **The source review is done again.** Done 26 December 2026. The next is due by 18 January 2027, a week before the lock on 25 January ([SOURCE-REGISTER.md](SOURCE-REGISTER.md); GET-GOING, Phase 1E).
- **The scheduled tasks are re-enabled, never created again** ([CREDITS-SESSION.md](CREDITS-SESSION.md)).

### Reading the run summary

`operate` prints one JSON summary. Each field below appears only when its step ran.

| Field | Values | Meaning |
|---|---|---|
| `status`, `phase`, `error_code` | `succeeded`, `failed`, `unknown`; the step reached; a code or null | The attempt's terminal record. A business hold is not an error, so a held run still `succeeded` |
| `journal`, `journal_error` | `closed`, `unclosed`, `not_started`, plus a code for an unconfirmed finish | Whether both records were confirmed. Follow [attempt recovery](#attempt-recovery). |
| `reading` | `state` is `current`, `stale` or `unknown`; `days` or null | How old the North Star number is. Over 7 days, or undated, and not measured by this run: the report says so first |
| `directive` | `directive_id`, `has_next_action` | Only the expected dated ID and a boolean. Consumers of the old `directive.next_action` field must use `has_next_action` for presence and Control Center for the private reference. |
| `icp` | `state`: `not_served`, `unread`, `refused`, `approved`, `missing`, `unavailable`; `reason`; `revision` | Buyer status and a recognised SHA-256 revision only. Other revision strings stay private |
| `research` | `state`: `served`, `not_served`, `unavailable`; `kinds`; `per_day` | Whether the research desk is open to this engine. Recorded only |
| `export` | `state`: `read`, `held`, `absent`; `reason` | The app export. Absent when no `--snapshot` was given and neither export variable is set |
| `attribution` | `not_requested`, `not_returned`, `empty`, `read` | Only after an export read. Reports whether the optional shape was supplied. Key completeness is a separate scorecard check. |
| `prior_outreach` | `state`: `read`, `partial`, `unavailable`, `unlinked`, `not_needed`; counts | The Mindmake records read (contracts/README.md) |
| `activation` | `state`: `held`, `active`; `by`: `krish_local`, `control_center`; `local`; `control_center` | Who holds the engine this run (`src/lib/hold.mjs`). Held, the report carries only the `engine_held` hold and no proposal |
| `protocol_copy` | one line: `current`, `differs` or `unknown`, with the versions | Whether `docs/control-center/` is the protocol bundle Control Center serves (`src/lib/protocol-bundle.mjs`). Said, never a hold |
| `ai_answers` | lines | Valid dates and counts from the Legibility standing. Win kits and cited pages are counts only when detail is served. |
| `library` | `scanned`, `unknown` or `not_served` | Require the declared root, valid observation time and complete folder and file lists. Missing coverage stays unknown. Only aggregate counts, a date and fixed reason codes can appear. |
| `credits` | `state`: `ok`, `not_served`, `unread`, `refused`, `unavailable`; `reason`; `pools`; `spent` | This engine's share of the prepaid credits from the directive (`readCredits`, protocol 1.16.0). The runner spends none, so `spent` is always 0 (docs/CREDITS-SESSION.md) |
| `autonomy` | `state`: `not_served`, `unread`, `none`, `open`, `paused`, `stopped`, `changed`; `reason`; counts of `plan`, `go_live`, `check_in`, `live`, `answered` | The approval loop (`src/lib/autonomy.mjs`). `not_served` while the engine is held, handcrafted or not offered the steps. `live` counts invitations he approved that are not drafted yet |
| `answer_kits` | `state`: `not_served`, `none`, `decisions_unread`, `all_answered`, `report_full`, `proposed`; counts | AEO-Engine's win kits, one ask at a time (`src/lib/answer-kits.mjs`). A kit's words never appear here |
| `market_watch` | `state`: `held`, `nothing_listed`, `read`; counts | The watch on listed public pages (`src/lib/market-watch.mjs`). Counts only, no name or address. On Actions every reading is a first one, because the runner keeps no spool |
| `candidates` | `state`: `absent`, `not_needed`, `unavailable`, `read`, `refused`; `reason`, `people`, `refused` | The source of people (`src/lib/candidate-source.mjs`). None is attached, so it reads `absent`. Counts and codes only, never a person |
| `forecast` | `state`: `measured`, `unknown`, `held`, `not_served`; `reaches`: `yes`, `no`, `unknown` | Whether the present way of working reaches this week's step (`src/lib/forecast.mjs`). Held, the longer reading it needs is never asked for |
| `outcomes` | `state`: `read`, `not_served`, `unavailable`; `reason`; counts of `drafts`, `sent`, `replied`, `booked`, `held`, each null when Control Center did not read it whole | What happened after each draft (`src/lib/outcomes.mjs`). Read only while nothing holds the engine. `unavailable` holds everyone already written to |
| `draft_press` | `state`: `served`, `not_served`, `unavailable`, `not_needed`; `actions` | Whether invitations went as version 2 email actions (contracts/README.md) |
| `instruction` | `state`: `present`, `none`, `unread`, `refused`, `not_served`; `id`; `words_sha256`; `acks` | Krish's instruction from the directive (protocol 1.20.0), by id and SHA-256 digest only: his words are never printed, because this repository's Actions logs are public. `acks` lists the states this run reported (`received`, `blocked`) |
| `report` | `status`, `mode`, `schema_version`, `payload_sha256`, objectives with availability, proposal count, hold codes, `engine_state` (whether 1.20.0 is served and how many priorities, obsessions, next steps and acks travelled), `readback`, `replayed` | The envelope sent and its matched readback |
| `decisions` | `approved_exact`, `approved_changed`, `approved_elsewhere`, `declined`, `done` | Krish's decisions of the last seven days against this run's proposals |

### Optional standing and requests

AEO requires an explicit `features.ai_answers` capability at 1.22.0 or later. Detail requires 1.26.0 and the detail flag. A refusal or a different product takes precedence. A missing standing leaves the request unknown. Only explicit absence of an existing request allows consideration of a new one. The current question file is empty. A future configured request needs both switches active, a current permitting directive and a fresh capability check. One request at most in that cycle. Read the next authoritative standing before any further decision. Never infer success from an unreadable response. The library requires 1.35.0 and its own capability.

### When a run fails

| Code | Where | What to do |
|---|---|---|
| `output_must_be_private_runtime` | local storage | Stop. Verify the ignored path, ownership, access and any links with the storage owner. Preserve the original journal and prior receipt. Never redirect to a public path. |
| `corpus_source_invalid`, `corpus_integrity_failed`, `corpus_primary_unlisted`, `corpus_duplicate_source` | reference verification | Compare the primary entry, every registered source, dates, byte counts and digests with the reviewed originals. Restore the verified bytes. Never refresh a digest to silence a mismatch. |
| `control_center_engine_token_missing` | before any request | The Actions secret is not set. Control Center issues the token (its issue-engine-token script) and Krish stores it as `CONTROL_CENTER_ENGINE_TOKEN` |
| `receiver_unauthorized` | any Control Center request | Control Center refused the bearer. A refusal at close leaves `journal: unclosed` even if `status` is `succeeded`. Have the owner verify the configuration privately. Never replay a matched report. |
| `engine_held_proposals_refused` | delivery | One switch or the current directive blocked the row. Keep the outbox intact. Wait for explicit release. |
| `receiver_activation_unconfirmed`, `directive_unavailable`, `directive_invalid` | delivery | The receiver did not confirm the state needed for this row. Check the receiver before any retry. |
| `receiver_contract_mismatch` | `GET capabilities` | The receiver does not take the report's version, or names another engine or product. Compare its capabilities with `SERVED` and `receiverTakes` in `src/guards/wire.mjs` (FAILURES F19) |
| `receiver_not_ready`, `receiver_rate_limited` | Capabilities, attempts, prior history or report | Stop the affected operation. Respect the receiver's retry interval and existing cadence. A 429 never triggers an immediate retry. |
| `receiver_report_refused`, `receiver_identity_refused`, `receiver_report_too_large`, `receiver_rejected_report` | `POST reports` | Control Center refused the report (400, 403, 413 or another status). Validate the envelope against `docs/control-center/engine-report.schema.json` and the stand-in before the next run |
| `receiver_transport_uncertain` | request or response stream | Check the phase. An interrupted preflight can stop before a POST. After a possible report write, reconcile the stored digest with the original outbox. For an attempt follow the journal steps above. |
| `receiver_response_too_large`, `receiver_non_json` | response body | The declared or received bytes exceeded 20 MiB or the content was invalid UTF-8 or JSON. Check the receiver contract privately. |
| `receiver_readback_mismatch`, `receiver_did_not_persist`, `receiver_ack_mismatch`, `receiver_report_conflict` | delivery | The stored report is not this one. Investigate with Control Center's owner; never delete the journal or change the run clock |
| `receiver_engine_inactive` | `POST reports` | Control Center has this engine switched off (409 `engine_inactive`). Krish switches it on in Growth > Engines |
| `outbox_attempt_budget_or_reconciliation_required` | `deliver` | A reservation can still be open or the three reservations can be spent. Preserve the outbox and reconcile with the receiver owner. |
| `decisions_unavailable`, `decisions_invalid` | `GET decisions` | The report was delivered; only the decision tally failed. The next run reads decisions again |
| `attempt_rejected`, `attempt_conflict`, `attempt_unconfirmed` | `POST attempts` | The receiver refused the attempt, returned a different record or exhausted the bounded confirmation path. Check the original attempt with the receiver owner. |
| `attempt_readback_unavailable`, `attempt_readback_invalid` | `GET attempts` | The read failed or returned a malformed or foreign record. Stop. There is no evidence of absence. |
| `dispatch_engine_mismatch`, `dispatch_directive_invalid` | before any request | The dispatch payload named another engine or a malformed directive id. Nothing ran |
| `synthetic_snapshot_refused`, `synthetic_export_refused` | capture | A synthetic input was aimed at the live origin (FAILURES F4). Nothing was sent |

An app refusal sets `export.state` to `held` with a reason. A held engine lists that reason inside its single `engine_held` hold. A successful attempt can still lack a measurement. Check `status`, `report.readback` and `journal` separately using [attempt recovery](#attempt-recovery).

| Hold | What to do |
|---|---|
| `export_unauthorized` | The app returned 401 or 403. The owner checks the authorised route and secret configuration privately. Never copy or rotate a credential as a retry. |
| `export_timeout`, `export_unavailable`, `export_transport_failed` | The 20-second limit elapsed, the app returned an error or the connection failed. Preserve the gap and check service health with the owner. |
| `export_contract_refused`, `export_shape_refused`, `export_version_unsupported`, `export_not_live` | The export broke the snapshot contract (its label is in the hold). The app's export must match contracts/README.md, "The app export" |
| `export_clock_ahead` | The export was stamped more than five minutes ahead of the runner |
| `export_window_too_large` | HTTP 413. The app caps each section at 100,000 rows and the response at 20 MiB. Refer the original interval to the app owner. |
| `export_response_too_large` | The declared or streamed body exceeded 20 MiB on the client. Stop without reading a partial body as a result. |
| `export_window_refused`, `export_window_invalid` | For HTTP 400 check UTC boundaries, the 92-day limit and requested fields. A locally invalid interval stops before the GET. |
| `export_redirect_refused`, `export_non_json` | Check the pinned route and JSON response with the owner. Never follow a redirect or log the response body. |
| `export_origin_not_approved`, `export_url_invalid`, `export_credential_missing` | `LEGIBILITY_EXPORT_URL` is off the pinned origin or not a plain route, or the token is empty. Nothing was called |
| `attribution_export_incomplete` | Only one of the two export variables is set |

### Mapping

| Producer output | Protocol envelope |
|---|---|
| Campaign target metrics | `activated` from first trusted reads, `returning` from `seven_day_returning` and `net` from qualified enrolments. The [mature rate](../contracts/README.md#one-week-different-units) has its own denominator. |
| The North Star number, `weekly_builders` | The activity line requires a snapshot. A registered objective spans Monday 00:00 UTC to the observation cutoff. With no snapshot the objective stays missing and no weekly activity line appears. |
| `conversations_held` | An objective only when the directive lists it, `missing` with `calendar_read_missing` until a calendar read exists |
| The directive, legibility.io's readings | One activity line naming the directive; one on legibility.io's sessions when the directive carries `web_analytics`, counts only |
| Other scorecard lines | `activity[]` in plain words, with no names or private URLs |
| `pending_human` approval packet | Proposal with `wall: send`, `exact_payload` from `exact_text`, `payload_sha256` from `text_sha256`, `expires_at` kept; the id binds the prospect and channel. When the Draft press is served (1.12.0), an email invitation with a contact id and a Mindmake record travels instead as a version 2 email action, with `subject_ref` and `source_revision` (contracts/README.md) |
| `work_required` task, recommended constraint | Proposal with `wall: none` (activating the campaign clock is `wall: strategy`, a ruling for Krish) |
| `opportunities[]` | One activity line; the uncovered ones already arrive as work proposals |
| `holds[]` | `holds[]`, one per code, with the engine's own next step as the detail |

## When a green pull request does not merge

A pull request can stay open after all its checks pass, as pull request 92 did for about 40 minutes on 26 December 2026. A push to a branch with an open pull request starts two runs of the checks, `push` and `pull_request`, and `.github/workflows/auto-merge.yml` acts only when the `pull_request` run ends. If that run ends first, it stands down until the other is green, and the end of the other starts no merge. To spot it: every check is green, there is no `keep` label or conflict, and the log of the last Auto-merge run that was not skipped says `other Verify growth producer run(s) ... are not green yet`. Nothing is broken while it waits. Krish can merge it by hand, or the next push to the branch starts the checks again. The workflow stays as it is until Krish decides, because a fix changes what may merge by itself.

## Closeout notes

A session that changes this repository closes out with a note, `now-notes/YYYY-MM-DD-<slug>.md` (`Status:`, optionally `Changed:`, `Next:` and one dated North Star check line), never an edit to NOW.md, so two pull requests never conflict over it (Ruling, Krish, 2026-10-28; ai-harness `docs/steward/SCHEMA.md`, "Closeout notes"). When a note reaches main, the `fold` job in `.github/workflows/ci.yml` (on a push to main, and after each merge, when `auto-merge.yml` starts ci.yml on main by `workflow_dispatch`, because a merge made with the Actions token starts no push workflow) runs ai-harness's own closeout hook (`.claude/hooks/harness-closeout.mjs --fold`, read from ai-harness main at run time) and pushes one `docs(closeout)` commit: the status goes on top of "Where it is right now", `Changed` on top of "What changed recently", the next action replaces the `- Next (YYYY-MM-DD):` line and the check line replaces the old one under "What is next and what is waiting on Krish", `as_of` moves forward, and the note is deleted. NOW.md matters beyond this repository: Control Center shows its "Where it is right now" as this engine's state of play on every place, and its "What is next" when a report carries no `next_steps`.
