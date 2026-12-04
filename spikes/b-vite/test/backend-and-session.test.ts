// docs/specs/auth R1, R3: which screen a session shows.
import { describe, expect, it } from 'vitest'
import { openedFromEmailLink, stateFor } from '../src/auth/session.ts'

describe('session state (auth R1, R3)', () => {
  const staff = { app_metadata: { role: 'staff' } }
  it('Given no user, Then the sign-in form; a staff user, Then the orders; anyone else, Then no access', () => {
    expect(stateFor(null, false, false)).toBe('signedout')
    expect(stateFor(staff, false, false)).toBe('ok')
    expect(stateFor({ app_metadata: {} }, false, false)).toBe('denied')
  })
  it('Given the page came from an invite link, Then the password form comes first, and after saving the role decides', () => {
    expect(stateFor(staff, true, false)).toBe('setpassword')
    expect(stateFor(staff, true, true)).toBe('ok')
  })
  it('Given invite and recovery hashes, Then they are recognised; a date hash is not', () => {
    expect(openedFromEmailLink('#access_token=x&type=invite')).toBe(true)
    expect(openedFromEmailLink('#access_token=x&type=recovery')).toBe(true)
    expect(openedFromEmailLink('#/?date=2026-12-03')).toBe(false)
  })
})
