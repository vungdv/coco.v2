# Requirements Document

## Introduction

The app shell is everything around the features of Bếp Phương Bắc's order screen: loading the configuration, choosing between the real backend and demo data, the language switch, the page layout on a phone, short messages (toasts), and the cross-cutting rules for network calls and observability. Every other feature runs inside it.

Source of truth: coco at commit 757badda (App.vue, lib/supabase.ts, i18n/, styles.css) and spec.md §5.4, §7, §7.1. Where the old spec and the code disagree, this document follows the code.

## Glossary

- **App_Shell**: the page, its configuration, the footer and the shared services (backend, languages, network calls, telemetry).
- **Backend**: the Supabase project (database, sign-in and live changes). Its data model is owned by coco and does not change.
- **Demo_Mode**: running without a Backend. Sample orders are kept on the device, and every feature works the same way as with the Backend.
- **Config**: the Backend address and its public key, supplied by the deployment (never written in the code).
- **Locale**: the active UI language, Vietnamese or English.
- **Toast**: a short message at the bottom of the screen that screen readers announce.
- **Toast_Time**: how long a Toast stays; long enough to read one short sentence.
- **Business_Day**: a calendar date in Vietnam time.
- **Smallest_Phone**: the narrowest phone screen the kitchen uses.
- **Request_Timeout**: how long the App_Shell waits for the Backend before giving up on a request; long enough for a slow 4G answer, short enough that the screen never seems frozen.

## Requirements

### Requirement 1: Configuration and demo mode

**User Story:** As the owner, I want the app to connect to the Backend when it is configured and to show demo data otherwise, so that anyone can try it and the kitchen uses real data.

#### Acceptance Criteria

1. WHEN the App_Shell starts, THE App_Shell SHALL read the Config supplied by the deployment.
2. IF the Config has no Backend address or no key, THEN THE App_Shell SHALL run in Demo_Mode.
3. WHEN the page is opened with a demo link, THE App_Shell SHALL run in Demo_Mode whatever the Config says.
4. WHILE in Demo_Mode, THE App_Shell SHALL tell the user above the order list that the data is demo data.
5. WHILE in Demo_Mode, THE App_Shell SHALL NOT download the Backend's client library.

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
8. THE App_Shell SHALL never translate order data (customer names, messages).

### Requirement 3: Mobile layout

**User Story:** As a chef holding a phone in the kitchen, I want a layout made for one hand on a small screen, so that I can use it while working.

#### Acceptance Criteria

1. THE App_Shell SHALL fit the Smallest_Phone without scrolling sideways.
2. THE App_Shell SHALL NOT scroll sideways on any common phone, tablet or desktop width.
3. WHILE the screen is wider than a phone, THE App_Shell SHALL keep the content in a centred column of phone-like width.
4. THE App_Shell SHALL meet WCAG 2.2 success criterion 2.5.5 Target Size (Enhanced) for every button and checkbox.
5. WHEN the user taps a text input on an iPhone, THE App_Shell SHALL NOT let the browser zoom the page.
6. THE App_Shell SHALL keep content clear of the notch, the rounded corners and the home indicator.

### Requirement 4: Health and connection status

**User Story:** As the owner, I want to see whether the app can reach the Backend, so that I know where a problem comes from.

#### Acceptance Criteria

1. WHEN the user opens the health link, THE App_Shell SHALL say whether it runs in Demo_Mode, reaches the Backend, or cannot reach it.
2. WHILE the user is signed in to the Backend, THE App_Shell SHALL show in the footer whether the Backend answered when the app started.

### Requirement 5: Toasts

**User Story:** As a user, I want short feedback when something I did failed, so that I can try again.

#### Acceptance Criteria

1. WHEN a feature asks for a Toast, THE App_Shell SHALL show its text and have screen readers announce it.
2. WHEN the Toast_Time has passed since a Toast was shown, THE App_Shell SHALL hide it.
3. WHEN a second Toast is asked for while one is shown, THE App_Shell SHALL replace the first one and show the new one for a full Toast_Time.

### Requirement 6: Resilient network calls

**User Story:** As a chef on an unstable 4G connection, I want network calls to give up and retry predictably, so that the screen never hangs.

#### Acceptance Criteria

1. IF the Backend has not answered a request within the Request_Timeout, THEN THE App_Shell SHALL abort it.
2. WHEN a feature asks for a retried call, THE App_Shell SHALL retry it with exponential backoff and random jitter, so that phones that failed together do not retry together.
3. IF all attempts fail, THEN THE App_Shell SHALL return the last error to the feature.

### Requirement 7: Observability

**User Story:** As the developer, I want every request and log line to carry a trace id, so that a problem can be followed from the phone to the database.

#### Acceptance Criteria

1. THE App_Shell SHALL send a new W3C Trace Context with every request to the Backend.
2. THE App_Shell SHALL write each log line as one JSON object.
3. THE App_Shell SHALL put the trace id and span id of the related request in each log line.
4. THE App_Shell SHALL count calls, errors and latency per operation in memory.
5. THE App_Shell SHALL NOT send telemetry anywhere yet. Export over OTLP to Grafana Cloud is a future component that plugs into the telemetry module.

### Requirement 8: Size budget

**User Story:** As a chef on a mid-range phone, I want the app to open fast, so that I can see orders right away.

#### Acceptance Criteria

1. THE App_Shell SHALL load at most 150 KB of JavaScript (gzipped) before the order list is shown (M5).
2. THE App_Shell SHALL use no UI framework: only HTML, CSS, JavaScript and Web Components.
