export type { TfaMode } from '../constants.js'
import type { Locale, TfaMode } from '../constants.js'
import type { Account, CustomerClient } from './customer.js'
import type { UserOrganization } from './organization.js'

/** The second factor to set up: the secret to show as a QR code, and the URI an authenticator reads */
export interface MeTfa {
  secret: string
  qrc: string
}

/** The security of the account — `tfa` is filled only while the second factor is off, and is drawn again on every read */
export interface MeClient extends CustomerClient {
  tfa: MeTfa | null
}

/** The session that carried the call, as the API repeats it — its token is held by the client, not by this model */
export interface MeSession {
  sessionStartAt: number
  sessionEndAt: number
  rememberMe: boolean
  data: unknown
}

/**
 * The account of the signed-in user: everything `Account` carries, plus the organizations they collaborate
 * in — **invitations awaiting an answer included** —, the state of their security, and the session in use.
 */
export interface Me extends Account {
  /** Empty when the user collaborates nowhere; a `WAIT` link is an invitation to answer */
  organizations: UserOrganization[]
  client: MeClient
  session: MeSession
}

// ─── Parameters ───────────────────────────────────────────────────────────────

/** Settings of the account — a field left out keeps its value */
export interface UpdateAccountParams {
  theme?: string
  locale?: Locale
  notifications?: { login?: boolean, newsletter?: boolean }
  /** Changes the login as well — `409 email_already_used` when another account holds it */
  email?: string
  /** Tax identification number, 100 characters max */
  fin?: string
}

/**
 * Three forms, and the API tells which one it got: `address` alone writes the first address, `uuid` with
 * `address` rewrites that one (`asDefault` makes it the main one), `main` makes an existing address the main one.
 */
export interface AccountAddressParams {
  address?: string
  uuid?: string
  main?: string
  asDefault?: boolean
}

export interface ChangePasswordParams {
  oldPassword: string
  password: string
}

/** `mode: TfaMode.ENABLED` turns the second factor on and needs the `secret` just read, any other value turns it off */
export interface TfaParams {
  mode: TfaMode | (string & {})
  /** The six digits of the authenticator of the user */
  code: string
  secret?: string
}

export interface PhishingParams {
  /** The sentence BITGEN repeats in its emails, so the user recognizes them */
  phishing: string
}

/** The links of the account — the list is not paginated */
export interface AccountCollaborationsParams {
  includeRevoked?: boolean
}

export interface CloseAccountParams {
  /** The uuid of the account that takes over the people this one was responsible for */
  rebalanceTo?: string
}

export interface RequestPasswordResetParams {
  /** Email of the account asking for a new password */
  login: string
}

export interface ResetPasswordParams {
  /** The code carried by the link of the email */
  code: string
  password: string
}

export interface RegisterParams {
  /** Email of the account to open — it becomes its login */
  login: string
  password: string
  /** Referral or invitation code, where the platform asks for one */
  referral?: string
  locale?: Locale
}

/**
 * Two forms: `code` (with `hash` when no `uuid` is given) activates the account — the link of the activation
 * email carries `hash` and `code` —, and `uuid` with `hash` and a `password` sets the password of an account an
 * organization created, once activated: `uuid` is the one its activation answered.
 */
export interface ActivateParams {
  uuid?: string
  hash?: string
  code?: string
  password?: string
}
