# Auth Design Document

## Overview

Supabase Auth (email + password, JWT) does the work; this feature only keeps a session store and shows two forms. It uses no custom auth or crypto (AGENTS.md P1.2). The role check reads `app_metadata.role`, which only an admin can set; row level security enforces the same rule on the server, so the check here only chooses the screen.

## Architecture

```mermaid
graph TD
  app["&lt;bpb-app&gt;"] -->|listens 'change'| store[sessionStore]
  login["&lt;bpb-login-form&gt;"] --> store
  setpw["&lt;bpb-set-password-form&gt;"] --> store
  store --> port[backend.auth]
  port -->|supabase-js| SA[(Supabase Auth)]
  port -->|demo| D[always staff]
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

- `state: SessionState` (`loading` | `signedout` | `setpassword` | `denied` | `ok`), `change` event.
- `init()`: reads `fromEmailLink = /[#&]type=(invite|recovery)\b/.test(location.hash)` **before** the Supabase client starts (supabase-js clears the hash), then `getUser()` and `onChange()`.
- `stateFor(user, fromEmailLink, passwordSet)`: pure function, unit tested.
- `signIn`, `setPassword`, `signOut`.

### `<bpb-login-form>` and `<bpb-set-password-form>`

- Native `<form>`, `required`, `minlength="8"`, `FormData`. The submit button is disabled while busy. Errors go in a `role="alert"` paragraph.
- Both re-render their labels on a locale change.

## Data Models

`SessionState` as above. No data is stored by this feature; supabase-js keeps the session in `localStorage`.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Invalid credentials | Supabase returns an error on sign-in | "Invalid email or password" |
| Weak or rejected password | `updateUser` error | Show its message, keep the form |
| Refresh failure | `onChange(null)` | Sign-in form; the hash (date) is untouched |

## Testing Strategy

- **Unit:** `stateFor` for every combination (no user, staff, not staff, email link before and after the password is set).
- **E2E (mocked Supabase, `page.route`):** sign-in form shown with no order request (S13); wrong password message (S14); staff sign-in shows the orders (S1); non-staff sees "You don't have access" (S16).
