# The shop buyer

> **Read this first (30 December 2026).** On 29 December 2026 Krish ruled that Legibility sells dated,
> signed evidence of what shop pages showed, for disputes and audits, on a monthly subscription
> ([the product's North Star](https://github.com/krishanraja/legibility/blob/main/docs/NORTH_STAR.md)).
> Pay per call is parked. The product now names payments, fraud and operations leads and the people who
> answer card disputes as its buyer. The buyer below, online sales leads, is the ruling of 26 December.
> Which one this engine uses is a question for Krish. Do not save the words below before he answers.

Status: Built behind the hold, 26 December 2026. Nothing here runs until Krish saves the words below in Control Center and releases the engine.

Krish was asked on 26 December 2026: "Should the Legibility engine treat online sales leads at mid-sized and large retailers not on Shopify, and their agencies, as its buyer, and build its invitation and sales steps for them while it stays on hold?" He typed: "yes, treat them as the buyer and build the steps".

The business, as the product's own plan describes it: Legibility sends its own AI shopper, which gives its real name, to online shops. AI agents can ask free where that shopper could and could not buy. A shop pays to see where shoppers stop on its own site, beside its rivals. None of that is live. The plan is `docs-internal/ai-shopper.md` in krishanraja/legibility, on the branch `claude/eager-euler-42yvbw`.

## Ruled, and saved

The buyer this engine works for is the one saved in Control Center, on Engines, then Buyers. That is still the earlier buyer: commercial leaders at companies that buy product data. Only Krish saves it. `buyerKind` in `src/lib/shop-buyer.mjs` reads which one is saved:

| Saved row | What the engine does |
|---|---|
| Saved before his ruling | The earlier buyer. Everything works as it did, and a person at a shop is held as `pool_not_for_saved_buyer` |
| Saved since, and names retailers "not on Shopify" | The shop buyer. A person from the earlier buyer's groups is held the same way |
| Saved since, in other words | Held as `buyer_not_recognised`, and Krish is asked which buyer it is |

## The words for Krish to save

Proposed, not saved. Each line is one field on the Buyers page. The places field is left as it is, because he has not said where these shops are.

- **Who:** Online sales leads at mid-sized and large retailers whose online shop is not on Shopify, and the agencies that run those shops for them.
- **Buyer titles:** Head of Ecommerce, Ecommerce Director, Director of Ecommerce, VP Ecommerce, Head of Online, Head of Digital Commerce, Chief Digital Officer, Ecommerce Account Director
- **Seniority:** C-suite, VP, Head of, Director
- **Companies:** Retailers with 50 or more staff that sell to shoppers from their own online shop, on something other than Shopify. Agencies that build or run such a shop for a retailer.
- **They buy when:** An AI shopper is stopped on their site, they are changing their site or checkout, or they are deciding which AI agents to let in.
- **Not for:** Shops on Shopify, marketplaces, retailers with fewer than 50 staff, companies that do not sell online, and anyone looking for help with search rankings.
- **Notes:** Only a dated visit that is on record may be quoted. The price, and what a shop is offered free, are not decided.

"50 or more staff" is a proposal. Krish said "mid-sized and large" and gave no number; 50 is where the usual official size bands begin to say "medium". "They buy when" is a guess until shops answer. Changing either is his choice, and the engine reads whatever he saves.

Saving these words also changes who Control Center's own daily search for new people looks for, because that search reads the same row. That search is not part of this engine and this engine's hold does not stop it.

## Who fits

`shopFit` in `src/lib/shop-fit.mjs` reads each part from the person's own record. Every fact is a value, the public page it came from and the day it was read, no more than 30 days ago. A part with no such fact is unknown, and an unknown part holds the person as `shop_fit_unknown`. A certain no leaves them out as `shop_does_not_fit`.

| Part | Fits when | Evidence |
|---|---|---|
| Retailer | The shop sells to shoppers from its own site | A page on the shop's own site |
| Size | It has at least the number of staff in Krish's saved words. If they give no number, every size is unknown | A public page that gives the number of staff |
| Not on Shopify | It runs on a named platform that is not Shopify | A public page that names the platform. Finding no sign of Shopify proves nothing, so that stays unknown, and so does a visit that says the platform is unknown |
| Right person | Their present job title is one of the titles in his saved words | A public page that names their job |
| Agency, for a person at one | The agency builds or runs this shop, and the shop itself fits | A public page that says so |

The engine looks none of this up. It reads what a source brings with the person, and no source is attached. No list is bought.

## Questions, prepared and unsent

`config/shop-research.json` holds ten questions for Control Center's research desk, one day's worth: six about the buyer, such as what size "mid-sized" means and which budget a shop would pay from, and four about rivals, such as who already sells shops a test like this. Each says what its answer decides. When part of one shop's fit is unknown, `fitQuestions` in `src/lib/shop-questions.mjs` writes the question that would settle it. It never asks about a person.

Nothing sends any of them. The one door to the desk refuses while the engine is held, and nothing calls it. One day of the desk costs about $0.03, paid by Control Center, so sending them is a later step with its own yes.

The watch on rivals has an empty list (`config/market-watch.json`). Who goes on it comes from the answers, and Krish chooses. A shop being pursued as a customer is never listed, because this repository is public.

## Groups and angles

Two groups of people: `shop`, someone who runs online sales at a retailer, and `agency`, someone at an agency that runs a retailer's shop.

An invitation leads on one of three angles, named in `draft.impact`:

| Angle | What it says |
|---|---|
| `unseen_stop` | A shopper that is stopped shows up nowhere in the shop's own figures. Nobody has measured this, so it has no words until a shop confirms it |
| `own_rules` | The shop's own rules for robots can keep AI shoppers out of the basket, which may not be what the sales team wants |
| `beside_rivals` | The same visit can be made to rival shops, so the shop can see where it stands |

None is measured. An angle is a reason to read on, never a promised result.

## From an invitation to money

Six steps, in `config/revenue-desk.json` under `shop_path`. Every one is blind today, which means unknown, never zero.

| Step | Read from | Why it is blind |
|---|---|---|
| A note Krish sent | Control Center's record of each draft | Nothing has been written, and it does not follow sends yet |
| A reply | The same record | Nothing has been sent |
| A conversation held | His calendar, through the same record | Nobody has been written to |
| A shop sees its own result | Nothing yet | Not open in the product. Waits on what a shop is offered free |
| A shop pays | Nothing yet | Card payment is not open. Waits on the price |
| A shop pays again | Nothing yet | No shop has paid once. Waits on what counts as a success |

## Not decided

Each of these is a named gap. The step that needs it holds, and nothing fills it with a guess.

| Not decided | What holds |
|---|---|
| Legibility's goal, and what counts as a success with a shop | No target, no objective and no band is set for this buyer |
| What a shop is offered free, and the price | `plan_needs_offer`: no two-week plan is written, and the 30-day free trial is never offered to a shop |
| When the product's page goes live | `visits_not_open`: no invitation may quote a visit, and none carries a link ([SHOP-INVITATION.md](SHOP-INVITATION.md)) |
| Whether his 24 December words "autonomous and opportunistic only" allow plans from this engine | The approval steps stay as built, behind the hold |

## What still describes builders of AI tools, and why it stays

| File | Why it stays |
|---|---|
| `docs/NORTH_STAR.md`, `NOW.md` | The goal and its number are Krish's. The number counts builders making trusted reads, so work for shops moves no counted number until he rules |
| `src/stages/measure.mjs`, `src/lib/forecast.mjs`, `src/lib/engine-state.mjs`, `config/forecast.json` | They measure that number |
| `config/policy.json` | The campaign targets in it are Krish's |
| `config/engine-state.json` | The obsessions are his quoted words |
| `src/lib/spec.mjs`, `specs/wave-spec.schema.json`, `docs/OUTREACH-TEMPLATE.md` (first three versions) | The offer and words he approved in October, for the buyer they were written for |
| `docs/COPY-DOCTRINE.md`, `docs/BETA-HANDOFF.md`, `docs/ENGINE-ARCHITECTURE.md`, `docs/BRIEF.md` | The method and history for the earlier buyer, which is still the saved one |
| `config/revenue-desk.json` (`money_path` and the trial gate) | The path to money for the earlier buyer. Shops have their own, `shop_path` |
| `fixtures/`, `contracts/` examples | Invented records of the earlier buyer, which the tests of its rules rest on |

The objectives this engine reports (`activated`, `returning`, `net` and the weekly count) are Control Center's and Krish's, so none was changed or added.
