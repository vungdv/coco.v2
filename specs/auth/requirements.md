# Requirements Document

## Introduction

Only kitchen staff may see or change orders. Staff sign in with an email and a password through Supabase Auth. New staff arrive through an invite email and set their own password. In demo mode there is no sign-in.

Source of truth: coco at commit `757badda` (`composables/useSession.ts`, `LoginForm.vue`, `SetPasswordForm.vue`) and spec.md §3, §6.3 (S13–S16).

## Glossary

- **Auth_Module**: the sign-in screens and the session state.
- **Session_State**: one of `loading`, `signedout`, `setpassword`, `denied`, `ok`.
- **Staff_User**: a Supabase user whose `app_metadata.role` is `staff`.
- **Email_Link**: an invite or recovery link; the page opens with `#access_token=…&type=invite|recovery` in the hash.
- **Selected_Date**: the date in the URL hash (`#/?date=YYYY-MM-DD`), owned by the orders feature.

## Requirements

### Requirement 1: Session state

**User Story:** As staff, I want the app to know whether I am signed in, so that I see the right screen.

#### Acceptance Criteria

1. WHILE the session is being read, THE Auth_Module SHALL show "Loading…".
2. IF there is no session, THEN THE Auth_Module SHALL show the sign-in form and SHALL NOT request any order data.
3. WHEN a session belongs to a Staff_User, THE Auth_Module SHALL set the Session_State to `ok`.
4. IF a session belongs to a user who is not a Staff_User, THEN THE Auth_Module SHALL show "You don't have access." with a Sign out button.
5. WHERE the app runs in demo mode, THE Auth_Module SHALL set the Session_State to `ok` without a sign-in.

### Requirement 2: Sign in

**User Story:** As staff, I want to sign in with my email and password, so that I can work with orders.

#### Acceptance Criteria

1. THE Auth_Module SHALL show a form with Email (`type=email`, `autocomplete=username`), Password (`autocomplete=current-password`) and a Sign in button.
2. WHILE a sign-in request is in flight, THE Auth_Module SHALL disable the button and show "Signing in…".
3. IF the email or the password is wrong, THEN THE Auth_Module SHALL show "Invalid email or password" with `role="alert"`.
4. WHEN sign-in succeeds, THE Auth_Module SHALL show the order screen for the Selected_Date without reloading the page.

### Requirement 3: Set a password from an email link

**User Story:** As new staff, I want to set my password from my invite email, so that I can sign in later.

#### Acceptance Criteria

1. WHEN the page opens from an Email_Link, THE Auth_Module SHALL show the "Set your password" form before anything else.
2. THE Auth_Module SHALL require a new password of at least 8 characters.
3. WHEN the password is saved, THE Auth_Module SHALL set the Session_State from the user's role (Requirement 1).
4. IF saving fails, THEN THE Auth_Module SHALL show the error text and keep the form.

### Requirement 4: Staying signed in

**User Story:** As staff, I want to stay signed in during a long shift, so that I don't have to type my password again.

#### Acceptance Criteria

1. WHILE the session is valid, THE Auth_Module SHALL refresh the access token without showing anything (S15).
2. IF the token cannot be refreshed, THEN THE Auth_Module SHALL show the sign-in form and SHALL keep the Selected_Date in the URL.
3. WHEN the user taps Sign out, THE Auth_Module SHALL end the session and show the sign-in form.
