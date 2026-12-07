import { BitgenError } from './error.js'
import type { HttpMethod } from './http.js'
import type { AuthSession, BitgenConfig, Created, UserOrganization } from './types/index.js'

/** Where a session is opened, completed and closed */
const LOGIN_PATH = '/account/login'
const LOGOUT_PATH = '/account/login/logout'

/** Seconds of margin before a session ends: it is renewed slightly early, rather than on the very second */
const EARLY_RENEWAL = 5

/** A token travels in a header: printable ASCII only, so nothing a malformed answer carries can start a header of its own */
const HEADER_SAFE = /^[\x20-\x7E]+$/

/** One request as the credentials need it: with the headers given, no authentication added, no retry */
export interface AuthTransport {
  send<T>(path: string, options: { method: HttpMethod, body?: unknown }, auth: Record<string, string>): Promise<T>
}

/** How a request is authenticated, and whether a `401` is worth sending it again */
export interface Credentials {
  headers(): Promise<Record<string, string>>
  /**
   * Called once when a call answered `401`, with the headers that call carried: `true` when the call is worth
   * sending again — a session was opened again, or another call had already done it.
   */
  renew(sent: Record<string, string>): Promise<boolean>
  /** The values the requests carry that must never appear in an error */
  secrets(): string[]
}

/** What the API answers to a sign-in, and to an activation that opens a session: the account with its session, or the token the second factor completes */
export interface LoginAnswer {
  uuid?: string
  /** The organizations of the user — `null` when they work in none */
  organizations?: UserOrganization[] | null
  token?: string
  checker?: string
  session?: {
    accessToken?: string
    sessionStartAt?: number
    sessionEndAt?: number
    rememberMe?: boolean
  }
}

/**
 * What a sign-in — or an activation that opens one — answered, read as a session. `null` when the answer carries
 * no token to send: an activation that answered the uuid of the account alone, or an answer a malformed token would spoil.
 */
export function readSession(answer: LoginAnswer | undefined): AuthSession | null {
  const session = answer?.session
  const tfaPending = answer?.checker === 'tfa'
  const token = (tfaPending ? answer?.token : session?.accessToken) ?? null
  if (token === null || !HEADER_SAFE.test(token)) {
    return null
  }
  return {
    user: tfaPending ? null : answer?.uuid ?? null,
    token,
    startAt: tfaPending ? null : session?.sessionStartAt ?? null,
    endAt: tfaPending ? null : session?.sessionEndAt ?? null,
    rememberMe: !tfaPending && session?.rememberMe === true,
    isTfaRequired: tfaPending,
    organizations: tfaPending ? null : organizationsOf(answer),
  }
}

/**
 * What an activation answered: the session it opened, or `{ uuid }` when it opened none. An answer that carries a
 * session the SDK cannot send, or neither a session nor a uuid, is reported rather than read as a confirmation.
 */
export function readActivation(answer: LoginAnswer | undefined): AuthSession | Created {
  const session = readSession(answer)
  if (session !== null) {
    return session
  }
  const uuid = answer?.uuid
  if (answer?.session == null && answer?.checker == null && typeof uuid === 'string' && uuid !== '') {
    return { uuid }
  }
  throw sdkError('session_not_opened')
}

/** The organizations an answer carries — `[]` when the API answered `null` (the user works in none) or nothing */
export function organizationsOf(answer: { organizations?: UserOrganization[] | null } | undefined): UserOrganization[] {
  return Array.isArray(answer?.organizations) ? answer.organizations : []
}

/** A key, sent as is on every request */
export class ApiKeyCredentials implements Credentials {
  private readonly auth: Record<string, string>

  constructor(private readonly apiKey: string) {
    this.auth = { 'Api-key': apiKey }
  }

  headers(): Promise<Record<string, string>> {
    return Promise.resolve(this.auth)
  }

  renew(): Promise<boolean> {
    return Promise.resolve(false)
  }

  secrets(): string[] {
    return [this.apiKey]
  }
}

/**
 * A session of a user: opened from `login` / `password` on the first call, carried as a bearer token, renewed
 * when it ends or when the API refuses it. With `token` alone, the token is sent as is and never renewed.
 */
export class SessionCredentials implements Credentials {
  private readonly login: string | null
  private readonly password: string | null
  private readonly remember: boolean

  private token: string | null
  private user: string | null = null
  private startAt: number | null = null
  private endAt: number | null = null
  private organizations: UserOrganization[] | null = null
  private rememberMe = false
  private tfaPending = false
  /**
   * When the session held runs out, on this machine's clock: the length the API gave it, counted from the answer.
   * Measuring the length rather than trusting `endAt` keeps a clock that is off by minutes from renewing every call.
   */
  private expiresAt: number | null = null
  /** The sign-in under way, shared by every call waiting for it */
  private opening: Promise<AuthSession> | null = null

  constructor(private readonly transport: AuthTransport, config: BitgenConfig) {
    this.login = config.login ?? null
    this.password = config.password ?? null
    this.remember = config.remember === true
    this.token = config.token ?? null
  }

  async headers(): Promise<Record<string, string>> {
    // A sign-in awaiting its second factor authenticates nothing: the code has to come first
    if (this.tfaPending) {
      throw sdkError('tfa_required')
    }
    let token = this.token
    if (token === null || this.hasEnded()) {
      const session = await this.signIn()
      if (session.isTfaRequired) {
        throw sdkError('tfa_required')
      }
      token = session.token
    }
    return { Authorization: `Bearer ${token}` }
  }

  async renew(sent: Record<string, string>): Promise<boolean> {
    if (!this.canSignIn() || this.tfaPending) {
      return false
    }
    // Another call renewed the session while this one was in flight: sending it again is enough
    if (this.token !== null && sent.Authorization !== `Bearer ${this.token}`) {
      return true
    }
    // The session the API refused must not be taken for a live one by signIn()
    this.forget()
    return !(await this.signIn()).isTfaRequired
  }

  /**
   * Opens the session now, or answers the one held when it is still live — concurrent callers share the one request.
   * A sign-in awaiting its second factor is started over, the person having had their chance to give the code.
   */
  signIn(): Promise<AuthSession> {
    const held = this.session()
    if (held !== null && !this.tfaPending && !this.hasEnded()) {
      return Promise.resolve(held)
    }
    if (this.opening === null) {
      this.opening = this.open().finally(() => {
        this.opening = null
      })
    }
    return this.opening
  }

  /**
   * Completes a sign-in the second factor held back. A code that does not match leaves the sign-in where it was,
   * another one being accepted; a `404` says the API no longer holds that sign-in, so it is dropped.
   */
  async tfa(code: string): Promise<AuthSession> {
    if (this.token === null || !this.tfaPending) {
      throw new TypeError('client.auth.tfa() needs a sign-in awaiting its second factor')
    }
    try {
      return this.adopt(await this.send('PATCH', LOGIN_PATH, { token: this.token, code }))
    } catch (error) {
      if (error instanceof BitgenError && error.status === 404) {
        this.forget()
      }
      throw error
    }
  }

  /** Closes the session: the token is dropped as soon as the API has answered, kept when it did not answer at all */
  async logout(): Promise<void> {
    if (this.token === null) {
      return
    }
    // A sign-in awaiting its second factor holds no open session: dropping the token is the whole of it
    if (this.tfaPending) {
      this.forget()
      return
    }
    const auth = { Authorization: `Bearer ${this.token}` }
    try {
      await this.transport.send(LOGOUT_PATH, { method: 'DELETE' }, auth)
    } catch (error) {
      if (error instanceof BitgenError && error.status !== 0) {
        this.forget()
      }
      throw error
    }
    this.forget()
  }

  /**
   * Carries this token from now on, as a token given in the configuration does: nothing is known of when it
   * ends, so it is sent until the API refuses it. What the session held before is dropped.
   */
  use(token: string): AuthSession {
    if (!HEADER_SAFE.test(token)) {
      throw new TypeError('token contains invalid characters (printable ASCII expected)')
    }
    this.forget()
    this.token = token
    return this.snapshot()
  }

  /** The token of the session and the password it is opened with: neither belongs in an error */
  secrets(): string[] {
    return [this.token, this.password].filter((value): value is string => value !== null)
  }

  /** The session held, `null` when none is */
  session(): AuthSession | null {
    return this.token === null ? null : this.snapshot()
  }

  private canSignIn(): boolean {
    return this.login !== null && this.password !== null
  }

  /** Whether the session the SDK holds has run out — a token given in the configuration has no known length */
  private hasEnded(): boolean {
    return this.expiresAt !== null && Date.now() / 1000 >= this.expiresAt
  }

  private async open(): Promise<AuthSession> {
    if (!this.canSignIn()) {
      throw new TypeError('BitgenConfig.login and BitgenConfig.password are needed to open a session')
    }
    const body = { login: this.login, password: this.password, remember: this.remember }
    return this.adopt(await this.send('POST', LOGIN_PATH, body))
  }

  /** A sign-in on the wire — the answer is whatever the API sent, an empty body included */
  private send(method: HttpMethod, path: string, body: unknown): Promise<LoginAnswer | undefined> {
    return this.transport.send<LoginAnswer | undefined>(path, { method, body }, {})
  }

  /**
   * Takes in what the API answered: a session to carry, or the token its second factor completes. An answer that
   * carries neither leaves nothing to send: it is reported rather than kept.
   */
  private adopt(answer: LoginAnswer | undefined): AuthSession {
    const read = readSession(answer)
    if (read === null) {
      this.forget()
      throw sdkError('session_not_opened')
    }
    this.tfaPending = read.isTfaRequired
    this.token = read.token
    this.user = read.user
    this.startAt = read.startAt
    this.endAt = read.endAt
    this.rememberMe = read.rememberMe
    this.organizations = read.organizations
    const length = lengthOf(this.startAt, this.endAt)
    this.expiresAt = length === null ? null : Date.now() / 1000 + length - EARLY_RENEWAL
    return this.snapshot()
  }

  private forget(): void {
    this.token = null
    this.user = null
    this.startAt = null
    this.endAt = null
    this.expiresAt = null
    this.rememberMe = false
    this.tfaPending = false
    this.organizations = null
  }

  private snapshot(): AuthSession {
    return {
      user: this.user,
      token: this.token ?? '',
      startAt: this.startAt,
      endAt: this.endAt,
      rememberMe: this.rememberMe,
      isTfaRequired: this.tfaPending,
      organizations: this.organizations,
    }
  }
}

/** An error of the SDK itself: no HTTP request carried it, hence the status `0` of `request_timeout` and its kin */
function sdkError(code: string): BitgenError {
  return new BitgenError(0, { error: true, message: code, code: 0 })
}

/** How long the API gave the session, in seconds — `null` when its answer does not say */
function lengthOf(startAt: number | null, endAt: number | null): number | null {
  if (startAt === null || endAt === null || endAt <= startAt) {
    return null
  }
  return endAt - startAt
}
