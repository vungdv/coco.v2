# ADR-0001: Rebuild only the front end and keep coco's data model

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

coco (Vue 3) works in production, and Zalo, the Assistant and staff already write orders through its Supabase project. We want a front end that is easier to understand. Should the redesign also change the backend?

## Considered Options

- Rebuild the front end only and use coco's Supabase project as it is.
- Rebuild the front end and the data model together.

## Decision Outcome

Chosen option: **front end only**. Other systems depend on the data model, and changing it would widen the change across contexts.

### Consequences

- Good: every capability's published contracts (tables, RPCs, Realtime, RLS) already exist and are tested in coco.
- Bad: a front-end need that the model can't serve has to go to coco as a separate change. This repo never runs migrations.
