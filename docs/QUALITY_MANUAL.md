# Quality manual

**What this repository makes.** Researched, named invitations and product tests that bring outside builders to read product data through Legibility, and the weekly count of builders who made a trusted read.

**What 11 out of 10 means.** Ten approved companies each get a note resting on three of their own product pages. A note goes only when at least two of the three come back trusted at 0.7 or higher and a person has matched price and stock to the live page. A fresh reader predicts beforehand who will run the test. At least three of the ten then make a trusted read on their own product within 14 days. The two in three and the 0.7 are in the [approved plan](ENGINE-ARCHITECTURE.md) (section 5, Invitation Researcher). The three in ten and the 14 days are a proposal from the review of 24 December, and Krish has not ruled on them.

**Where it stands, 24 December 2026.** Far from that. Krish has held the engine since 29 October, so it proposes nothing. The count was 0 when last read on 14 November. The target is 300 by 29 March 2027, on new weekly steps from 28 December ([North Star](NORTH_STAR.md)); the first date was missed. No invitation from this repository is recorded as sent. Nothing here supplies the people to invite, so a released engine would still prepare no invitation from its own sources.

## How to use this

1. Pick one part and read its entry, then the document it links to. That document holds the rule; this page points to it.
2. Follow [The loop](#the-loop). Change one thing.
3. Prove it with the named check. Where the entry names a judge, get that reading too.
4. Write the new reading into **Last result** with its date and evidence. If something got through, add a row to the misses table and to [FAILURES.md](FAILURES.md).

"Blocks the merge" means the check runs on every pull request, on Linux and Windows, and automatic merging waits for both (`.github/workflows/ci.yml`, `.github/workflows/auto-merge.yml`). Whether GitHub also refuses a red merge made by hand is a repository setting: read it live on GitHub.

The first two parts are built and held. Work on them reaches nobody until Krish releases the engine.

## The parts

### The words of the invitation

- **Bar.** The note says who Krish is and what Legibility does, then how it fits this company's work, what the pilot would measure, and the 30-day free trial in exchange for feedback. The three approved templates and their rules are in [OUTREACH-TEMPLATE.md](OUTREACH-TEMPLATE.md). A note needs 38 of 48 on the [rubric](COPY-DOCTRINE.md#rubric-adapted), with no 0 on proof or ethics. A template is retired after 10 sends with no first trusted read. Both numbers are in section 5 of the approved plan.
- **For shops.** A second kind of note, written by rule from one dated visit, in [SHOP-INVITATION.md](SHOP-INVITATION.md). It holds until the product's visits are open and Krish approves the words. `node --test tests/shop-invitation.test.mjs` blocks the merge; `check_voice` was read at 0.2 or better on 26 December.
- **Good.** The template Krish approved on 21 October, first in [OUTREACH-TEMPLATE.md](OUTREACH-TEMPLATE.md). Its opening is "I'm Krish, building Legibility.", and the next sentence says what a reader sends and gets back.
- **Bad.** 21 October: Krish rejected a draft that opened with product prices and did not explain the sender, the business or why it was useful ([BETA-HANDOFF.md](BETA-HANDOFF.md)).
- **Check.** Blocks the merge: `node --test tests/docs.test.mjs tests/prepare.test.mjs`. The first pins the approved words. The second proves that all three templates still pass the engine's own draft checks once filled in. Neither can tell whether a note persuades, and nothing checks that a rubric score was given.
- **Judge.** Krish reads and sends every note himself. Before him, a fresh reader who sees only the company's record and the draft (`npm run reader`; the steps are at the top of `scripts/reader.mjs`). It cannot hold a note, and its answers count for nothing until real replies have tested them ([the reader check](COPY-DOCTRINE.md#the-reader-check)).
- **Last result.** Never measured. The seven notes prepared in October expired on 23 October with no decision on any of them ([BETA-HANDOFF.md](BETA-HANDOFF.md)).
- **Raise it.** Put one measured result from the company's own product page in the example slot of the template, with the date and the page. Then keep a redacted copy of each note Krish changes or declines, with his reason, as a known-bad case in `tests/prepare.test.mjs`. There is no such set today.
- **Stop when.** Krish sends a note unchanged. After that only replies and first trusted reads can say whether the words work.

### The gate on each invitation

- **Bar.** Nothing reaches Krish's list that is unsourced, claims a relationship the record does not show, promises what the product cannot do, or goes to someone who opted out. A score of 70 or more is needed to invite, and 60 to 69 allows only an introduction request. A run prepares at most five items, each expires after 48 hours, and one person gets at most one follow-up (`src/stages/prepare.mjs`, `config/policy.json`).
- **Good.** Each approved template, filled with example values, passes every draft check. The same words with a price moved to the front do not (`tests/prepare.test.mjs`).
- **Bad.** Until 24 December a first note that opened on prices passed, two months after Krish rejected one (FAILURES F18).
- **Check.** Blocks the merge: `node --test tests/prepare.test.mjs tests/engine.test.mjs`. Run by hand: `npm run check:invitation` on notes prepared outside a run. Three things are missed: a price written without a currency sign or code, a price given after Legibility is named and before it is explained, and the rule that two of three own product pages must be trusted, which no code reads.
- **Judge.** Krish, from the source links on the item. The wording checks are patterns and cannot be complete, so the linked record is what he should open.
- **Two buyers.** People are prepared only for the buyer saved in Control Center. A person at a shop is held until their fit is read ([SHOP-BUYER.md](SHOP-BUYER.md), `tests/shop-buyer.test.mjs`).
- **Last result.** 24 December: 46 single rules were removed one at a time in a disposable copy, and each removal failed a test. Before that day's new tests several removals passed (FAILURES F70).
- **Raise it.** Carry the three page results on each candidate (page, confidence, time) and hold the note when fewer than two reach 0.7. This changes the snapshot contract, so follow [the contract guide](../contracts/README.md) and refreeze `contracts/manifest.json`.
- **Stop when.** Every rejection Krish has given is held by a test, and no approved wording is.

### The weekly count of builders

- **Bar.** Outside accounts with at least one trusted read through the API or MCP since Monday 00:00 UTC. Krish's own and internal accounts are left out. Trusted means a product came back at 0.7 or higher with a calibration version. An incomplete source gives no number, never a zero. The weekly targets are Krish's, set on 23 October ([NORTH_STAR.md](NORTH_STAR.md)).
- **Good.** Actions run 40595794935 on 27 October, the first to read the app's export and measure the count ([history log](history/LOG.md)).
- **Bad.** The first 11 live runs, in October, were green and measured nothing (FAILURES F20).
- **Check.** Blocks the merge: `node --test tests/measure.test.mjs tests/export-client.test.mjs tests/attribution.test.mjs`. They use invented records. `node --test tests/reading-age.test.mjs` proves that a number over a week old is said first in the report; `npm run check` warns about it and does not fail.
- **Judge.** The app, which keeps its own daily count. On 21 December it found 0 outside production keys with a trusted read. It counts keys and we count accounts, so the two can differ ([NOW.md](../NOW.md)).
- **Last result.** 0 on 14 November. Five weeks old, so treat this week's number as unknown.
- **Raise it.** Take a fresh reading. Krish can start "Operate with Control Center" by hand on GitHub while the engine is held. It spends nothing and proposes nothing, and it files one held report. A run now says how old the number is. Next, make a run that measures nothing for three days a fault in its own right, which is planned for F20 and not built.
- **Stop when.** The count is read every week and agrees with the app's, or the difference is explained in one line.

### The run and its report to Control Center

- **Bar.** One run files one report, and the report is read back and matched before the run calls itself done. A held run carries one hold, `engine_held`, and no proposal. A lost reply never causes a second report ([OPERATIONS.md](OPERATIONS.md)).
- **Good.** Actions run 43586077870 on 14 November: stored at 10:39 UTC, held, one hold, no proposal, read back.
- **Bad.** 20 to 21 October: reporting stopped for 33.5 hours because the engine accepted only protocol 1.0.0 back (commit 2b65ea6).
- **Check.** Blocks the merge: `node --test tests/protocol.test.mjs tests/guards-transport.test.mjs tests/public-cli.test.mjs`, and `tests/autonomy.test.mjs` for the plan, the go-lives and the check-ins, and `tests/outcomes.test.mjs` for what happened after each draft, `tests/forecast.test.mjs` for the weekly forecast, `tests/candidate-source.test.mjs` for the way in for people, and `tests/answer-kits.test.mjs` for win kits and the market watch. They run against a local stand-in. They cannot show that Control Center still accepts the report today.
- **Judge.** Control Center's stored copy, read back by the run. It is a separate system with its own validator.
- **Last result.** 14 November, as above. No run is recorded since ([OPERATIONS.md](OPERATIONS.md), checked 23 December).
- **Raise it.** Turn the win kits that AEO-Engine leaves for Legibility into proposals before the release. `src/ai-answers.mjs` only counts them, so Krish would not see a kit that waits here. Leave the transport alone unless it fails: `src/operate.mjs` has 16 commits and `src/transport.mjs` 15, and `src/stages/prepare.mjs` had 5 before 24 December.
- **Stop when.** A held run files one matched report, as it did on 14 November. Reopen it only after a failed run or a protocol change that a run reports.

### Proof that a builder came back

- **Bar.** A return counts when the same outside builder gets the right product on their own input in one week and again, from a new request, in the next. The reply they received must match the server's record ([TRUSTED-RETURN.md](TRUSTED-RETURN.md)).
- **Good.** The invented case in `fixtures/trusted-return.json`: one builder, two keys, an outage, and one fresh trusted read in the second week. No real case exists.
- **Bad.** 22 December: a tool call that failed could have earned credit because the server had metered it (FAILURES F67, commit 3f93e88).
- **Check.** Blocks the merge: `node --test tests/trusted-return.test.mjs tests/return-comparison.test.mjs`. Run by hand: `npm run verify:cohort` prints the invented case. Both prove the arithmetic and the refusals, on invented evidence only.
- **Judge.** The app's server record beside the reply the builder's own program received. The builder says whether it was the product they meant.
- **Last result.** Never measured on a real builder. The invented case ends as "inconclusive", which is the right answer for one builder.
- **Raise it.** Follow one real read end to end: an existing, permitted read on a builder's own product, with the original reply, the server record and the cost. This is the "Next" in [NOW.md](../NOW.md).
- **Stop when.** One real return is proved. Leave the two-group comparison alone until there are 440 eligible builders in each of two weeks, which is its own entry rule.

## The loop

1. Write the fault as a failing test first, with invented people and companies. This repository is public.
2. Change one thing. A change to a file listed in `contracts/manifest.json` (prepare, measure and the snapshot validator are) also needs its hash refrozen there and a dated note in [the contract guide](../contracts/README.md).
3. Remove your new rule and see the test fail. Put it back.
4. Add the fault to [FAILURES.md](FAILURES.md) with the exact name of its test. `npm run check:docs` fails if the name is wrong.
5. Run the commands in [VERIFICATION.md](VERIFICATION.md), then `npm run check:manual`.
6. Leave a closeout note ([OPERATIONS.md](OPERATIONS.md), "Closeout notes").

To test wording on real people, use the [test record](COPY-DOCTRINE.md#test-record-mapped-to-experiments): one change at a time, judged on first trusted reads. With fewer than 20 sends, report each case by itself and claim no rate.

## Focus on

- A handful of real outside builders. The count was 0 against a target of 203 this week ([NOW.md](../NOW.md)), and no test here can stand in for one.
- A source of people to invite, before the release. Without it a released run prepares no invitation unless someone hands it a file ([NOW.md](../NOW.md), "Not built").
- One proved read on a builder's own product. Live routing and a genuine match are both unproved ([VERIFICATION.md](VERIFICATION.md)).
- The registry listing. It was due on 5 November and was still missing on 21 December ([NOW.md](../NOW.md)).

## Avoid

- Designing trials for a crowd that is not there. Commit 0587bb0 built a comparison for 440 builders when there were none. With 20 in each group it would find the planned effect 7.2% of the time ([TRUSTED-RETURN.md](TRUSTED-RETURN.md)).
- Counting test coverage as progress. Commit 5c47bde set a floor of 85% for every module, and [VERIFICATION.md](VERIFICATION.md) says coverage says nothing about the number of builders.
- Calling Legibility a partner of Mindmake, or hinting at earlier contact the record does not show (Krish's rulings of 27 October, [history log](history/LOG.md); FAILURES F33).
- A closeout note with a heading line. Two of them stopped `NOW.md` updating from 24 November to 15 December (commit 508a67c).

## Misses that became checks

The full register is [FAILURES.md](FAILURES.md). These are the ones that bear on the parts above.

| Date | What got through | The check that now stops it |
|---|---|---|
| 20 October | An added protocol version stopped every report for 33.5 hours | `tests/protocol.test.mjs` |
| 21 October | A draft that opened on product prices | `price_first_opening`, tested in `tests/prepare.test.mjs` since 24 December |
| 23 October | Seven notes expired before anyone decided them (F17) | no check yet |
| October | Eleven green runs that measured nothing (F20) | no check yet |
| 24 November | Closeout notes that could not be folded into `NOW.md` | `tests/closeout-notes.test.mjs` |
| 22 December | A failed tool call that could have earned a return (F67) | `tests/trusted-return.test.mjs` |
| 24 December | Draft checks that could be deleted with every test green (F70) | `tests/prepare.test.mjs` |

## Open

- **The release.** Krish's move. It takes `config/activation.json` and the switch in Control Center, both. Releasing before a source of people exists starts daily runs that prepare no invitation.
- **The registry listing.** Krish's move: it needs his own publishing key, and publishing makes the listing public.
- **The campaign clock.** Krish's ruling. Until it starts, first trusted reads, returns and net sign-ups against the campaign targets stay unmeasured. Once it starts, its 30 days run whether or not anyone is being invited.
- **The Founding 200 page.** Built in the app and paused until its bot check is set up. Krish's move ([NOW.md](../NOW.md)).
- **The source of people, and the page results on each note.** A session's move, in Phase 2 of [GET-GOING.md](GET-GOING.md).
- **The reader check.** Built, and never run on a note that was sent. It stays "too early" until 20 sent notes are a week old and at least 3 have replies.
- **The next source review.** A session's move by 18 January 2027. From 25 January every run holds until it is done ([SOURCE-REGISTER.md](SOURCE-REGISTER.md)).
