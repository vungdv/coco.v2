# Auth: design

## Overview

Supabase Auth (email + password, JWT) does the work; this feature only keeps a session store and shows two forms. It uses no custom auth or crypto (AGENTS.md P1.2, Q-SEC-2). The role check reads `app_metadata.role`, which only an admin can set; row level security enforces the same rule on the server, so the check here only chooses the screen.

## Architecture (C4 component level)

```mermaid
graph TD
  app["&lt;bpb-app&gt;"] -->|listens 'change'| store[sessionStore]
  login["&lt;bpb-login-form&gt;"] --> store
  setpw["&lt;bpb-set-password-form&gt;"] --> store
  store --> port[backend.auth]
  port -->|supabase-js| SA[(Supabase Auth)]
```

## Components and Interfaces

### AuthPort (implemented by the backend facade)

```typescript
interface AuthPort {
  getUser(): Promise<User | null>;
  onChange(cb: (user: User | null) => void): () => void;   // supabase onAuthStateChange
  signIn(email: string, password: string): Promise<{ error?: string }>;
  setPassword(password: string): Promise<{ error?: string }>;
  signOut(): Promise<void>;
}
interface User { app_metadata?: { role?: string } }
```

### sessionStore (`EventTarget`)

- `state: SessionState` (`loading` | `signedout` | `setpassword` | `denied` | `ok`), `change` event. These are the five Session_States of the requirements, in that order.
- `init()`: reads `fromEmailLink = openedFromEmailLink(location.hash)` **before** the Supabase client starts (supabase-js clears the hash), then `getUser()` and `onChange()`. An Email_Link opens the page with `#access_token=…&type=invite` or `type=recovery`.
- A Staff_User is one whose `app_metadata.role` is `staff`. Only an admin can set `app_metadata`.
- `stateFor(user, fromEmailLink, passwordSet)`: pure function, unit tested.
- `signIn`, `setPassword`, `signOut`.

### `<bpb-login-form>` and `<bpb-set-password-form>`

- Native `<form>`, `required`, `FormData`. The submit button is disabled while busy.
- Password managers (2.2): Email is `type=email autocomplete=username`; Password is `autocomplete=current-password`; the new password is `autocomplete=new-password`.
- The set-password input has `minlength="8"` (3.2), so the browser enforces the rule before anything is sent.
- Errors go in a `role="alert"` paragraph, which screen readers announce at once (2.5).
- Both re-render their labels on a locale change.

## Data Models

`SessionState` as above. No data is stored by this feature; supabase-js keeps the session in `localStorage`.

## Contracts

Supabase Auth (GoTrue), unchanged, reached only through supabase-js:

| Use | Request |
|---|---|
| Sign in (2) | `POST /auth/v1/token?grant_type=password {email, password}` |
| Read the user (1) | `GET /auth/v1/user` |
| Set a password (3) | `PUT /auth/v1/user {password}` |
| Renew the sign-in (4.1) | `POST /auth/v1/token?grant_type=refresh_token`, done by supabase-js before the access token expires |
| Sign out (4.3) | `POST /auth/v1/logout` |

## Tuning Values

None. The 8-character password minimum is a rule staff see, so it stays in requirements (3.2).

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 1.1 | Loading | `app.loading` | Loading… |
| 1.4 | No access | `app.noAccess` | You don't have access. |
| 2.4 | Wrong email or password | `login.invalid` | Invalid email or password |
| 3.4 | Saving failed | — | The text Supabase returns |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Invalid credentials | Supabase returns an error on sign-in | `login.invalid` in the alert |
| Weak or rejected password | `updateUser` error | Show its message, keep the form |
| Refresh failure | `onChange(null)` | Sign-in form; the hash (date) is untouched |

## Testing Strategy

| Level | Given / When / Then | Verifies |
|---|---|---|
| Unit `stateFor` | Given no user, staff, a user without the staff role, or an Email_Link before and after the password is set, then the Session_State is the matching one | 1.2, 1.3, 1.4, 3.1, 3.3 |
| E2E | Given no session, when the page opens, then the sign-in form shows and no order request is made (S13) | 1.2, 2.1 |
| E2E | Given a wrong password, when the user signs in, then the alert says the email or password is wrong (S14) | 2.4, 2.5 |
| E2E | Given staff, when they sign in, then the orders of the Selected_Date show without a reload (S1) | 1.3, 2.6 |
| E2E | Given a user without the staff role, when they sign in, then "no access" shows and no orders are read (S16) | 1.4, Q-SEC-1 |

**No test yet:** 1.1, 2.2, 2.3, 3.2, 3.4, 4.1, 4.2, 4.3.
