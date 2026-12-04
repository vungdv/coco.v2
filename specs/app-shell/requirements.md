# App shell: requirements

## Introduction

The app shell is everything around the features of Bếp Phương Bắc's order screen: loading the configuration and connecting to the backend, the language switch, health and connection status, short messages (toasts), and the shared services (network calls, telemetry, page layout) that carry most of the cross-cutting quality requirements in `docs/architecture/quality/`. Every other capability runs inside it.

- **Users:** the owner, who deploys the app and checks that it reaches the Backend; the chef and helpers, who read every screen in their own language.
- **Source of truth:** coco at commit 757badda (App.vue, lib/supabase.ts, i18n/, styles.css) and spec.md §5.4, §7, §7.1. Where they disagree, the code wins (ADR-0002).
- **Constraints:** configuration comes from the deployment, never from the code (Q-SEC-4); the standard web platform only (ADR-0003); one set of specs for both spikes (ADR-0004).
- **Non-goals:** changing the Backend's data model (ADR-0001); sending telemetry anywhere (ADR-0008).

## Glossary

- **App_Shell**: the page, its configuration, the footer and the shared services (backend, languages, network calls, telemetry).
- **Backend**: the Supabase project (database, sign-in and live changes). Its data model is owned by coco and does not change.
- **Config**: the Backend address and its public key, supplied by the deployment (never written in the code).
- **Locale**: the active UI language, Vietnamese or English.
- **Toast**: a short message at the bottom of the screen that screen readers announce.
- **Toast_Time**: how long a Toast stays; long enough to read one short sentence.
- **Business_Day**: a calendar date in Vietnam time.

## Requirements

### Requirement 1: Configuration

**User Story:** As the owner, I want the app to connect to the Backend the deployment names, and to say so plainly when it names none, so that the kitchen only ever sees real data.

#### Acceptance Criteria

1. WHEN the App_Shell starts, THE App_Shell SHALL read the Config supplied by the deployment and connect to the Backend it names.
2. IF the Config has no Backend address or no key, THEN THE App_Shell SHALL say that the app is not configured and SHALL NOT call any Backend.

### Requirement 2: Language

**User Story:** As a chef or helper, I want the screen in Vietnamese or English, so that everyone in the kitchen can read it.

#### Acceptance Criteria

1. WHEN the App_Shell starts, THE App_Shell SHALL choose the Locale saved on the device, else the first of the browser's preferred languages that is Vietnamese or English, else English.
2. THE App_Shell SHALL show an "EN" / "VI" switch in the footer of every screen, including the sign-in screen.
3. WHEN the user taps "EN" or "VI", THE App_Shell SHALL show every visible text in that Locale without reloading the page.
4. WHEN the user taps "EN" or "VI", THE App_Shell SHALL remember the Locale on the device.
5. WHEN the user taps "EN" or "VI", THE App_Shell SHALL tell the browser and screen readers the page's new language.
6. THE App_Shell SHALL show dates in the conventions of the active Locale and in Vietnam time.
7. THE App_Shell SHALL show times of day on the 24-hour clock, as hours and minutes (e.g. 07:15), in both Locales.
8. THE App_Shell SHALL NOT translate order data (customer names, messages).

### Requirement 3: Mobile layout

REMOVED 2026-12-04: moved to Q-UX-1 and Q-UX-2 in `docs/architecture/quality/interaction.md` (ADR-0010). The ID is retired and is not reused.

### Requirement 4: Health and connection status

**User Story:** As the owner, I want to see whether the app can reach the Backend, so that I know where a problem comes from.

#### Acceptance Criteria

1. WHEN the user opens the health link, THE App_Shell SHALL say whether it reaches the Backend or cannot reach it.
2. WHILE the user is signed in to the Backend, THE App_Shell SHALL show in the footer whether the Backend answered when the app started.

### Requirement 5: Toasts

**User Story:** As a user, I want short feedback when something I did failed, so that I can try again.

#### Acceptance Criteria

1. WHEN a feature asks for a Toast, THE App_Shell SHALL show its text and have screen readers announce it.
2. WHEN the Toast_Time has passed since a Toast was shown, THE App_Shell SHALL hide it.
3. WHEN a second Toast is asked for while one is shown, THE App_Shell SHALL replace the first one and show the new one for a full Toast_Time.

### Requirement 6: Resilient network calls

REMOVED 2026-12-04: moved to Q-REL-1 in `docs/architecture/quality/reliability.md` (ADR-0010). The ID is retired and is not reused.

### Requirement 7: Observability

REMOVED 2026-12-04: moved to Q-MNT-1 in `docs/architecture/quality/maintainability.md` (ADR-0010). The ID is retired and is not reused.

### Requirement 8: Size budget

REMOVED 2026-12-04: moved to Q-PERF-1 in `docs/architecture/quality/performance.md` and Q-MNT-3 in `docs/architecture/quality/maintainability.md` (ADR-0010). The ID is retired and is not reused.


## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1 |
| Compatibility | Q-CMP-1, Q-CMP-2 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3 |
| Reliability | Q-REL-1 (implemented here, in `http`) |
| Security | Q-SEC-4 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 (Q-MNT-1 is implemented here, in `telemetry`) |
| Flexibility | Configuration comes from the deployment (1.1, Q-SEC-4) |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
