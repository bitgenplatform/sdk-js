import { organizationsOf, readActivation, type LoginAnswer } from '../auth.js'
import type { HttpClient } from '../http.js'
import type {
  AccountAddressParams,
  AccountCollaborationsParams,
  ActivateParams,
  AuthSession,
  ChangePasswordParams,
  CloseAccountParams,
  Collaboration,
  Created,
  Me,
  Page,
  PhishingParams,
  RegisterParams,
  RequestPasswordResetParams,
  ResetPasswordParams,
  TfaParams,
  UpdateAccountParams,
} from '../types/index.js'

const SECURITY_PATH = '/account/security/password'
const REGISTER_PATH = '/account/register'

/**
 * The account of the signed-in user: what they see of themselves, what they may change, and the two public
 * calls around a session — a forgotten password, and signing up. An account of someone else is read and
 * written through `client.customer`.
 */
export class AccountResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * The whole account: identity file, organizations with their links, settings, security, session in use. Goes with
   * or without a scope: it is where a session carried from a token finds the organizations to choose from.
   */
  async get(): Promise<Me> {
    this.http.requireSession('client.account.get()')
    const me = await this.http.request<Me>('/account', { unscoped: true })
    return { ...me, organizations: organizationsOf(me) }
  }

  /** Settings of the account — a field left out keeps its value */
  async update(params: UpdateAccountParams): Promise<void> {
    this.http.requireSession('client.account.update()')
    await this.http.put('/account', settings(params))
  }

  /** The postal address of the account — BITGEN opens this one to the compliance of the organization */
  async address(params: AccountAddressParams): Promise<void> {
    this.http.requireSession('client.account.address()')
    await this.http.put('/account/address', { ...params })
  }

  /** Changes the password, and **ends every session of the account**: the next call signs in again */
  async password(params: ChangePasswordParams): Promise<void> {
    this.http.requireSession('client.account.password()')
    await this.http.put('/account/password', { ...params }, secretsOf(params.oldPassword, params.password))
  }

  /** Turns the second factor on with the secret just read, or off — the code of the authenticator is needed either way */
  async tfa(params: TfaParams): Promise<void> {
    this.http.requireSession('client.account.tfa()')
    await this.http.put('/account/tfa', { ...params }, secretsOf(params.secret))
  }

  /** The anti-phishing sentence BITGEN repeats in its emails */
  async phishing(params: PhishingParams): Promise<void> {
    this.http.requireSession('client.account.phishing()')
    await this.http.put('/account/phishing', { ...params })
  }

  /** The links of the account, active ones — revoked ones with `includeRevoked`. Not paginated; links awaiting an answer are in `get()` */
  async collaborations(params: AccountCollaborationsParams = {}): Promise<Page<Collaboration>> {
    this.http.requireSession('client.account.collaborations()')
    return await this.http.get('/account/collaborations', { ...params })
  }

  /** Closes the account — BITGEN opens this one to its own administrators */
  async close(params: CloseAccountParams = {}): Promise<void> {
    this.http.requireSession('client.account.close()')
    await this.http.delete('/account', { ...params })
  }

  /**
   * Emails a user the link that lets them set a new password. No credentials are sent, and the answer never
   * says whether the account exists.
   */
  async requestPasswordReset(params: RequestPasswordResetParams): Promise<void> {
    await this.http.send(SECURITY_PATH, { method: 'POST', body: { ...params } }, {})
  }

  /** Sets the new password, with the code of that email. No credentials are sent, and every session of the account ends */
  async resetPassword(params: ResetPasswordParams): Promise<void> {
    await this.http.send(SECURITY_PATH, { method: 'PATCH', body: { ...params }, secrets: secretsOf(params.password) }, {})
  }

  /** Signs up an account of its own. No credentials are sent: a customer of your organization is `client.customer.create()` */
  async register(params: RegisterParams): Promise<Created> {
    return await this.http.send(REGISTER_PATH, { method: 'POST', body: { ...params }, secrets: secretsOf(params.password) }, {})
  }

  /**
   * Activates an account, or sets the password of one an organization created. No credentials are sent.
   * Answers the session the API opened — carry it with `client.auth.use(session.token)` — or `{ uuid }` when it
   * opened none: an account an organization created, activated with its code, then sets its password with that
   * uuid; an account that may not sign in is only confirmed.
   */
  async activate(params: ActivateParams): Promise<AuthSession | Created> {
    const answer = await this.http.send<LoginAnswer | undefined>(
      REGISTER_PATH,
      { method: 'PATCH', body: { ...params }, secrets: secretsOf(params.password) },
      {},
    )
    return readActivation(answer)
  }
}

/** The body the API expects: the settings under `action`, the contact details under `account` */
function settings(params: UpdateAccountParams): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (params.theme !== undefined || params.locale !== undefined) {
    body.action = { theme: params.theme, locale: params.locale }
  }
  if (params.notifications !== undefined) {
    body.notifications = params.notifications
  }
  if (params.email !== undefined || params.fin !== undefined) {
    body.account = { email: params.email, fin: params.fin }
  }
  return body
}

/** The passwords a call carries, so a body echoed back by a proxy cannot put one in an error */
function secretsOf(...values: (string | undefined)[]): string[] {
  return values.filter((value): value is string => typeof value === 'string' && value !== '')
}
