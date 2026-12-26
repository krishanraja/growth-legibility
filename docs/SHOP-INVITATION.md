# The invitation to shops

Status: Proposed, 26 December 2026. Krish has not approved these words, and nothing is written from them until he has.

This is the first note to one named person who runs online sales at a retailer, or who looks after that shop at an agency ([SHOP-BUYER.md](SHOP-BUYER.md)). It is for this buyer only. The template Krish approved on 21 October stays as it is, for the buyer it was written for ([OUTREACH-TEMPLATE.md](OUTREACH-TEMPLATE.md)).

## The words

To someone at the shop:

```text
Subject: AI shoppers

Hi [first name],

At Legibility I've built an AI shopper that goes round online shops the way a customer's assistant would, and writes down where it has to stop. It gives its real name and never pays.

On [day] it went to [company]'s shop, [site], and [stop]. That's one visit by one shopper, and another assistant may get further.

An assistant that follows the same rules stops in the same place, even with a customer behind it.

Is that on purpose?

Krish
```

To someone at an agency, two lines differ:

```text
On [day] it went to [site], one of the shops [company] looks after, and [stop].

Is that what your client wants?
```

`[stop]` is one of two:

| Where the shopper stopped, in the product's words | What the note says |
|---|---|
| Let in | the shop turned it away before it saw a product |
| Basket open to machines | had to stop before the basket, because the shop's own rules keep machines out |

The third paragraph is the `own_rules` angle. It is left out where the shop turned the shopper away, because a refusal may not come from a rule.

Two angles have no words yet. `unseen_stop` would say what a shop's own figures show, which nobody has measured, so it waits until a shop confirms it. `beside_rivals` waits for a reading of rival shops.

The note asks one thing: whether the stop is on purpose. That is the smallest true ask, because nothing can be offered to a shop today.

## How it is filled

`writeInvitation` in `src/lib/shop-invitation.mjs` fills it by rule, for one person at a time. Everything it says about a shop comes from one visit on the product's public record, no more than 7 days old. A draft that says anything else is held as `shop_words_not_from_visit`, so nobody can add a claim by hand.

Only a certain stop is quoted. The product says a step is shut where the shop's own rules say no, or the shop refused. Where its shopper could not find something, it cannot tell, and the note is held as `visit_not_quotable`.

The note makes no offer, names no price and carries no link. What a shop is offered free and what it pays are not decided, and legibility.io still shows the older product.

## Before one can be written

Both are in `config/shop-invitation.json`, and neither is this engine's to change.

1. **The visits are open.** The product's record of visits is live, a person has agreed with at least 19 in 20 of the pages a run called shut, a lawyer has read the plan to publish results about named shops, and Krish has opened it. Until then every note holds as `visits_not_open`.
2. **Krish has approved these words.** His approval is recorded as the digest of the exact words. If a word changes later, the approval lapses and every note holds as `template_not_approved`.

Then each note still needs a saved buyer, a person who fits, a clear contact record, a plan he has approved, and his own yes to the exact words. He sends it himself.

## Not written yet

- **A follow-up, and a request for an introduction.** Only the first note to the person themselves has words.
- **Someone Krish has already reached for Mindmake.** The opening sentences he approved in October describe the older product, so such a person is held as `partner_framing_missing`.

## Voice

The words were drafted from the live `krish-voice` skill and checked with Control Center's `check_voice` as a cold email on 26 December 2026. All four versions pass with no hard fail and no warning. Zero is most like his own writing. Run it again on any changed word before he sees it.

| Filled for | Distance | Words |
|---|---|---|
| A shop, stopped by its own rules | 0.2 | 97 |
| An agency, stopped by the shop's own rules | 0.167 | 104 |
| A shop that turned the shopper away | 0.2 | 75 |
| An agency whose client's shop turned it away | 0.15 | 82 |
