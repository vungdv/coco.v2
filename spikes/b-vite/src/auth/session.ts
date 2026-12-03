// Session state (specs/auth). Supabase Auth does the work; this only decides which screen to show.
// Row level security enforces the staff rule on the server whatever this says.
import type { MessageKey } from '../shared/i18n/index.ts'
import type { AuthPort, User } from '../shared/backend/index.ts'

export type SessionState = 'loading' | 'signedout' | 'setpassword' | 'denied' | 'ok'

/** `fromEmailLink`: the page opened from an invite or recovery link; `passwordSet`: saved in this visit. */
export function stateFor(user: User | null, fromEmailLink: boolean, passwordSet: boolean): SessionState {
  if (user && fromEmailLink && !passwordSet) return 'setpassword'
  if (!user) return 'signedout'
  return user.app_metadata?.role === 'staff' ? 'ok' : 'denied'
}

/** Read this before the Supabase client starts: supabase-js clears the hash. */
export const openedFromEmailLink = (hash = location.hash) => /[#&]type=(invite|recovery)\b/.test(hash)

export class SessionStore extends EventTarget {
  state: SessionState
  passwordSet = false
  private readonly auth: AuthPort
  private readonly fromEmailLink: boolean
  private readonly demo: boolean

  constructor(auth: AuthPort, { demo, fromEmailLink }: { demo: boolean; fromEmailLink: boolean }) {
    super()
    this.auth = auth
    this.fromEmailLink = fromEmailLink
    this.demo = demo
    this.state = demo ? 'ok' : 'loading'
  }

  init(): void {
    if (this.demo) return
    this.auth.getUser().then((u) => this.apply(u))
    this.auth.onChange((u) => this.apply(u)) // token refresh is silent; a failed refresh gives null (S15)
  }

  private apply(user: User | null) {
    const next = stateFor(user, this.fromEmailLink, this.passwordSet)
    if (next === this.state) return
    this.state = next
    this.dispatchEvent(new Event('change'))
  }

  /** A message key on failure. */
  async signIn(email: string, password: string): Promise<MessageKey | null> {
    const { error } = await this.auth.signIn(email, password)
    return error ? 'login.invalid' : null
  }

  /** The error text on failure. */
  async setPassword(password: string): Promise<string | null> {
    const { error } = await this.auth.setPassword(password)
    if (error) return error
    this.passwordSet = true
    this.apply(await this.auth.getUser())
    return null
  }

  async signOut(): Promise<void> { await this.auth.signOut() }
}
