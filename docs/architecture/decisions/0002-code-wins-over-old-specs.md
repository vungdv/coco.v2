# ADR-0002: Where coco's old specs and its code disagree, the code wins

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

coco's specs are versions (`spec.md` … `spec.v4.md`), each changing the one before, so no single file describes the app. Some described behaviour was never built (for example the offline toggle queue, spec.md M7). What is the source of truth for the extracted specs?

## Considered Options

- coco's code at one pinned commit.
- The latest version of coco's specs.

## Decision Outcome

Chosen option: **the code at commit 757badda**, because it is what the kitchen uses today. Each capability's Introduction cites the commit and lists where it differs from the old specs. Old spec IDs (S5, v4 R14, E10…) stay as trace tags.

### Consequences

- Good: the specs describe real behaviour, and the e2e suite can confirm it.
- Bad: intentions that only the old specs recorded are lost unless a capability notes them.
