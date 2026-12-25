# North Star

Status: Current
Owner: Krish Raja
Last verified: 2026-12-25

> By 31 December 2026, the Founding 200 targets are met for real: 75 builders with a first trusted read and 30 returning, each earned by a useful product test or a rich named invitation, never a list.
>
> By March 2027, this engine can trace every production agent behind Legibility's North Star to the channel that earned it, and puts the next week's effort where settled mainnet revenue comes from.

Set by Krish on 18 October 2026. It is not reached yet. It is what every session in this repository works toward.

This repository serves [Legibility's North Star](https://github.com/krishanraja/legibility/blob/main/docs/NORTH_STAR.md). The lines above are this repository's part of it.

Serves: the goal "He owns a group of companies built to last for generations", which is one of Krish's goals (they are kept in ai-harness `state/goals.yaml`). It finds customers for Legibility, a service that gives AI tools product facts they can trust and is one of Krish's four smaller products, which have to run by themselves. The goal comes from this line of his Ikigai, which is his written purpose, in his own words: "What the company is worth, sold or held."

Job: find people who build AI tools, and invite each one by name to try Legibility.

## The number

**Builders making trusted reads every week**: 300 by 29 March 2027, on a front-loaded weekly ladder. Checkpoints: 25 Jan 2027: 17; 1 Mar 2027: 97; 29 Mar 2027: 300.

```yaml north-star-metric
metric: "Builders making trusted reads every week"
unit: count
direction: up
target: 300
deadline: 2027-03-29
ladder_shape: front-loaded
source: "Supabase legibility: weekly active keys with a trusted read, excluding Krish's own"
status: active
ladder:
  - [2026-10-26, 1]
  - [2026-11-02, 5]
  - [2026-11-09, 10]
  - [2026-11-16, 19]
  - [2026-11-23, 33]
  - [2026-11-30, 55]
  - [2026-12-07, 88]
  - [2026-12-14, 135]
  - [2026-12-21, 203]
  - [2026-12-28, 1]
  - [2027-01-04, 3]
  - [2027-01-11, 6]
  - [2027-01-18, 11]
  - [2027-01-25, 17]
  - [2027-02-01, 25]
  - [2027-02-08, 36]
  - [2027-02-15, 51]
  - [2027-02-22, 71]
  - [2027-03-01, 97]
  - [2027-03-08, 131]
  - [2027-03-15, 174]
  - [2027-03-22, 230]
  - [2027-03-29, 300]
```

Missed date: 28 December 2026. On 25 December the last reading was 0 builders, last read on 14 November 2026. The number keeps its size and the date moves 13 weeks on, to 29 March 2027 (Ruling, Krish, 2026-12-25: "Keep it, new date"). The weekly steps start again on 28 December 2026, and the weeks already past keep their old targets. The sentence at the top keeps his words of 18 October; its date moves with the number.

Urgency (U1 to U5) is worked out every week from where the number stands against that week's target, by [the harness contract](https://github.com/krishanraja/ai-harness/blob/main/contract/north-star-metric.md). Set by Krish on 23 October 2026.

## How to use it

- Read it before any work, every session.
- Before you start, say which part of it the task moves. If the task moves nothing toward it, say so first and let Krish decide.
- Prefer the work that moves it furthest, and close each session by noting what moved.
- Only Krish changes this file. Record his ruling in the commit body as `Ruling (Krish, YYYY-MM-DD): ...`.
- When it is reached, say so and ask Krish for the next one.
