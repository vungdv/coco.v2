# Criteria for the build choice (ADR-0004)

How we choose between spike A (no build) and spike B (thin build) for a project we expect to keep for years. ADR-0004 says the choice is made from measurements. This file says which measurements count, how each one is taken, and how they add up to a decision.

The criteria come from two lists of concerns:

- **Production** (§4): what users and the business feel when the app runs.
- **Development** (§5): what the team feels over the years.

The criteria, the weights and the scoring rules are fixed **before** anyone measures. Git history shows they came first.

## 1. Context profile

These facts set the weights and the thresholds below, as [WRITING-RULES §5.1](../WRITING-RULES.md#51-criteria-for-a-decision) says. The catalogue is ISO/IEC 25010 for production and SPACE, DORA and OpenSSF for development.

| Fact | Effect on the criteria |
|---|---|
| Internal app: a few kitchen staff, known by name, who can be asked to update their phones | Compatibility is a gate on the browsers they use (Q-CMP-1), not a score. Cost isn't scored. |
| Phones in a kitchen, often on a weak signal | First view on slow 4G (P-1) has the highest production weight |
| Customer names and order messages are personal data | Privacy and security are gates (G-3, G-4), and what reaches the browser is scored (P-4, P-5) |
| The project should last years, with small teams joining and leaving | Development carries 75 of 100 points, with understandability first (D-1 to D-3) |
| AGENTS.md P1: standards first; ADR-0003: web platform only | Concepts to learn (D-2), cost to leave (D-14) |
| Same specs, same backend contracts for both options | Correctness, reliability, accessibility and testability tie by design, so gates check them (§3) |

If a fact changes, for example the app goes public for customers, set the weights again before measuring again.

## 2. Rules that keep the criteria independent

1. **Measure results, not means.** A criterion names a result that a team or a user feels, such as time to the first change or packages to patch. It never names a feature of one approach, such as "has no build step" or "has types". A spike earns a score only through what that feature leads to.
2. **Same task, same setup.** Both spikes get the same task, machine, network profile, Supabase Local stack and person profile.
3. **Automate first.** Where a script can take the measurement, `scripts/scorecard.mjs` takes it in CI and publishes the raw value. A person scores only what a script can't.
4. **Trials with people are counterbalanced.** The same person never does the same task on both spikes. Half the people start with A and half with B. Observers don't help; they write down each time the person gets stuck and why.
5. **Fixed anchors.** Every scored criterion has anchors for 1, 3 and 5. A score of 2 or 4 lies between two anchors.
6. **Gates come before scores.** A spike that fails a gate is out, whatever its total.
7. **Publish the raw data.** The scorecard shows each raw value next to its score, so anyone can check it.

## 3. Gates or scores

Both spikes are built from the same specs and quality scenarios. Where a concern is fully covered by them, A and B tie by design, so a **gate** checks that neither falls short. A concern gets a **score** only where the approach can change the result.

**Gates (pass or fail):**

| ID | Gate | How it is checked |
|---|---|---|
| G-1 | The shared e2e suite passes on Chromium and WebKit | `npm run test:e2e` |
| G-2 | First-view JS is within the budget (Q-PERF-1, M5: 150 KB gzipped) | Size check in CI |
| G-3 | Every quality scenario in [quality/](quality/) can still be met | Review against each Q- ID |
| G-4 | No secret other than the public anon key appears in what is deployed | Secret scan of the deployed files |

## 4. Production concerns (weight 25)

**How each concern is judged:**

| Concern | Judged by | Why |
|---|---|---|
| Correctness | G-1 | Same specs and same e2e suite |
| Security | G-4, P-4, P-5 | What reaches the browser and what policy it can run under can differ |
| Privacy | G-3 (Q-SEC-5, Q-SEC-6) | Same data, same storage |
| Performance | G-2, P-1 | How code is loaded can differ |
| Reliability | G-3 (Q-REL-*) | Same stores and retry logic |
| Usability and accessibility | G-3 (Q-UX-*) | Same elements and markup |
| Compatibility | G-1, G-3 (Q-CMP-*) | Same browser features. Each spike's own extras are covered by G-1. |
| Operability | P-2, P-3, P-6 | Deploys, config and caching can differ |
| Cost | Not scored | Both are static files on the same host and use the same Supabase calls |

**Scored criteria:**

| ID | Concern | Criterion | Weight | How it is measured | 5 | 3 | 1 |
|---|---|---|---|---|---|---|---|
| P-1 | Performance | **First view on a weak signal:** time until the orders show on slow 4G with a cold cache | 8 | Lighthouse mobile in CI, plus scenario S30 on a real phone | ≤ 2.5 s (LCP "good") | ≤ 4 s | > 4 s |
| P-2 | Operability | **Return visit after a deploy:** no stale code, and little to download again | 3 | Deploy a one-line change, reload on the phone, count the bytes downloaded | Only the changed file | Everything, but correct | Stale code runs |
| P-3 | Operability | **One artifact for every environment:** the same files go to staging and production, and only config changes | 3 | Deploy the staging artifact to production with prod config | Yes | Rebuild, same commit | Code change needed |
| P-4 | Security | **Strict CSP:** the deployed page runs under a CSP with no `unsafe-inline` and no `unsafe-eval` | 4 | Deploy with a strict CSP; e2e passes with no CSP violations | Passes as is | Passes with hashes or nonces kept by hand | Can't pass |
| P-5 | Security | **Provenance:** we can prove that the deployed third-party code matches a published release | 4 | Check integrity (lockfile hashes, SRI or a checksum script) | Checked in CI | Checked by hand | Can't be checked |
| P-6 | Operability | **Time to roll back:** from "the last deploy is broken" to the previous version live | 3 | Drill, timed | ≤ 5 min | ≤ 30 min | > 2 h |

## 5. Development concerns (weight 75)

**How each concern is judged:**

| Concern | Judged by |
|---|---|
| Understandability | D-1, D-2, D-3 |
| Changeability | D-4, D-5 |
| Feedback speed | D-6, D-7 |
| Testability | Q-MNT-4 under G-3. Both spikes fake the same `Backend` facade and run the same e2e suite. |
| Dependencies | D-8, D-9, D-10 |
| Delivery | D-11, D-12 |
| Knowledge kept | Not scored. The specs, ADRs and this view are shared and don't depend on the approach (ADR-0004). |
| Hiring | D-13 |
| Cost to change course | D-14 |

**Scored criteria:**

| ID | Concern | Criterion | Weight | How it is measured | 5 | 3 | 1 |
|---|---|---|---|---|---|---|---|
| D-1 | Understandability | **Time to understand:** trace one flow, from tapping *delivered* to the RPC and back to the screen | 12 | Trial T2, timed, with stuck points written down | ≤ 20 min, 0 stuck | ≤ 1 h, ≤ 2 stuck | > 2 h |
| D-2 | Understandability | **Concepts to learn:** concepts outside HTML, CSS, JS and the DOM that a newcomer had to look up | 7 | Counted during T2 and T3 | 0–1 | 2–4 | ≥ 6 |
| D-3 | Understandability | **Time to find a bug:** find and fix a seeded bug from a chef's report | 6 | Trial T4, timed. The same logic bug is seeded in both spikes. | ≤ 30 min | ≤ 2 h | > 1 day |
| D-4 | Changeability | **Time to the first change:** build a small feature from its spec, with its test | 10 | Trial T3, timed until the reviewer approves | ≤ 2 h | ≤ 1 day | > 2 days |
| D-5 | Changeability | **Size of a change:** files and lines touched for the same feature | 4 | `git diff --stat` per spike for each feature built in both | Within 10 % of the smaller one | Within 30 % | > 50 % more |
| D-6 | Feedback speed | **Mistakes caught before runtime:** of 10 seeded contract mistakes (wrong field name, wrong RPC argument type, missing null check), how many a check that runs on every PR catches | 8 | Seed the same 10 mistakes in each spike and run that spike's CI | ≥ 9 | 5–8 | ≤ 4 |
| D-7 | Feedback speed | **Local loop:** time from saving a file to seeing the type check and unit test results | 2 | Timed on the trial machine, warm | ≤ 5 s | ≤ 30 s | > 2 min |
| D-8 | Dependencies | **Third-party code to trust:** packages that run in CI or ship to the browser, transitive packages included | 5 | `npm ls --all` count, plus vendored files | ≤ 5 | ≤ 50 | > 150 |
| D-9 | Dependencies | **Time to patch:** from a published CVE in supabase-js to a deployed fix | 5 | Drill: upgrade supabase-js by one patch version, timed until it is deployed | ≤ 30 min | ≤ 2 h | > 1 day |
| D-10 | Dependencies | **Rot test:** check out a commit that is 12 months old and run the tests and the app | 3 | Repeat yearly. Until the first year has passed, count the breaking major releases of every tool in the last 24 months. | 0 changes needed | ≤ 1 h of fixes | > 1 day |
| D-11 | Delivery | **Setup time:** from a clean machine to the app running and the tests passing | 4 | Trial T1, timed. Docker is installed beforehand. | ≤ 15 min, no help | ≤ 1 h or one question | > half a day |
| D-12 | Delivery | **Push to live:** CI time from a push to `main` until the spike is deployed | 2 | CI timings, median of the last 10 runs, this spike's jobs only | ≤ 3 min | ≤ 10 min | > 20 min |
| D-13 | Hiring | **Hiring pool:** share of front-end job ads that ask for every skill the spike needs | 4 | List the spike's skills beyond HTML, CSS, JS and Supabase. Check them against a fixed sample of 50 front-end ads in Vietnam, taken on one date. | ≥ 80 % | ≥ 50 % | < 25 % |
| D-14 | Cost to change course | **Cost to leave:** effort to move to the other approach later | 3 | Estimate in days from the size of the diff between the spikes, then check it by converting one capability | ≤ 2 days | ≤ 1 week | > 2 weeks |

## 6. Trials with people

| Trial | Task | Done when |
|---|---|---|
| T1 | Clone, follow the README, run the app and every test | The app shows the orders and all tests pass |
| T2 | Trace "tap *delivered*" from the element to the RPC and back to the screen. Write the path as a list of files. | The observer checks the list against the real path |
| T3 | Build one small requirement taken from a spec that isn't built yet (for example one criterion of order-notes) | Its test passes and the reviewer approves |
| T4 | Fix the seeded bug from a short report written in a chef's words | The fix passes the test that the bug broke |

- **People:** at least 2 per spike. Choose developers who know HTML, CSS and JS and have worked with neither spike. If there aren't enough people, a fresh AI coding agent with no context may stand in, as long as its scores are kept separate.
- **What is recorded:** start and end times, each stuck point with its reason, each concept they looked up (for D-2), and one free sentence from the person.

## 7. From scores to a decision

1. Check the gates. A spike that fails a gate is out.
2. Weighted total = Σ (score × weight) / 5, out of 100. Production gives up to 25 points and development up to 75.
3. A spike wins when its total is at least 5 points higher.
4. **Ties** (a gap under 5 points): the spike with the higher development total wins. If that also ties, the higher production total decides.
5. A follow-up ADR records the result, cites the published scorecard and supersedes ADR-0004.
6. The criteria stay after the decision. Run P-1, D-8, D-9 and D-10 again each year. If the chosen spike drops below 3 on any of them, add a risk in [risks.md](risks.md).

## 8. What is measured today

| Criterion | Source | State |
|---|---|---|
| G-1, G-2, D-8 (part), P-1 (part) | `scripts/scorecard.mjs`, `reports/e2e.json` | Automated. The published scorecard is from 2026-12-04 and needs a new run. |
| D-5, D-12 | Git history of the spikes, CI timings | Can be taken now |
| D-1 to D-4, D-11 | Trials T1–T4 | Not started |
| P-2 to P-6, D-6, D-7, D-9, D-10, D-13, D-14 | Drills, desk checks and checks to add to CI | Not started |
