# Implementation Plan

- [ ] 1. Session store
- [ ] 1.1 `stateFor(user, fromEmailLink, passwordSet)` and the `sessionStore` with `init`, `signIn`, `setPassword`, `signOut`
  - Unit tests for every combination
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.3, 4.1, 4.2_
- [ ] 1.2 `AuthPort` in both backends (Supabase: supabase-js auth; demo: always staff)
  - _Requirements: 1.5, 4.1_

- [ ] 2. Forms
- [ ] 2.1 `<bpb-login-form>` with autocomplete, busy state and error alert
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6_
- [ ] 2.2 `<bpb-set-password-form>` with an 8-character minimum
  - _Requirements: 3.1, 3.2, 3.4_
- [ ] 2.3 Sign out in the footer and on the "no access" screen
  - _Requirements: 1.4, 4.3_

- [ ] 3. Checkpoint: auth e2e against a mocked Supabase passes on both spikes (S13, S14, S16, sign-in to orders)
  - _Requirements: 1.2, 1.4, 2.4, 2.5, 2.6_
