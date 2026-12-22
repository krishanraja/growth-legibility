# Did the builder come back for another trusted result?

**22 December 2026 · Offline acceptance check.** The engine is held. No trial has run. Acquisition credit is unknown. The goal is a builder who gets the right product through their integration and uses it again. A working sample command proves only the beginning of that path.

```sh
npm run verify:cohort
node --test tests/trusted-return.test.mjs tests/return-comparison.test.mjs
```

The command takes no arguments. It reads the [invented case](../fixtures/trusted-return.json), checks the production measurement code against independent fictional evidence and prints only aggregates and digests. Its `snapshot` uses the [wire contract](../contracts/README.md#one-week-different-units). Its separate `owner` evidence exists solely in the fixture. Never append that evidence to the export, pass in customer data or submit the report to Control Center. The command cannot allocate traffic, issue a key, contact the product or deliver a report.

## Handoffs and evidence

| Step | Accountable owner | Evidence for the next step |
|---|---|---|
| Audience | Control Center buyer owner | The catalogue owner wants discoverability. A commercial sponsor buys reliable data. A developer integrates it. Require the current approved ICP for prospecting. |
| Qualification | Invitation Researcher | Check the sponsor's fit and contact history under the [beta handoff](BETA-HANDOFF.md). Separately screen a consenting self-service developer for a supported task. Keep assisted journeys out of this comparison. |
| Trigger | Alpha Host | Distinguish a domain check, a booked test, an attended test and an engineer introduction. A self-service developer instead arrives with an integration task. |
| Asset | Activation Engineer | Route the owner to a visibility report, the sponsor to an own-page test and the developer to the versioned integration example. Only the developer route enters this hypothesis. |
| Source | Measurement Specialist | Reconcile touch, account, assignment, exposure revision, key issuance and subsequent meter in owner custody. A source label or a shared employer cannot join identities. |
| Action | Waitlist Steward | Verify external enrolment, use case and context. Track issuance separately. Preserve the existing trial and manual grant rules. |
| Activation | Product metering owner | Prove an authenticated successful response on the builder's own supported input, correct product match and corresponding trusted server row on a later key. |
| Retention | Measurement Specialist | Prove a fresh logical operation by the same builder in the following week. Keep the existing mature cohort separately. |
| Commercial outcome | Billing owner | Reconcile distinct settled Base mainnet agent payments and net human signup receipts separately. Attribute only with a source link. |

### What reached the developer

The [generated-example checks](VERIFICATION.md#offline-contract-checks) exercise both interfaces with invented replies. The product metering owner still needs an existing permitted trace from exposure through a later key to the intended item and its server record. Keep inputs, replies, identifiers and the join at source. Report only reconciled aggregates. A trace establishes feasibility. Estimating incremental lift requires a comparison.

1. **Confirm the result.** For each apparently trusted own-input read, match the original response to the same attempt. Require HTTP 200, a valid response with a product object, the same interface, confidence of at least 0.70 matching the meter and the same nonblank calibration version. Also check that the product is the one the builder meant. For MCP require structured content and an explicit `isError: false`. A tool can fail inside HTTP 200.
2. **Preserve the account measure.** The invented `client_result` sits on the owner's attempt only. Never derive it from the stored read or add it to the export. A missing or conflicting result leaves the weekly meter totals visible and the experiment inconclusive. Keep the assignment. The [check](../scripts/client-result.mjs) applies to both weeks, so a later success cannot replace an unproved first one.
3. **Reconcile cost independently.** Use the owner's actual cost for every attempt. A missing amount can appear as zero on a meter. Leave `request_cost_usd` unknown without independent evidence, including after a timeout. An explicit zero is valid. Missing or mismatched cost stops the comparison.

## Read the fixture

All times are UTC. Each interval includes its start and excludes its end. W0 spans 7 to 14 December 2026, W1 spans 14 to 21 December, each from Monday 00:00. The source begins before both accounts enrolled. The fixture closes at 21 December 00:00. The CLI evaluates this historical fixture at its own clock.

| Unit | W0 | W1 | Deduplication and meaning |
|---|---:|---:|---|
| Request attempts | 6 | 1 | Distinct attempt IDs, including sandbox. One W0 attempt was refused before execution. |
| Logical operations | 5 | 1 | Link the single retry to its original operation. A paid retry still costs money. |
| Metered rows | 5 | 1 | Distinct meter IDs. The confirmed pre-worker 503 has no meter and zero cost. |
| External API or MCP rows | 4 | 1 | Exclude the internal sandbox and testbench. Keep unsuccessful work in the quality denominator. |
| Trusted rows | 3 | 1 | Product present, confidence at least 0.70, nonblank calibration version. One W0 row at 0.69 misses. A contradictory failure stops reconciliation. |
| Trusted operations | 3 | 1 | Distinct successful operations. A repeat meter can raise the row count alone. |
| Weekly builder accounts | 1 | 1 | Canonical external account IDs. An internal alias excludes the entire group. |
| Confirmed builders | 1 | 1 | Source-confirmed people. One first-ever trusted builder in W0, none in W1. |
| Trusted keys | 2 | 1 | Distinct linked key IDs. Three keys were issued in W0 including the sandbox key. |
| Reviewed production deployments | 2 | 1 | Independently verified deployments effective at use. The engine's separate account flag yields one flagged account in each Sunday probe. |
| External cost | $0.0048 | $0.0003 | All attributable attempts including misses. Per trusted row this is $0.0016 and $0.0003 respectively. |
| Settlement events | 2 | 0 | One settled testnet payment of $0.01 and one failed mainnet payment. Settled mainnet agent revenue is $0 in both weeks. Human signup coverage is missing. |

Key rotation changes the key total. Two deployments can share one key. The product's weekly key proxy cannot resolve either a person or a deployment. Without its own evidence, each affected measure stays unknown. The growth series still uses [canonical accounts](../contracts/README.md#one-week-different-units).

**Three clocks.** On Monday 21 December at 00:00 the new ISO week has zero trusted accounts so far. The trailing seven days still contain one trusted row. The mature cohort allows a different-session API or MCP read strictly over 24 hours through seven days after first trust. The below-gate read at 49 hours qualifies for that cohort. Only the fresh trusted MCP operation on day nine qualifies here for the next-week outcome. The tests remove each in turn.

**Recovery.** A stale window over 24 hours old, missing receipt, partial collection, ambiguous execution or mismatched totals leaves the current observation unknown. A safety stop can hide missing client proof or cost. Keep the previous verified digest and its timestamp through the stop. Correct an unverified window at its original time. Once verified, accept an identical replay and reject changed evidence at that time or any older receipt. The tests simulate outage, recovery, replay and another clean observation. The one fictional retry follows a proven rejection. Never replay an uncertain or possibly charged request. For report reservations and stop rules follow [Operations](OPERATIONS.md#recovery-without-a-duplicate).

## One candidate after explicit release

**Hypothesis.** A developer comparing products by barcode for procurement is more likely to return after seeing how to check a match and handle uncertainty. The planning assumption is a rise from 10% to 20% of all assigned builders. No measured baseline supports either rate yet.

1. **Check feasibility first.** Require complete histories and at least 440 distinct eligible entrants in each of two comparable prior weeks. Independently check the first ten eligible organic journeys for traceability and at least one genuine own-input success with the existing example. Exclude those journeys from the trial. Defer if traffic or proof is missing. No recruitment or induced requests.
2. **Screen before assignment.** Require first authenticated visit, external verified account, supported developer task, consent, stable identity and eligible production environment. Across the entire linked history exclude earlier keys, external reads, previous exposure, bots, demo accounts, QA, sandbox, assisted or sponsored routes and overlapping waves. Unknown eligibility stops entry. Preserve suppression, unsubscribe, opt-out and approval checks.
3. **Change one thing.** A freezes the current generated example. B keeps it and adds a walkthrough for checking the barcode match and handling an uncertain result safely. Keep placement, API, command, opportunity to try one's own product, support, limits, timing and offer identical. Neither arm gets reminders.
4. **Assign once in W0.** Before rendering use a concealed random permutation of 220 A and 220 B slots for the first 440 eligible builders. Persist across devices, linked accounts, agents and keys. Record exposure and revision separately. Keep every assignment in its original denominator, including bounces and failed renders. Stop at the cap or Monday close. Never replace a non-starter.
5. **Observe W0 and W1.** Count once per assigned builder who gets a first qualifying trusted own-input result after exposure and issuance in W0 and another from a new operation originating in W1. A different proven key or deployment is fine. A boundary-crossing retry, demo or payment cannot earn a return. Report elapsed time and returns over 24 hours as descriptive checks.
6. **Read once after W1.** Reconcile both full weeks and all denominators. Report successes over assigned by arm, B minus A in percentage points, a 95% Newcombe interval from Wilson limits and a two-sided Fisher exact test. Require a positive difference, p below 0.05 and all safeguards for review only. Significant harm rejects B. Otherwise stay inconclusive. No interim winner, rollover, post hoc segment, automatic lesson or rollout.

The [calculation](../scripts/return-comparison.mjs) enumerates two independent binomial outcomes and sums the cases with B above A and two-sided p below 0.05. Power under the assumed rates is **81.1% at 220 per arm** and **7.2% at 20**. Clustering or a smaller effect can reduce it. The fictional case has A 1/1 and B 0/0. B's rate, the difference, interval and p-value are undefined. The only verdict is inconclusive.

## Stops and review

- **Safety.** A hold, missing permission, contamination, complaint, privacy issue, unsafe claim, unexpected charge, material outage, uncertain match, broken linkage or version drift stops exposure immediately. No silent exclusions. Keep the existing product warnings and operating cadence.
- **Quality.** Stop if either arm falls below 60% trusted among at least ten eligible own-input API or MCP meters in a trailing seven-day window. Count failures. Check both arrivals and expiries. Preserve an earlier breach even if the final rate recovers.
- **Cost.** Authorised experiment spend is **$0**. No new keys, paid calls, media or incentives. In a separately authorised organic comparison sum actual service cost including demos, failures and retries, per assigned builder and per eligible trusted row. Missing costs stop exposure. Proposed stops are $1 combined cumulative cost or B above 120% of A per trust once each has ten qualifying trusts. Any positive B cost against a zero A cost then breaches. A stricter existing limit wins. Require enough evidence to evaluate both safeguards at close.
- **Decision.** The Measurement Specialist independently reconciles counts, exclusions and costs. The Learning Judge reviews the evidence. Control Center remains the only decision queue. Only Krish can release both holds, approve a plan and approve its linked exact go-live separately. The synthetic safety flag is fictional and conveys no authority.
