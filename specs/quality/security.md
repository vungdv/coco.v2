# Security (ISO/IEC 25010)

Baseline: OWASP ASVS, level not chosen yet, and no STRIDE threat model yet (RISK-1). Privacy: Vietnam's personal data protection law (Q-SEC-6, RISK-2).

### Q-SEC-1: Only staff read or change orders

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Anyone with the link, or a signed-in user without the staff role | Reads orders or sends an order command | Production | The Backend refuses through row level security on the JWT's `app_metadata.role`. The app shows sign-in or "no access". | No order data or change reaches a non-staff session |

**Affects:** auth 1, orders, row-commands, order-notes, walk-in, voice-commands · **Verified by:** e2e: a non-staff user sees "no access" and no orders are read (auth 1.4) · **Baseline:** ASVS authorization; RLS is coco's (ADR-0001)

### Q-SEC-2: Sign-in uses the standard only

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Staff | Signs in, accepts an invite, recovers a password, or stays signed in for a shift | Production | Supabase Auth does the work: password grant, refresh tokens, JWT | No auth or crypto code outside the `AuthPort` adapter |

**Affects:** auth 1–4 · **Verified by:** review · **Baseline:** OAuth 2.0, JWT (AGENTS.md P1.2)

### Q-SEC-3: Untrusted text is never markup

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Zalo, the Assistant or staff | A name, message, note or transcript contains HTML or script | Normal use | The text is shown as text (`<template>` + `textContent`) | No data reaches `innerHTML` |

**Affects:** orders 2, row-commands 5, order-notes 3, walk-in 2, voice-commands 3 · **Verified by:** review only (RISK-7) · **Baseline:** ASVS output encoding

### Q-SEC-4: No secrets in the code or the browser

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Developer or CI | Builds or deploys the app | Any | The Backend address and public key come from the deployment. The service-role key exists only in tests against Supabase Local. | No key or secret is committed to the repo |

**Affects:** app-shell 1 · **Verified by:** review only (RISK-7) · **Baseline:** 12-factor config (AGENTS.md P1.2), ADR-0009

### Q-SEC-5: One app never shows another app's cached orders

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A phone that used coco, spike A and spike B | Opens one of them | All three share the origin `vungdv.github.io` | The orders cache is keyed by page path | No app reads another app's cache |

**Affects:** orders 4.1 · **Verified by:** review (app-shell design, Storage) · **See also:** Q-CMP-2

### Q-SEC-6: Customers' personal data is handled lawfully

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A customer | Their name, order messages and notes are shown to staff, cached on staff phones, and spoken into the browser's speech recognition | Production, in Vietnam | Personal data is used only to cook and deliver the order, and is kept and shared only as the law allows | Not set: needs the owner's assessment (RISK-2) |

**Affects:** orders 4.1 (cache), order-notes 2.1 and voice-commands 1.2 (speech), walk-in 1 (names) · **Verified by:** none yet (RISK-2) · **Baseline:** Vietnam's Law on Personal Data Protection (No. 91/2025/QH15)
