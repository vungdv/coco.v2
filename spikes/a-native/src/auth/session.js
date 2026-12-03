// Session state (specs/auth). Supabase Auth does the work; this only decides which screen to show.
// Row level security enforces the staff rule on the server whatever this says.

/** @typedef {'loading' | 'signedout' | 'setpassword' | 'denied' | 'ok'} SessionState */

/**
 * @param {import('../shared/backend/index.js').User | null} user
 * @param {boolean} fromEmailLink the page opened from an invite or recovery link
 * @param {boolean} passwordSet the password was saved in this visit
 * @returns {SessionState}
 */
export function stateFor(user, fromEmailLink, passwordSet) {
  if (user && fromEmailLink && !passwordSet) return 'setpassword'
  if (!user) return 'signedout'
  return user.app_metadata?.role === 'staff' ? 'ok' : 'denied'
}

/** Read this before the Supabase client starts: supabase-js clears the hash. */
export const openedFromEmailLink = (hash = location.hash) => /[#&]type=(invite|recovery)\b/.test(hash)

export class SessionStore extends EventTarget {
  /**
   * @param {import('../shared/backend/index.js').AuthPort} auth
   * @param {{ demo: boolean, fromEmailLink: boolean }} opts
   */
  constructor(auth, { demo, fromEmailLink }) {
    super()
    this.auth = auth
    this.fromEmailLink = fromEmailLink
    this.passwordSet = false
    /** @type {SessionState} */
    this.state = demo ? 'ok' : 'loading'
    this.demo = demo
  }

  init() {
    if (this.demo) return
    this.auth.getUser().then((u) => this.#apply(u))
    this.auth.onChange((u) => this.#apply(u)) // token refresh is silent; a failed refresh gives null (S15)
  }

  /** @param {import('../shared/backend/index.js').User | null} user */
  #apply(user) {
    const next = stateFor(user, this.fromEmailLink, this.passwordSet)
    if (next === this.state) return
    this.state = next
    this.dispatchEvent(new Event('change'))
  }

  /** @returns {Promise<'login.invalid' | null>} a message key on failure */
  async signIn(/** @type {string} */ email, /** @type {string} */ password) {
    const { error } = await this.auth.signIn(email, password)
    return error ? 'login.invalid' : null
  }

  /** @returns {Promise<string | null>} the error text on failure */
  async setPassword(/** @type {string} */ password) {
    const { error } = await this.auth.setPassword(password)
    if (error) return error
    this.passwordSet = true
    this.#apply(await this.auth.getUser())
    return null
  }

  async signOut() { await this.auth.signOut() }
}
