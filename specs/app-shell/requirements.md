# Requirements Document

## Introduction

The app shell is everything around the features of Bếp Phương Bắc's order screen: loading the configuration, choosing between the real backend and demo data, the language switch, the page layout on a phone, short messages (toasts), and the cross-cutting rules for network calls and observability. Every other feature runs inside it.

Source of truth: coco at commit `757badda` (`web/src/App.vue`, `lib/supabase.ts`, `i18n/`, `styles.css`) and spec.md §5.4, §7, §7.1. Where the old spec and the code disagree, this document follows the code.

## Glossary

- **App_Shell**: the page, its configuration, the footer and the shared services (backend, i18n, network calls, telemetry).
- **Backend**: the Supabase project (Postgres + Auth + Realtime), reached with its URL and anon key. Its data model is owned by coco and does not change.
- **Demo_Mode**: running without a Backend. Data is seeded in `localStorage` and the same contracts (orders list, RPCs, change events) are answered locally.
- **Config**: `{ supabaseUrl, supabaseAnonKey }`, supplied by the deployment (never hard-coded).
- **Locale**: the active UI language, `en` or `vi`.
- **Toast**: a short message at the bottom of the screen with `role="status"`.
- **Trace_Context**: a W3C `traceparent` header (`00-<32 hex>-<16 hex>-01`).
- **Business_Day**: a calendar date in the `Asia/Ho_Chi_Minh` time zone.

## Requirements

### Requirement 1: Configuration and demo mode

**User Story:** As the owner, I want the app to connect to the Backend when it is configured and to show demo data otherwise, so that anyone can try it and the kitchen uses real data.

#### Acceptance Criteria

1. WHEN the App_Shell starts, THE App_Shell SHALL read the Config supplied by the deployment.
2. IF the Config has no `supabaseUrl` or no `supabaseAnonKey`, THEN THE App_Shell SHALL run in Demo_Mode.
3. WHEN the page URL has the query parameter `demo`, THE App_Shell SHALL run in Demo_Mode whatever the Config says.
4. WHILE in Demo_Mode, THE App_Shell SHALL show the text "Showing demo data" above the order list.
5. WHILE in Demo_Mode, THE App_Shell SHALL NOT download the Supabase client library.

### Requirement 2: Language

**User Story:** As a chef or helper, I want the screen in Vietnamese or English, so that everyone in the kitchen can read it.

#### Acceptance Criteria

1. WHEN the App_Shell starts, THE App_Shell SHALL choose the Locale saved on the device, else the first of the browser's preferred languages that is `en` or `vi`, else `en`.
2. THE App_Shell SHALL show an EN/VI switch in the footer of every screen, including the sign-in screen.
3. WHEN the user taps EN or VI, THE App_Shell SHALL re-render every visible text in that Locale without reloading the page.
4. WHEN the user taps EN or VI, THE App_Shell SHALL save the Locale on the device and set `<html lang>` to it.
5. THE App_Shell SHALL format dates with `Intl.DateTimeFormat` in the active Locale (`en-US` or `vi-VN`) and in the `Asia/Ho_Chi_Minh` time zone, and times as 24-hour `HH:mm` in both Locales.
6. THE App_Shell SHALL never translate order data (customer names, messages).

### Requirement 3: Mobile layout

**User Story:** As a chef holding a phone in the kitchen, I want a layout made for one hand on a small screen, so that I can use it while working.

#### Acceptance Criteria

1. THE App_Shell SHALL lay out for widths from 360 px and centre the content with a maximum width of 720 px on wider screens.
2. THE App_Shell SHALL NOT scroll horizontally at widths of 360, 390, 430, 768 and 1280 px.
3. THE App_Shell SHALL make every button and checkbox target at least 44 × 44 px.
4. THE App_Shell SHALL use a font size of at least 16 px in text inputs.
5. THE App_Shell SHALL use `viewport-fit=cover` and keep content inside `env(safe-area-inset-*)`.

### Requirement 4: Health and connection status

**User Story:** As the owner, I want to see whether the app can reach the Backend, so that I know where a problem comes from.

#### Acceptance Criteria

1. WHEN the URL hash starts with `#/health`, THE App_Shell SHALL show "Demo mode (no Supabase configured)", "Supabase connected" or "Supabase unreachable".
2. WHILE the user is signed in to the Backend, THE App_Shell SHALL show "Connected" or "Server unreachable" in the footer, from one read of the `orders` table at start.

### Requirement 5: Toasts

**User Story:** As a user, I want short feedback when something I did failed, so that I can try again.

#### Acceptance Criteria

1. WHEN a feature asks for a Toast, THE App_Shell SHALL show its text with `role="status"`.
2. WHEN 3.5 seconds have passed since a Toast was shown, THE App_Shell SHALL hide it.
3. WHEN a second Toast is asked for while one is shown, THE App_Shell SHALL replace the first one and restart the 3.5 s timer.

### Requirement 6: Resilient network calls

**User Story:** As a chef on an unstable 4G connection, I want network calls to give up and retry predictably, so that the screen never hangs.

#### Acceptance Criteria

1. THE App_Shell SHALL abort every Backend request that has not answered after 10 seconds.
2. WHEN a feature asks for a retried call, THE App_Shell SHALL retry it with exponential backoff (base delay × 2ⁿ) plus random jitter of up to half the delay.
3. IF all attempts fail, THEN THE App_Shell SHALL return the last error to the feature.

### Requirement 7: Observability

**User Story:** As the developer, I want every request and log line to carry a trace id, so that a problem can be followed from the phone to the database.

#### Acceptance Criteria

1. THE App_Shell SHALL send a new Trace_Context header with every request to the Backend.
2. THE App_Shell SHALL write logs as one JSON object per line with `level`, `msg`, `trace_id` and `span_id`.
3. THE App_Shell SHALL count calls, errors and latency per operation in memory.
4. THE App_Shell SHALL NOT send telemetry anywhere yet. Export over OTLP to Grafana Cloud is a future component that plugs into the telemetry module.

### Requirement 8: Size budget

**User Story:** As a chef on a mid-range phone, I want the app to open fast, so that I can see orders right away.

#### Acceptance Criteria

1. THE App_Shell SHALL load at most 150 KB of JavaScript (gzipped) before the order list is shown.
2. THE App_Shell SHALL use no UI framework: only HTML, CSS, JavaScript and Web Components.
