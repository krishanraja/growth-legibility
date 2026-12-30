# Legibility growth engine

> **Read this first (30 December 2026).** On 29 December 2026 Krish ruled that Legibility sells dated,
> signed evidence of what shop pages showed, for disputes and audits, on a monthly subscription
> ([the product's North Star](https://github.com/krishanraja/legibility/blob/main/docs/NORTH_STAR.md)).
> Pay per call is parked. This engine was built to find builders for the product API, and its own North Star
> still counts those builders. It stays held until Krish says which buyer and number it works for.

An executable, evidence-led growth producer for [Legibility](https://legibility.io). It prepares qualified acquisition work, measures trusted product use, produces consent-safe benchmark aggregates and selects the next funnel constraint. It reports to Control Center through the one growth engine protocol that every growth engine shares. It sends version 1.0.0 and raises a report only for a field it carries: 1.12.0 for an email action for Control Center's Draft press, 1.16.0 for prepaid credits spent, 1.20.0 for its state on every place in Control Center and its acks of Krish's instruction (contracts/README.md).

**What it is here to achieve:** builders making trusted reads every week. The target and deadline are in [NORTH_STAR.md](docs/NORTH_STAR.md). **It is held by Krish and has been since 29 October**, so nothing here moves that number until they release it. The reading, the gap and the release steps are in [NOW.md](NOW.md).

The acquisition mechanism is **a useful product test that earns a builder's integration**, followed by partner distribution, rich named invitations, integration recipes and agent-native discovery. The engine optimises for trusted API/MCP reads and returning builders, then weekly production-agent dependency and settled mainnet-agent revenue. A signup count alone cannot establish that the product works.

The original [Founding 200 playbook](_corpus/legibility-growth-playbook.md) is preserved byte-for-byte, with a checked [SHA-256 manifest](_corpus/manifest.json). Its 225 gross / 200 qualified enrolments, 120 keys, 75 first trusted reads and 30 returns are test targets, not achieved results. The campaign clock is inactive until an actual activation is configured.

## Run it

### Offline checks while held

Start here. Leave both switches and the campaign clock alone. The checks use invented records and local receivers. No export, contact history, credential or dispatch is needed.

Node **24+**, npm, no runtime dependencies or paid services required.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run doctor
npm run check
npm run check:docs
npm run check:manual
npm test
npm run conveyor
npm run demo
```

On Node 24, `npm test` enforces at least 85% line, branch and function coverage both overall and in every `.mjs` module under `src/`, locally and in CI. Missing modules fail the build. [Verify the generated examples](docs/VERIFICATION.md#offline-contract-checks) with an existing app checkout. No app checkout is needed for the standard suite.

The [measurement contract](contracts/README.md#one-week-different-units) keeps the weekly builder count per canonical account. It reports the optional key count separately and leaves it unknown when the links are missing.

Run `npm run verify:cohort` for the [two-week acceptance check](docs/TRUSTED-RETURN.md). One fictional builder uses two agents, encounters an outage and returns on a second key. The example shows when a valid read supports a weekly count and when the evidence for channel credit is still missing.

The demonstration uses invented records only, labels every artifact `synthetic`, and writes to ignored `runtime/demo/`. Its final summary shows two qualified synthetic builders, one API/MCP activation, and testnet volume separated from revenue. No synthetic report can be delivered to the live receiver. `npm run check:docs` checks links, registers, the deny list and that no email address is committed; `npm run check:manual` checks that every file, command and check named in the [quality manual](docs/QUALITY_MANUAL.md) is real. Both run in CI only, never in the daily job, so a docs defect cannot stop a run.

Expect `degraded` and `mindmake_history_unknown` in the demo. The fixture deliberately lacks a usable prior contact record. Its suggested next action is fictional. Keep the hold in place. For the [worked export](docs/handoff/APP-PHASE-1.md#the-body), run `node --test tests/export-client.test.mjs`. A refused window yields no weekly count.

### Separately authorised work

Before resuming beta acquisition, read the [beta outreach and onboarding handoff](docs/BETA-HANDOFF.md) and [approved outreach template](docs/OUTREACH-TEMPLATE.md). The handoff separates completed private drafts from expired outreach, historical demo evidence and manual trial grants.

For an authorised private export, first check the [private output rules](docs/OPERATIONS.md#private-output). Keep the same journal throughout recovery.

```sh
node src/cli.mjs run --snapshot runtime/input/snapshot.json --out runtime/live
node src/cli.mjs status --run-id RUN_ID --out runtime/live
```

A hand `run` reads nothing from Control Center, so its envelope is always protocol 1.0.0 ([OPERATIONS.md](docs/OPERATIONS.md), "Cycle"). To deliver a run's envelope to Control Center by hand, where the engine token already lives (no interactive session may hold the engine token):

```sh
node src/cli.mjs deliver --run-id CONTROL_CENTER_RUN_ID --out runtime/live
```

## The daily Control Center loop

When released, Control Center normally wakes this repository at about 05:10 UTC with a `cc-growth-directive` dispatch, and an instruction from Krish can wake it again the same day. [`.github/workflows/operate.yml`](.github/workflows/operate.yml) then runs `node src/cli.mjs operate`, which does one run in the protocol's order. While Control Center holds the engine it sends no wake at all: since 29 October the only run is one held run started by hand on 14 November (NOW.md).

1. Confirms the full `started` record, including its timestamp, before the first source read.
2. Pulls today's directive: the next action, the objectives, Krish's recent decisions and, from protocol 1.13.0, Legibility's buyer; from 1.16.0 the prepaid credits placed on it; from 1.20.0 Krish's instruction (`krish_instruction`) and whether the engine's state is served (`features`).
3. Reads Control Center's capabilities: whether it serves the buyer, the Mindmake record, the Draft press, the research desk, the credits and the engine's state, and whether Control Center holds the engine.
4. Reads the app's export (or takes a `--snapshot` file), measures it and prepares inside the walls. Only when both switches explicitly say active and the directive permits it can the runner read prior contact records or propose work. When the directive carries Krish's instruction, the report puts it first and acks it by id, never quoting his words: `received`, then `blocked`, because this runner works by rule, with no model, and cannot carry out free-text words (a session on this repository can, inside the walls). When the state is served, the report also says the engine's priorities, Krish's quoted aims and its next steps, read from this repository's own files.
5. Reconciles the run ID and digest with the receiver. If absent, it rechecks permission and posts the report envelope with `Idempotency-Key` set to its `run_id`, then reads it back and compares the stored `payload_sha256`.
6. Reads Krish's decisions of the last seven days and counts which approvals match an exact payload digest from this run.
7. Confirms the terminal record separately. If `journal` is `unclosed`, the command exits nonzero even when the report matched. Keep the receipt and follow [attempt recovery](docs/OPERATIONS.md#attempt-recovery).

Every request, the environment it reads and what today's live report says are in [OPERATIONS.md](docs/OPERATIONS.md): "The Control Center loop", "Environment" and "What a dispatch measures today". A confirmed hold allows a measurement-only report. An unknown receiver state stops delivery. See [the recovery steps](docs/OPERATIONS.md#recovery-without-a-duplicate). Synthetic fixtures are refused on the live route.

The daily loop uses two pinned HTTPS origins (Control Center and the app's export), refuses redirects and limits each response to 20 MiB and each request to 20 seconds. It checks the stored record before a second write. Credentials stay in memory. Without `CONTROL_CENTER_ENGINE_TOKEN` the job stops before reaching the receiver. There is no email sender, publisher or purchase executor in this repository. An approval only means Krish said yes to exactly that payload: for an invitation, Control Center's Draft press then places his approved words as a draft in his own Gmail, and he sends it himself.

See the [December changes and rollback procedure](docs/RELEASE.md#december-2026-preparation) for a safe recovery on a held engine.

## What is executable

| Responsibility | Observable result |
|---|---|
| Validate and reconcile | Typed, bounded, dated input; exact duplicate IDs deduplicated; conflicting records rejected |
| Measure activation | Verified and qualified people kept distinct; internal accounts excluded; null, below-gate and testbench-only reads cannot prove API activation |
| Measure dependency | Mature seven-day return cohort, trailing-week trusted reads, production-agent usage, mainnet versus testnet accounting |
| Prepare growth work | Six candidate pools, 30/20/20/20/10 scoring, evidence freshness, ICP and suppression checks; one shared maximum of five private tasks or approval items |
| Protect approval | Exact supplied wording, source/revision hashes, 48-hour expiry and one follow-up limit; unsafe copy becomes a work task |
| Reuse product evidence | Consent-aware benchmark with sample sizes, method/failure buckets and separate calibration strata |
| Optimise | Minimum-sample funnel tripwires, source ranking by activation before traffic, one recommended constraint |
| Report reliably | Protocol 1.0.0 envelope, raised only for a field it carries (1.12.0 for a version 2 email action for the Draft press, 1.16.0 for credits spent, 1.20.0 for the engine's state and instruction acks, each only when Control Center serves it), with a canonical digest, private SQLite transport spool, three total delivery attempts across restarts, independent readback and a journaled attempt per run |

This producer measures source-owned data: the app's export supplies accounts, reads, events and settlements, and everything else (candidates, opportunities, partners, feedback, billing) arrives only in a `--snapshot` file until Phase 2 builds a candidate source. It does not pretend to discover prospects, verify emails or instrument the production app from a fixture. The app work it depends on (A1 to A8) is in [handoff/APP-PHASE-1.md](docs/handoff/APP-PHASE-1.md), with its status.

## Ownership and next deployment

Control Center keeps the one private dashboard, source state and human approval queue, and records each accepted live report as a run under its growth owner, Maya ([Control Center brief](docs/CONTROL-CENTER-BRIEF.md)). SQLite here stores immutable delivery bytes and retry state only.

Start with [NOW.md](NOW.md) (where it stands and what waits on Krish) and [GET-GOING.md](docs/GET-GOING.md) (the build order). Then read by what you are doing:

| To | Read |
|---|---|
| Improve any part | The [quality manual](docs/QUALITY_MANUAL.md): what good is, what checks it and what to do next, part by part |
| Understand the design | The [engine architecture](docs/ENGINE-ARCHITECTURE.md) (the approved plan) and the [accepted brief](docs/BRIEF.md) |
| Run it or recover a run | The [operations guide](docs/OPERATIONS.md), [verification](docs/VERIFICATION.md) and the [failure register](docs/FAILURES.md) |
| Write or review an invitation | The [approved template](docs/OUTREACH-TEMPLATE.md), the [copy doctrine](docs/COPY-DOCTRINE.md) and the [beta handoff](docs/BETA-HANDOFF.md) |
| Change what travels | The [contract guide](contracts/README.md), the [Control Center brief](docs/CONTROL-CENTER-BRIEF.md) and its [protocol](docs/control-center/ENGINE-PROTOCOL.md) |
| Prove a builder came back | The [trusted return check](docs/TRUSTED-RETURN.md) |
| Work with the app | The [app handoff](docs/handoff/APP-PHASE-1.md) and the [source register](docs/SOURCE-REGISTER.md) |
| Spend the prepaid credits, once released | The [credits session](docs/CREDITS-SESSION.md) |

The [release record](docs/RELEASE.md) separates local proof from live deployment and campaign results. Rulings and past events are in the [history log](docs/history/LOG.md).
