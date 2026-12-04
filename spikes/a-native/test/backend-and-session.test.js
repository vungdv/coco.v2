// docs/specs/auth R1, R3: which screen a session shows.
import './helpers.js'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { openedFromEmailLink, stateFor } from '../src/auth/session.js'

describe('session state (auth R1, R3)', () => {
  const staff = { app_metadata: { role: 'staff' } }
  it('Given no user, Then the sign-in form; a staff user, Then the orders; anyone else, Then no access', () => {
    assert.equal(stateFor(null, false, false), 'signedout')
    assert.equal(stateFor(staff, false, false), 'ok')
    assert.equal(stateFor({ app_metadata: {} }, false, false), 'denied')
  })
  it('Given the page came from an invite link, Then the password form comes first, and after saving the role decides', () => {
    assert.equal(stateFor(staff, true, false), 'setpassword')
    assert.equal(stateFor(staff, true, true), 'ok')
  })
  it('Given invite and recovery hashes, Then they are recognised; a date hash is not', () => {
    assert.equal(openedFromEmailLink('#access_token=x&type=invite'), true)
    assert.equal(openedFromEmailLink('#access_token=x&type=recovery'), true)
    assert.equal(openedFromEmailLink('#/?date=2026-12-03'), false)
  })
})
