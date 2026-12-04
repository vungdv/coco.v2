# Auth: requirements

## Introduction

Only kitchen staff may see or change orders. Staff sign in with an email and a password through Supabase Auth. New staff arrive through an invite email and set their own password.

- **Users:** the chef and helpers, who sign in and stay signed in for a shift; new staff, who set a password from an invite; the owner, who invites staff.
- **Source of truth:** coco at commit 757badda (composables/useSession.ts, LoginForm.vue, SetPasswordForm.vue) and spec.md §3, §6.3 (S13–S16).
- **Constraints:** Supabase Auth only, with no custom sign-in or crypto (Q-SEC-2). The Backend enforces the staff role through row level security, so this capability only chooses which screen to show (Q-SEC-1).
- **Non-goals:** self sign-up, and giving users the staff role (an admin does both outside the app).

## Glossary

- **Auth_Module**: the sign-in screens and the session state.
- **Session_State**: what the app knows about the user: still loading, signed out, setting a password, signed in without access, or signed in as staff.
- **Staff_User**: a signed-in user whom an admin has given the staff role. Users cannot give themselves this role.
- **Email_Link**: the link in an invite or password-recovery email.
- **Selected_Date**: the date on screen, kept in the page address by the orders feature.

## Requirements

### Requirement 1: Session state

**User Story:** As staff, I want the app to know whether I am signed in, so that I see the right screen.

#### Acceptance Criteria

1. WHILE the session is being read, THE Auth_Module SHALL show that it is loading.
2. IF there is no session, THEN THE Auth_Module SHALL show the sign-in form and SHALL NOT request any order data.
3. WHEN a session belongs to a Staff_User, THE Auth_Module SHALL show the order screen.
4. IF a session belongs to a user who is not a Staff_User, THEN THE Auth_Module SHALL tell the user they have no access and offer a "Sign out" button.

### Requirement 2: Sign in

**User Story:** As staff, I want to sign in with my email and password, so that I can work with orders.

#### Acceptance Criteria

1. THE Auth_Module SHALL show a form with an "Email" field, a "Password" field and a "Sign in" button.
2. THE Auth_Module SHALL let the phone's password manager fill in the saved email and password.
3. WHILE a sign-in request is in flight, THE Auth_Module SHALL disable the button and label it "Signing in…".
4. IF the email or the password is wrong, THEN THE Auth_Module SHALL tell the user that the email or the password is wrong.
5. IF the email or the password is wrong, THEN THE Auth_Module SHALL have screen readers announce that message at once.
6. WHEN sign-in succeeds, THE Auth_Module SHALL show the order screen for the Selected_Date without reloading the page.

### Requirement 3: Set a password from an email link

**User Story:** As new staff, I want to set my password from my invite email, so that I can sign in later.

#### Acceptance Criteria

1. WHEN the page opens from an Email_Link, THE Auth_Module SHALL show the "Set your password" form before anything else.
2. THE Auth_Module SHALL require a new password of at least 8 characters.
3. WHEN the password is saved, THE Auth_Module SHALL show the screen for the user's role (Requirement 1).
4. IF saving fails, THEN THE Auth_Module SHALL show the reason and keep the form.

### Requirement 4: Staying signed in

**User Story:** As staff, I want to stay signed in during a long shift, so that I don't have to type my password again.

#### Acceptance Criteria

1. WHILE the session is valid, THE Auth_Module SHALL renew the sign-in without showing anything (S15).
2. IF the sign-in cannot be renewed, THEN THE Auth_Module SHALL show the sign-in form and SHALL keep the Selected_Date in the page address.
3. WHEN the user taps "Sign out", THE Auth_Module SHALL end the session and show the sign-in form.

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1 |
| Compatibility | Q-CMP-1, Q-CMP-3 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3 |
| Reliability | Q-REL-1 |
| Security | Q-SEC-1, Q-SEC-2 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
