# Producer contract 1.0.0

The executable boundary is src/guards/wire.mjs. fixtures/snapshot.json is a complete synthetic input.
The executable validator and frozen synthetic example describe the cross-repository wire shape; both repositories must use this release's version and fixtures. manifest.json pins the artifacts by SHA-256. The consumer must import or vendor this exact validator, rather than silently defining a different shape.
Missing coverage is not an empty population. Complete=true asserts pagination, window and source reconciliation by the authenticated exporter.
Never populate a snapshot from browser analytics alone. Product reads must come from server metering; verification and keys from auth; billing from settled provider records; suppression from the private people owner.
Account IDs are opaque. canonical_id is a source-owned alias, never a guessed match. Production agent flags require reviewed deployment evidence retained by the source owner.
Approved ICP objects bind product_slug=legibility and source=control-center:product_icp, with a nonempty buyer_definition, revision and reviewed_at. These are provenance assertions supplied by the authenticated source exporter; a local file alone is not proof of canonical approval.
All timestamps are explicit UTC (Z) with real calendar instants; windows are half-open [start,end). Returns have a separate mature seven-day cohort. Campaign activation is explicit, never inferred from this repository's creation date. Campaign cohorts are bounded to exactly 30 days, while weekly usage remains a trailing-seven-day measure.

Reports are private. Only publicSummary() is designed for presentation outside the private consumer; aggregate publication still needs approval.
payload_sha256 hashes canonical sorted JSON excluding that field. The private run ID binds the normalized source, policy, clock, corpus revision and scorecard revision. A hand simulation keeps its own report for each calculation revision. Live hand delivery keeps the original observation key, so a changed calculation cannot reset a delivery budget. An `operate` delivery keeps its invocation ID.
Idempotent delivery uses the same immutable report. A changed clock produces a new observation/run, never a second copy of the same frozen report.

What travels to Control Center is the protocol 1.0.0 envelope, raised only for a field it carries: 1.12.0 for a version 2 email action when Control Center serves the Draft press, 1.16.0 for prepaid credits the run spent, and 1.20.0 for the engine's state and its acks of Krish's instruction when the directive serves them, each below (docs/control-center/engine-report.schema.json), built by engineReport() in src/orchestrator.mjs and checked by validateEngineReport() in src/guards/wire.mjs. contracts/example-engine-report.json is the frozen envelope for the synthetic fixture; npm run check rebuilds both examples and fails on drift. The private report above never leaves the runtime spool. Existing growth/packs and attribution routes are incompatible.

## Additions within producer contract 1.0.0 (27 October 2026)

**`candidates[].contact.prior_mindmake`** (optional). Control Center's Mindmake record for the person, under Krish's ruling of 27 October 2026 that, to someone he already reached for Mindmake, Legibility is positioned as a partner product. Its one source is Control Center's prior-outreach reader, and the exporter (or a session preparing items by hand) copies the reader's answer unchanged. The reader exists (control-center PR 581, protocol 1.11.0), and `operate` copies its answer itself (below); an item with no record holds as `mindmake_history_unknown`. This repository never derives it, and never matches a person by name, company or a guessed address.

When present it is a closed object of exactly five keys, with no names, addresses, message words or figures:

- `state`: `none`, `unknown`, `open`, `client`, `drafted`, `sent`, `replied` or `met`.
- `by`: null, `krish` (Krish's own Mindmake note or conversation) or `other` (a Mindmake note sent for him). Visibility notes (podcast pitches, guest invites, press, the visibility notes a colleague sends for him) are not reaching out for Mindmake (Ruling, Krish, 2026-10-27): someone touched only by those reads `none`.
- `state_at` and `last_touch_at`: null or a UTC instant at or before `captured_at`.
- `record_url`: null or an https link to the person's Control Center record, with no credentials, at most 2000 characters.

| state | by | state_at | last_touch_at | record_url |
|---|---|---|---|---|
| unknown | null | null | null | null |
| none | null | null | null | https |
| open, client | null | null or UTC | null or UTC | https |
| drafted | null | UTC | UTC, at or after state_at | https |
| sent, replied | krish or other | UTC | UTC, at or after state_at | https |
| met | krish | UTC | UTC, at or after state_at | https |

**Unknown is not none.** An absent field means unknown and holds the candidate (`mindmake_history_unknown`), and so does `state: "unknown"`. Null is refused at the wire, so a failed join can never read as none. `none` means Control Center read every source completely and found no Mindmake touch for that contact.

The wire refuses a broken record before the capture digest, and the whole snapshot with it: `invalid_contract:unknown_fields_candidate_prior_mindmake` (null, an array, a non-object or an extra key), `invalid_contract:candidate_prior_mindmake_shape` (a missing key, a combination outside the table, a date after capture, or a last touch before `state_at`), `invalid_contract:candidate_prior_mindmake_state` and `invalid_contract:candidate_prior_mindmake_record`. Prepare re-checks the record, holds `open` (`mindmake_thread_open`), `client` (`mindmake_client`) and a touch under 14 days old (`mindmake_touch_too_recent`), and binds all five keys into each approval packet.

`contact.last_sent_at` and `followups` count this engine's own Legibility sends only. A Mindmake touch never fills them, so a first Legibility note to someone reached for Mindmake stays a direct invitation and never uses up the one follow-up.

**Release order.** This validator ships before any exporter that writes the field: a consumer still vendoring the earlier validator refuses such a snapshot as `unknown_fields_candidate_contact`. No exporter writes the field: the app's export owns no candidates, and `operate` fills it from Control Center's reader. `VERSION` stays 1.0.0, because the same constant stamps the protocol envelope, which does not change. When the planned split of the protocol version from the producer version lands (docs/ENGINE-ARCHITECTURE.md, section 1), the producer contract becomes 1.1.0 and names this field. manifest.json was refrozen for `src/guards/wire.mjs`, `src/stages/prepare.mjs`, the fixture (whose candidate gained a `none` record, cited in its draft sources) and both examples. For that candidate the send proposal's exact words and `payload_sha256` are unchanged; its `why` says what Control Center records about Mindmake, and its evidence leads with the record link.

**The opening of a first note (24 December 2026).** Prepare holds a first note that gives a price before it has said what Legibility is, as `price_first_opening` (docs/FAILURES.md F18). manifest.json was refrozen for `src/stages/prepare.mjs` only. Both frozen examples are unchanged. The wire is unchanged: a hold already travels as its code and a detail.

## The app export (Phase 1B, 27 October 2026)

`src/lib/export-client.mjs` reads the app's row-level export (docs/handoff/APP-PHASE-1.md, A4) and composes the snapshot above from it, exactly as the brief's acceptance test does: the app-owned sections (`accounts`, `reads`, `events`, `settlements`) pass through unchanged, every other section is empty with its coverage false, and `icp.status` is `missing`. The composed snapshot then runs through `validateSnapshot` and the same capture and measure as any other, so every guard here still applies. The export envelope is closed too: exactly `export_version` (`1.0.0`), `mode`, `captured_at`, `app_revision`, `window`, `coverage` (`accounts`, `reads`, `events`, `settlements`), `reconciliation` (`reads_metered`, `reads_exported`) and the four row sections. The receiver compares both declared meter counts with the actual number of rows and distinct read IDs. A mismatch disables read coverage, even when both numbers agree with each other. Conflicting duplicate IDs are refused.

The client makes at most one bearer GET to `LEGIBILITY_EXPORT_URL` on `https://legibility.io`. It sends UTC `start` and `end`, requires the same half-open interval back, and refuses a read outside it. Only live JSON may come from that origin. Redirects are refused. The bounds are 20 seconds and 20 MiB. A rejected response gets no fallback request. Follow [export recovery](../docs/OPERATIONS.md#checking-a-future-export) and keep the original interval.

### Optional attribution

After both switches explicitly say active and the current directive permits it, the runner adds `fields=attribution`. Held runs keep the base request. An unsolicited field set or a partial one fails validation. If an older exporter returns the complete base shape instead, the account series is still usable and key attribution stays unknown.

| Location | Accepted information |
|---|---|
| `accounts[].attribution` | A closed object with `enrolment` and `first_key`. Each is null or a touch. A non-null first-key touch requires a recorded key creation. |
| A touch | Exactly `invitation_id`, `utm_source`, `utm_medium`, `utm_campaign`, `referrer_host`, `directory`, `client` and `touched_at`. All except the UTC timestamp are nullable. A landing may predate enrolment and be reused for a key. It cannot be later than capture. |
| Source labels | A bounded `legibility:` invitation ID, lower-case campaign tokens, a bare host and a supported directory. Only the first-key touch may have a short client label. Reject contact details, IP literals, credential patterns and full URLs. The exporter still owns privacy screening. |
| `reads[].key_id` | Null for a missing key or `key_` followed by 64 lower-case hexadecimal characters. One key can belong to only one canonical account. A session never repairs a missing key. |

The snapshot seal covers raw touches and key IDs. Those objects and IDs stay in the source. The private scorecard retains the existing channel label from `acquisition_source`, which may repeat a campaign token or host. Its channel table stays out of the public summary and Control Center envelope. A touch can suggest a source. It cannot prove consent, experiment assignment, identity or incremental lift.

### One week, different units

A trusted read requires an external API or MCP call, a product, finite confidence at least 0.70 and a nonblank calibration version. A failure reason alongside all the success fields is contradictory. Reject that snapshot for reconciliation. A billable flag alone is insufficient.

- `weekly_builders` counts distinct canonical accounts with a trusted read from Monday 00:00 UTC to the export end, exclusive. It remains the registered growth objective. A source-owned alias may merge accounts. A key or channel hint cannot.
- `weekly_trusted_keys` counts distinct linked keys on those reads, a separate product proxy. It is null if the optional fields are absent, coverage is incomplete or any eligible read lacks its key. The product owner can still count known non-null keys in its own tables. Compare only complete, like-for-like windows.
- `production_agents_weekly` counts canonical accounts flagged by the owner and active on a trusted read in the trailing seven days. It cannot count distinct deployments. Neither a false default in A4 nor the number of keys proves how many agents a builder runs.

The [campaign objective](../src/orchestrator.mjs) `returning` uses `seven_day_returning`. A qualified builder can count as soon as another API or MCP session appears more than 24 hours and up to seven days after the first trusted read, even if that later read falls below the trust threshold. The [mature rate](../src/stages/measure.mjs) divides `seven_day_mature_returning` by `seven_day_eligible` using only builders with seven full days of follow-up. The proposed [documentation comparison](../docs/TRUSTED-RETURN.md) separately needs next-week trust and matching client evidence.

The measurement change on 22 December 2026 refroze the validator, measure stage and both examples in `manifest.json`. The original input fixture, policy, source lock, campaign clock and protocol version are unchanged. See [the offline proof](../docs/VERIFICATION.md#offline-contract-checks).

## The Mindmake record, read by the runner (protocol 1.11.0, 27 October 2026)

**`candidates[].contact.contact_id`** (optional). The person's Control Center contact id: a lowercase uuid, never a name, an address, an uppercase id or null (`invalid_contract:candidate_contact_id`). It is the only key the record is read by.

`operate` reads each record from Control Center before it builds the report (`src/lib/prior-outreach.mjs`): `GET /api/growth/engines/legibility/prior-outreach?contacts=<ids>` on the engine's own bearer, only when `capabilities.features.prior_outreach` is true, in batches of at most 50 distinct ids (Control Center's `MAX_CONTACTS`) and at most 4 batches a run. Each record is copied into `contact.prior_mindmake` unchanged. In `operate` the reader is the only writer of that field: a record already in the snapshot is dropped first. The field stays absent, which prepare holds as `mindmake_history_unknown`, when:

- the candidate has no `contact_id`;
- Control Center does not serve the route, or a read fails (any status, a body that is not `{ ok: true, schema_version: 1.x, prior_outreach: {} }`, a rate limit);
- an id is missing from the answer, or past the 4-batch cap;
- the record breaks the rules in the table above (`validateMindmakeRecord`), is dated after `captured_at`, or links a record other than this person's (`record_url` must be `https://controlcenter.krishraja.com/#/people?person=<contact_id>`, or null when unknown).

A refused record leaves only that person unknown; it never refuses the snapshot. Nothing writes `none` on a failure. The run's printed summary names the outcome in counts and codes only (`prior_outreach`: `read`, `partial`, `unavailable`, `unlinked` or `not_needed`). `run` and `check:invitation` do not read Control Center: they take the record their input carries.

The approval packet now binds `contact.contact_id` beside the record. The fixture's candidate gained a synthetic `contact_id`, and its record link and draft source became the Control Center person link for that id. manifest.json was refrozen for `src/guards/wire.mjs`, `src/stages/prepare.mjs`, the fixture and both examples; the send proposal's exact words and `payload_sha256` are unchanged, and its evidence leads with the new record link.

**What feeds it.** No producer fills `contact_id` yet: the app export owns no candidates (they are empty with coverage false), so today a candidate reaches the runner only in a `--snapshot` file. The id comes from Control Center (a contact Krish already has, or one its research desk's `person_route` files), carried by the runner's research step in Phase 2.

## The Draft press: a version 2 email action (protocol 1.12.0, 27 October 2026)

Ruling (Krish, 2026-10-27): "Legibility drafts land in Krish's mindmake.co mailbox, and the press re-reads the Mindmake record first." Control Center's Clear drafts an approved invitation into his own Gmail only when it arrives as a version 2 email action (control-center PR 585, merged as `23f733b` and deployed in production; docs/control-center/ENGINE-PROTOCOL.md, "Legibility drafts in his own box"). Plain words stay a plain approval, and he copies them.

**When.** `operate` asks the capabilities only when an invitation could be one, and sends 1.12.0 only when they say `features.draft_press: true`, serve 1.12.0 or later (`schema_version`) and take a 1.12.0 report (`schema_versions`). The feature absent or false, an older version, a failed read or an unreadable template all send the invitations as plain words, byte for byte as before, in the 1.0.0 envelope unless another field the report carries raises it (1.16.0 or 1.20.0, below). Delivery checks again that the receiver takes the report's own version, and refuses `receiver_contract_mismatch` before any write. `run` and `check:invitation` never ask Control Center, so they stay 1.0.0. The run's printed summary names the outcome in counts and codes only (`draft_press`: `served`, `not_served`, `unavailable` or `not_needed`).

**The action.** Each prepared invitation (`pending_human`, before his Clear) whose candidate carries both `contact.contact_id` and `contact.prior_mindmake`, on an email channel (`email` or `manual-email`), whose approved words open with a `Subject:` line, travels as its `exact_payload`, the canonical JSON of exactly:

- `version: 2`, `channel: "email"`, `form: null`;
- `recipient_contact_id`: the candidate's `contact.contact_id`;
- `subject` and `body`: prepare's approved and linted words, split at the first line (`Subject:` and the rest), with only edge whitespace dropped, which Control Center trims anyway;
- `mailbox: "krish"`;
- `prior_mindmake`: the candidate's record, all five keys, copied unchanged from Control Center's reader.

The proposal keeps its `proposal_id` and adds `subject_ref` (`contact:<id>`, the same person) and `source_revision` (`[{ repo: "krishanraja/growth-legibility", path: "docs/OUTREACH-TEMPLATE.md", sha }]`, the file's git blob SHA computed from the checkout with LF line endings, as GitHub's contents API gives it on `main`, which is what Control Center reads again before the press). Its `channel` is `email`, and its `why` says Control Center drafts the words into his own Gmail. `payload_sha256` is the SHA-256 of the exact action, so his approval binds the recipient, the words, the box and the record; the same words and record give the same digest on every run, whatever order the record's keys arrive in. Every other proposal is unchanged.

Anything that cannot be one stays plain words: no contact id or record (those are held as `mindmake_history_unknown` before this point), a channel that is not email, no subject line, or a record link that is not the person's own. A report says 1.12.0 only when at least one action does and no later field raises it; a 1.16.0 or 1.20.0 report may carry actions too.

**The wire.** `validateActionV2` (src/guards/wire.mjs) checks each action before the report is sealed or posted: the eight keys and no other, a lowercase contact id, a one-line subject of at most 200 characters and words of at most 7,000, both without edge whitespace, `mailbox: "krish"`, and a record that passes `validateMindmakeRecord`, is `none`, `drafted`, `sent`, `replied` or `met`, and links the recipient's own record. `validateEngineEnvelope` takes 1.12.0 beside 1.0.0, and at 1.12.0 only: an action only on a prepared send whose `channel` is `email`, `subject_ref` naming its recipient, 1 to 8 `source_revision` entries with '/' paths and 40-character SHAs, and a digest equal to the action's. `subject_ref` and `source_revision` on anything else, a version 2 action at 1.0.0, and a 1.12.0 report with no action are refused.

manifest.json was refrozen for `src/guards/wire.mjs` only. Both frozen examples were rebuilt and are unchanged: they are built with no Control Center, so they are the 1.0.0 envelope. docs/control-center/engine-report.schema.json was then Control Center's schema at `efad466` (PR 585's head), since refreshed with the 1.13.0 copy below, and the stand-in (tests/standin.mjs) reads a report and presses an action as Control Center does there.

## What Control Center's directive carries (protocol 1.13.0, 27 October 2026)

On 27 October every live run held `icp_not_current_approved` though Krish had saved Legibility's buyer in Control Center's `product_icp` that day: nothing carried it here. Control Center's 1.13.0 (control-center PR 588, merged as `20b8b51` and deployed 28 Oct; its protocol commit is `20b8b51`) puts it in this engine's directive, and the run of 28 October read it as `approved` and cleared the hold (docs/OPERATIONS.md, "What a dispatch measures today"). The snapshot contract does not change: `snapshot.icp` keeps its six keys and its rules, which `validateIcp` (src/guards/wire.mjs) now applies to the snapshot and to the directive alike.

**The buyer.** When the capabilities say `features.icp: true`, `operate` reads the directive's `icp` (`readIcp`, src/lib/cc-signals.mjs): exactly `product_slug`, `source`, `buyer_definition`, `status`, `revision` and `reviewed_at`, Legibility's own row from `control-center:product_icp`, reviewed no later than the run clock, `approved` or `missing`. Anything else is refused and treated as no buyer. A served buyer replaces the snapshot's, since Control Center is the one source; one reviewed after the snapshot's capture cannot be bound to it and makes the snapshot's buyer `missing`, which holds (`applyIcp`). With no snapshot, a current approved buyer (`icpCurrent` in src/stages/prepare.mjs, prepare's own rule: approved, Legibility's own, from `product_icp`, with a revision and a review time not after the run; an approved buyer stays current until Krish changes it, Ruling, Krish, 2026-10-28) clears `icp_not_current_approved` from the held report, which then says the buyer arrived and its revision. Absent from the directive means Control Center could not read it today: unknown, which holds exactly as before. Only the state and the revision reach the printed summary, never the words.

**The objectives.** When the directive's `objectives` list `weekly_builders` and `conversations_held` (Control Center migration `20261112150000`, applied to production on 27 October, so the live directive already lists both), the envelope reports them as objectives after `activated`, `returning` and `net`: `weekly_builders` from measure, its window from Monday 00:00 UTC of the ISO week (Control Center's North Star reader checks it), and `conversations_held` null with `calendar_read_missing` until a calendar read exists. Unlisted, the three objectives are reported exactly as before. `weekly_builders` stays an activity line either way.

**The site.** When the directive carries `web_analytics` for legibility.io, one activity line says its sessions over the last 7 days on file against the 7 before, each with how many days had a reading, and the site check in its own words (`siteActivity`). Unknown is said, never zero; the measurement id is never printed.

**The research desk.** Recorded in the run summary as available, with its kinds and daily caps (`researchAvailability`); no research request is made until Phase 2 builds the research step.

manifest.json was refrozen for `src/guards/wire.mjs` (`validateIcp`) and `src/stages/prepare.mjs` (`icpCurrent`, the same rule exported). Both frozen examples were rebuilt and are unchanged: they are built with no directive. docs/control-center/ENGINE-PROTOCOL.md and engine-report.schema.json were copied again from Control Center at 1.13.0.

## Prepaid credits: credits_spent (protocol 1.16.0, 29 October 2026)

`validateEngineEnvelope` takes 1.16.0 beside 1.0.0 and 1.12.0, for one field: `credits_spent[]`, 1 to 40 entries of exactly `pool` (a pool key), `amount` (positive), `asset` (what was made in words, at most 300 characters, never an address or a link) and `objective_key` (snake case or null). A 1.16.0 report must carry it, and it travels at 1.16.0 or 1.20.0 only; a 1.16.0 report may also carry version 2 email actions. A held report never carries it: it says 1.0.0, or 1.20.0 when it carries the engine's state (below). The runner reads the directive's `credits` (`readCredits`, src/lib/cc-signals.mjs) and spends nothing, so today no report carries the field: the spending is the scheduled session's ([docs/CREDITS-SESSION.md](../docs/CREDITS-SESSION.md)), recorded in Control Center, never in a report. manifest.json was refrozen for `src/guards/wire.mjs` only; both frozen examples are unchanged. The stand-in (tests/standin.mjs) now takes the versions through 1.16.0.

## Krish's instruction and the engine's state (protocol 1.20.0, 11 November 2026)

Ruling (Krish, 2026-11-11): every growth engine's priorities, obsessions, next steps and outstanding items feed live across Control Centre, and Krish instructs each engine with his next best action, which starts it. Control Center's spec is [docs/control-center/ENGINE-PROTOCOL.md](../docs/control-center/ENGINE-PROTOCOL.md), "Krish's instruction and the engine's state (1.20.0)".

`validateEngineEnvelope` takes 1.20.0 for four optional fields, each closed, by Control Center's own rules (`validateEngineState` in `src/guards/wire.mjs`): `priorities[]` (at most 5 `{ rank 1..5, line, objective_key }`), `obsessions[]` (at most 3 `{ line, since }`), `next_steps[]` (at most 5 `{ line, waits_on: engine | krish | other, when }`) and `instruction_acks[]` (at most 5 `{ instruction_id: ki_ and 24 hex, state: received | started | done | blocked, line, at, evidence_url }`). A line is plain text on one line, at most 200 characters (an ack's 280), with no address or phone number by Control Center's `lineCarriesContact`. A 1.20.0 report must carry at least one of them, and they travel at no other version; it may also carry version 2 email actions and `credits_spent`.

They travel only when the directive says `features.engine_state` and the capabilities serve and take 1.20.0 (`servesEngineState`, `src/lib/engine-state.mjs`); before that the report is exactly as it was. Where each comes from, never a model and never inferred:

| Field | Source |
|---|---|
| `priorities` | the North Star block of docs/NORTH_STAR.md with this run's own `weekly_builders` reading and this week's rung, then the run's recommended constraint |
| `obsessions` | Krish's quoted aims in `config/engine-state.json`, each standing word for word in the document it names (`tests/engine-state.test.mjs`) |
| `next_steps` | docs/GET-GOING.md's first unticked phase item, or with none NOW.md's single next step (`waits_on: engine`), then NOW.md's "Waiting on Krish" (`waits_on: krish`). A step whose own deadline ("by 5 Nov", "on 2026-11-09") has passed is left out, and one with a deadline ahead carries it as `when` (`nextStep`) |
| `instruction_acks` | the directive's `krish_instruction`, by id only |

**His instruction.** The directive's `krish_instruction` (`{ id, words, given_at, given_by, supersedes }`, or null) is read by `readInstruction`. A run whose directive carries one puts one activity line first naming it by id, the day it was given and a digest of the words, and acks it `received`, then `blocked` with why: `engine held` while `config/activation.json` (or Control Center) holds the engine, or, released, that this runner works by rule and cannot carry out free-text words. It keeps no memory between runs, so it acks every run the instruction is carried. Control Center applies acks forward only: since 12 November a repeated `blocked` with the same line changes nothing and counts nothing, one with a new line and a later `at` (held, then released) replaces the line Krish sees, and the repeated `received`, a step back from `blocked`, is ignored and counted stale. The words never reach the run summary, a log line, the outbox or the report: the summary's `instruction` carries the id and a SHA-256 digest. An instruction is never an approval: the walls do not move. A second wake the same day is a second run: `run_id` carries the GitHub run id and attempt (`gh<run>.<attempt>`).

manifest.json was refrozen for `src/guards/wire.mjs` only; both frozen examples are unchanged, because they are built with no directive. docs/control-center/ENGINE-PROTOCOL.md and both schemas were copied again from Control Center at 1.20.0 (`14379de`), and the stand-in (tests/standin.mjs) takes the versions through 1.20.0 and refuses the state as Control Center's `parseEngineState` does. They were copied again on 12 November at 1.21.0 (`7c9f8fb`), which adds only growth-makeyourmindup's inspiration instructions and changes nothing this engine sends or reads, and the protocol again the same day at `212379e1` (the schemas are unchanged there), which lists the 16 voice-check channels and says the directive takes `weekly_builders`' target from `docs/NORTH_STAR.md`'s north-star block.

## The approval loop: stage and parent_proposal_id (protocol 1.1.0, 26 December 2026)

A proposal may carry `stage` (`plan`, `go_live` or `check_in`) and `parent_proposal_id`, only when the capabilities say `features.stages`, the directive says `constraints.autonomy: autonomous` and nothing holds the engine. The report says 1.1.0 for them alone, or the later version another field needs. `src/guards/wire.mjs` refuses what Control Center refuses: a plan with no wall, a go-live that names no plan or has no send, post or spend wall, and a check-in that is not a strategy call on a plan with its progress in words.

- **The plan** is `specs/wave-spec.schema.json`, compiled by rule in `src/lib/spec.mjs` from the week, the approved buyer's revision, the template's git blob, `config/policy.json` and the North Star's ladder. Its canonical JSON is the `exact_payload`. The engine keeps no copy: it compiles the plan again and compares digests, so his yes lapses when any of those has moved.
- **Decisions** are read whole before the report, from the engine's first live run on 19 October 2026, because a no is for good. A page that cannot be read to its end proposes nothing (`decisions_unread`).
- **An amendment** counts only when `amended_sha256` is the SHA-256 of the canonical JSON of exactly `{"amount_usd", "exact_payload"}`.
- **Proposal ids**: `legibility:plan:wave-<Monday>`, `legibility:check_in:wave-<Monday>:<day>`, and an invitation keeps `legibility:invite:<person>:<channel>`.

manifest.json was refrozen for `src/guards/wire.mjs`. Both frozen examples are unchanged.

## What came of each invitation (`features.proposal_outcomes`, 26 December 2026)

With `features.proposal_outcomes`, `operate` reads `GET .../outcomes` once, only while nothing holds the engine. Control Center serves it to this engine alone, held or not; a held run still never asks. From each row whose `proposal_id` is one of this engine's invitations it keeps `drafted_at`, `sent_at`, `replied_at`, `meeting_booked_for` and `meeting_held_at`, and from each coverage line whether that source was read whole. No contact id, digest or rating is kept. `sent_at` and `replied_at` are null for now and mean unknown, because Control Center does not follow these drafts in Krish's mailbox yet: the person holds until a send is known. An incomplete or malformed answer is unknown, and unknown holds everyone already written to.

## The weekly forecast (protocol 1.62.0, 26 December 2026)

When the capabilities say `features.forecast` and take 1.62.0, `weekly_builders` carries `forecast`: `from`, `to`, `needed`, `happened`, `reaches` (`yes`, `no` or `unknown`), `basis` and up to 8 `inputs`, each `{ measure, needed, happened }`. The field names are Control Center's own, checked against its merged protocol 1.62.0, which `docs/control-center/` now holds byte for byte; the local stand-in reads every report by that schema. `validateForecast` refuses a yes or a no that rests on anything null. Without the feature, the forecast is one activity line and the report keeps its version.

`reading_stale` (`features.reading_stale`) is the same version's hold for an old reading: `{ reason, detail, objective_key, age_days }`, with `age_days` null when no dated reading exists. A released run sends it for `weekly_builders` when the reading is over 7 days old (`src/lib/reading-age.mjs`). A held report still carries `engine_held` alone.

The forecast reads the app export a second time, over five more whole weeks. A held run never makes that request. If it fails the forecast is unknown and the number is unchanged. manifest.json was refrozen for `src/guards/wire.mjs` and `src/stages/measure.mjs` (`trustedReads`, the same rule exported). Both frozen examples are unchanged.

## A source of people, and the research desk (26 December 2026)

`operate` takes an optional `candidateSource`: `{ state: "ready", read({ revision }) }`, whose answer is `{ buyer_revision, observed_at, complete, candidates, suppressions }`, each candidate in this contract's own shape. This is the engine's inside shape, not a Control Center route: none is published for contacts that fit the approved buyer, and an adapter is written when one is. The command line passes no source.

`research` in `src/transport.mjs` follows Control Center's published research desk (`POST /research`, opened to this engine by protocol 1.13.0): 1 to 10 requests of kind `search` or `question`, inside the daily caps the capabilities state, never with an address or a phone number. `askResearch` refuses while anything holds the engine, before the request. No report field, manifest digest or frozen example changes.

## Which buyer a person belongs to (26 December 2026)

A candidate's `pool` may also be `shop` or `agency`, for the buyer Krish ruled on that day ([SHOP-BUYER.md](../docs/SHOP-BUYER.md)). `prepare` prepares a person only when their pool belongs to the buyer saved in Control Center, and holds the rest as `pool_not_for_saved_buyer`. The manifest digest of `src/stages/prepare.mjs` was refrozen for this.

Such a candidate may also carry `shop`: `site` (a bare host) and any of `sells_online`, `staff`, `platform`, `title` and `agency_runs`, each `{ value, url, observed_at }`, where a null value means unknown. `src/lib/shop-fit.mjs` decides what they mean. The digests of `src/guards/wire.mjs` and `src/stages/prepare.mjs` were refrozen for this on 26 December 2026; no example changed.

The same candidate may carry `shop.first_name` and `visit`: `{ shop, visited_at, can_buy, stopped_at, record_url }`, in the words of the product's own answer about a shop. `prepare` writes the first note to a shop from it, by rule ([SHOP-INVITATION.md](../docs/SHOP-INVITATION.md)), and such a proposal's `source_revision` names that page. No route serves a visit yet, so none is read.
