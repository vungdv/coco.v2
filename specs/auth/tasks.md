# Auth: delivery plan

Each task is one vertical slice within auth (AGENTS.md P2.1): from the form through `sessionStore` and `AuthPort` to Supabase Auth, with its tests.

- [x] 1. Staff sign in and see the screen for their role
  - Through: `<bpb-login-form>` (autocomplete, busy state, `role="alert"`) → `sessionStore` (`init`, `stateFor`, `signIn`) → `AuthPort` → `POST /auth/v1/token?grant_type=password`, `GET /auth/v1/user`; `<bpb-app>` switches screens on `change`
  - Tests: unit `stateFor` for every combination; e2e S13, S14, S1, S16
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, Q-SEC-1, Q-SEC-2_

- [x] 2. New staff set a password from an Email_Link
  - Through: hash read before supabase-js starts → `sessionStore` (`setpassword`) → `<bpb-set-password-form>` (`minlength="8"`) → `PUT /auth/v1/user`
  - Tests: unit `stateFor` with an Email_Link before and after the password is set
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [x] 3. Staff stay signed in for a shift and can sign out
  - Through: supabase-js refresh → `AuthPort.onChange` → `sessionStore`; Sign out in the footer and on "no access" → `POST /auth/v1/logout`
  - _Requirements: 4.1, 4.2, 4.3_
