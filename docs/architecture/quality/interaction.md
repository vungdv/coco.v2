# Interaction capability (ISO/IEC 25010)

Baseline: WCAG 2.2 AA, plus SC 2.5.5 Target Size (Enhanced) by choice. No automated audit yet (RISK-6).

Glossary: **Smallest_Phone** is the narrowest phone screen the kitchen uses. Values are in `app-shell/2.design.md`, Tuning Values.

### Q-UX-1: One hand, any screen

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A chef holding a phone | Uses any screen | Any width from the Smallest_Phone to a desktop; iPhone with a notch | Content fits without scrolling sideways. It is a centred phone-width column on wide screens, and stays clear of the notch, the corners and the home indicator. Focusing a text input doesn't zoom the page. | No horizontal scroll at any checked width |

**Affects:** all capabilities · **Verified by:** e2e at each of `CHECKED_WIDTHS` · **From:** app-shell 3.1, 3.2, 3.3, 3.5, 3.6

### Q-UX-2: Targets fit a working thumb

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A chef with busy or wet hands | Taps a button or checkbox | Kitchen | The tap hits the intended control | Every button and checkbox meets WCAG 2.2 SC 2.5.5 |

**Affects:** all capabilities · **Verified by:** review of `--target` (RISK-6) · **From:** app-shell 3.4

### Q-UX-3: Screen-reader and keyboard users can do the same things

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A screen-reader or keyboard user | Uses any screen | Any | Every control has a name. Status messages and errors are announced. Every gesture has a keyboard way. | WCAG 2.2 AA, notably SC 2.1.1, 4.1.2 and 4.1.3 |

**Affects:** all capabilities; stated in orders 5.6, row-commands 1.8, auth 2.5 and app-shell 5.1. The talk bar's hold and swipes (voice-commands 1, 5) have no stated keyboard way (RISK-6). · **Verified by:** e2e: the keyboard button opens the tray (row-commands 1.8), and a wrong password is reported (auth 2.4); no full audit (RISK-6)

### Q-UX-4: A slip never loses an order

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A busy chef | Taps or drags by accident | Kitchen | Cancel and delete need a second tap. A vertical drag scrolls and never opens the tray. Sliding left cancels a recording. Nothing is saved without Save. | No order changes without a deliberate second action |

**Affects:** row-commands 1.3, 2.7, 3; voice-commands 1.5–1.6; order-notes 2.2, 2.4, 3.8; walk-in 2.6, 3.9 · **Verified by:** unit and e2e: two-tap cancel, vertical drag, slide-left cancel, "Say again" · **Baseline:** ISO/IEC 25010 user error protection
