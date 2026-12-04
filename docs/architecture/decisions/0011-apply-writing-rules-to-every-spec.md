# ADR-0011: Apply the writing rules to every spec, and give the talk bar's swipe to voice-commands

- Status: accepted
- Date: 2026-12-04

## Context and Problem Statement

ADR-0010 set up the map, the quality catalogue and the ADRs, but a review against WRITING-RULES found gaps in the capability specs:

- Delivery plans were split by layer ("Domain", "Store", "UI"), not into vertical slices (§5, AGENTS.md P2.1).
- The 25010 walks left out Functional suitability, and they left Compatibility "not stated" instead of adding it to `quality/` (§4).
- Privacy had a risk (RISK-2) but no quality requirement, and no baseline law.
- Tests were listed by old-spec tags (S1, W16), so a criterion could not be traced to its tests (§3, §7).
- Walk-in 1.1 and 1.2 described the talk bar, which belongs to voice-commands, and walk-in's plan changed the talk bar's code (AGENTS.md P2.2).
- Voice-commands 4.1 restated orders 2.5, which voice-commands does not implement.

## Considered Options

- Fix each gap in place, and move the swipe to the capability that owns the talk bar.
- Keep the swipe in walk-in and treat the talk bar as shared.

## Decision Outcome

Chosen option: **fix in place, and move the swipe**. The talk bar, its Swipe_Threshold and its gestures are voice-commands'. Walk-in starts at the published `bpb:walk-in-name` event.

### Delta

| Capability | Change |
|---|---|
| `quality/` | ADDED `compatibility.md`: Q-CMP-1 browsers, Q-CMP-2 shared origin with coco, Q-CMP-3 other writers of orders. ADDED Q-SEC-6 personal data, with Vietnam's Law on Personal Data Protection as the baseline. MODIFIED Q-UX-3: affects all capabilities. MODIFIED RISK-2, RISK-5, RISK-6. |
| voice-commands | ADDED 5.1 (was walk-in 1.1), 5.2 (was walk-in 1.2). REMOVED 4 (its one criterion, 4.1): restated orders 2.5. The ID is retired, not reused. |
| walk-in | MODIFIED 1.1: walk-in receives the name and no longer detects the swipe. REMOVED 1.2 → voice-commands 5.2. The ID is retired, not reused. Swipe_Threshold leaves its glossary and tuning values. |
| all seven | MODIFIED: Introductions name users, source of truth, constraints and non-goals. 25010 walks add Functional suitability and Compatibility. `design.md` Testing Strategy maps tests to criterion IDs and names criteria with no test. `tasks.md` is re-sliced vertically, with every criterion delivered by a task. Designs cite their own criteria as `1.2`, not `R1.2`. |
| app-shell | MODIFIED design: the events table lists `bpb:row-result` and `bpb:walk-in-name`. |

### Consequences

- Good: every criterion traces to a task and to a test, or is named as untested. Each capability's plan stays inside its own folder.
- Bad: walk-in is unavailable wherever voice is off (voice-commands 1.1), and it has no keyboard way in (RISK-6).
