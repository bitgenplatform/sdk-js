import type { HttpClient } from '../http.js'
import type { AuthSession } from '../types/index.js'
import { requireText } from '../utils.js'

/**
 * The session of a user (`client.auth`) — only with `login` / `password` or `token` in the configuration;
 * a client built on an API key has no session, and every method of this resource throws a `TypeError`.
 */
export class AuthResource {
  constructor(private readonly http: HttpClient) {}

  /** Opens the session now and answers it — the first call of any resource does it on its own */
  async login(): Promise<AuthSession> {
    return await this.http.session().signIn()
  }

  /** Completes a sign-in the second factor held back, with the code of the authenticator of the user */
  async tfa(code: string): Promise<AuthSession> {
    return await this.http.session().tfa(requireText(code, 'code'))
  }

  /** Closes the session: the API forgets it, the SDK drops its token, and the next call opens another one */
  async logout(): Promise<void> {
    await this.http.session().logout()
  }

  /**
   * Carries a session opened elsewhere — the token of a sign-in kept in your own state, or the one
   * `client.account.activate()` answered. What the client held is dropped.
   */
  use(token: string): AuthSession {
    return this.http.session().use(requireText(token, 'token'))
  }

  /** The session the SDK holds — its token, to keep elsewhere, and when it ends; `null` when it holds none */
  session(): AuthSession | null {
    return this.http.session().session()
  }
}
