# Risks and technical debt (arc42 §11)

Quality gaps that are known but not yet met. Review this list at each milestone, after an incident, and when a new integration, data type or regulation arrives (WRITING-RULES §4).

| ID | Gap | Why it matters | Linked | Next step |
|---|---|---|---|---|
| RISK-1 | No OWASP ASVS level chosen, and no STRIDE threat model | Security requirements have no agreed depth | Q-SEC-* | Choose a level (L1 is the floor). Model threats on the Backend contracts. |
| RISK-2 | Customer names and order messages are personal data, but their handling is not assessed under Vietnam's Law on Personal Data Protection (No. 91/2025/QH15) | Retention, access and copies cached on phones (`localStorage`) may not comply. Browser speech recognition may send audio to the browser vendor's servers (order-notes, voice-commands). | Q-SEC-6, Q-SEC-1, Q-SEC-5 | Assess with the owner: retention, consent, clearing the cache on sign-out, where speech is processed |
| RISK-3 | No SLIs, SLOs or error budget for availability or latency, including the Assistant's pick-up time | "Fast" and "reliable" can't be measured or alerted on | Q-REL-*, Q-PERF-2 | Define SLIs from the telemetry counters once they are exported |
| RISK-4 | Telemetry never leaves the phone | Production problems can't be followed | Q-MNT-1, ADR-0008 | Add the OTLP exporter |
| RISK-5 | Supported browsers and versions are not stated, though Safari needs workarounds (`AbortSignal.any`, speech restarts) | Compatibility is untested beyond Playwright's engines | Q-CMP-1 | State the browsers and versions used in the kitchen in Q-CMP-1, and run e2e on each |
| RISK-6 | No automated accessibility audit. The talk bar's hold and swipes have no stated keyboard way, so walk-in can't be reached without a pointer. | WCAG 2.2 AA is claimed but checked only in part | Q-UX-2, Q-UX-3 | Add an automated audit to e2e. Decide the keyboard way for the talk bar (voice-commands 1, 5). |
| RISK-7 | No automated check for imports across capabilities, data in `innerHTML`, or committed secrets | These rules hold by review only | Q-MNT-2, Q-SEC-3, Q-SEC-4 | Add lint rules and secret scanning to CI |
| RISK-8 | Several quality scenarios have no automated test: request timeout, offline, reload when visible, tick rollback, the walk-in 1-second target. Designs list e2e cases (S10 rollback, offline banner, failure injection) that the suite doesn't have. | The scenarios are claimed but unverified | Q-REL-1, Q-REL-3, Q-REL-4, Q-REL-5, Q-PERF-2 | Add the tests, or mark the scenario unverified in its design |
