# ADR-0009: No demo mode; unit tests fake the Backend, integration runs on Supabase Local

- Status: accepted
- Date: 2026-12-04

## Context and Problem Statement

A demo mode with fake data made the app behave differently from production, and tests passed on code paths the kitchen never runs. Local development must not touch the production project.

## Considered Options

- No demo mode. Unit tests replace the `Backend` facade, and integration tests run against Supabase Local with coco's migrations at a pinned commit.
- Keep the demo mode for development and tests.
- Test against a shared hosted Supabase project.

## Decision Outcome

Chosen option: **no demo mode, plus Supabase Local**. This follows AGENTS.md P1.3 (testing alignment) and P1.4 (dev-prod parity). Only the deployed site is configured with the production project. Without config, the app says it is not configured (app-shell 1.2).

### Consequences

- Good: GoTrue, PostgREST, RPCs, RLS and Realtime are the real ones in tests (Q-MNT-4).
- Bad: development and CI need Docker.
