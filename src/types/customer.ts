export type { Locale, CustomerState, IdentityState, IdentityMode, OrganizationCategory } from '../constants.js'
import type { CollaborationRole, Locale, CustomerState, IdentityState, IdentityMode, OrganizationCategory } from '../constants.js'

/** A decision on a step, by the compliance of the organization or by the automatic check of the provider */
export interface IdentityReview {
  /** `validate`, `reject`, or `request`: the document is asked for again */
  action: string
  /** Why — always given for `reject` and `request` */
  reason: string | null
  /** Epoch seconds */
  at: number
  /** The uuid of the person who decided, or the name of the identity provider for an automatic check */
  by: string
}

/** One step of an identity file */
export interface IdentityStep {
  /** `CREATED`, `IN_PROGRESS` (asked for again), `PENDING` (sent, awaiting a decision), `VALIDATED` or `REJECTED` */
  status: string
  /** Epoch seconds */
  submittedAt: number | null
  /** Step `identity` only: `passport` or `id` — `IdentityDocumentType` */
  selected?: string | null
  /**
   * How many times the identity provider refused the step on its own — absent until the first refusal. At the third,
   * the step is rejected and goes to a person. Starts again when the file is renewed
   */
  attempts?: number
  /** The decisions taken on the step, oldest first — absent until the first one */
  history?: IdentityReview[]
}

interface IdentityBase {
  uuid: string
  state: IdentityState
  /** Steps: KYC `info`, `selfie`, `identity`, `residency` — KYB `info`, `kbis`, `status`, `domiciliation`, `rbe` */
  data: {
    steps: Record<string, IdentityStep>
    notifications: boolean
    verificationUrl: string | null
    hosted?: boolean
  }
  validatedAt: number | null
  expiresAt: number | null
  renewalNotifiedAt: number | null
}

/** KYC file of an individual */
export interface KycIdentity extends IdentityBase {
  mode: typeof IdentityMode.KYC
  form: {
    european_residency: unknown
    ppe: unknown
    ppp: unknown
    source_income: string | null
    net_income: string | null
    experience: string | null
    submittedAt: number | null
    score: number
  }
}

/** KYB file of a business */
export interface KybIdentity extends IdentityBase {
  mode: typeof IdentityMode.KYB
  form: {
    activity: string | null
    submittedAt: number | null
    score: number
  }
}

/** KYC or KYB file of a customer — narrow on `mode` to type `form` */
export type Identity = KycIdentity | KybIdentity

export interface CustomerAccount {
  email: string
  firstname: string
  lastname: string | null
  fin: string | null
  birthdate: number | null
  phoneNumber: number | null
  phoneZone: string | null
  address: { uuid: string, state: string, address: string } | null
  referralCode: string
}

export interface CustomerClient {
  roles: string[]
  hasTfa: boolean
  hasPhishing: boolean
  isValid: boolean
}

export interface CustomerSetup {
  theme: string
  currency: 'EUR'
  locale: string
  /** Category chosen at signup (`OrganizationCategory.CUSTOMER`, `B2B`) — a string on the API's side: any other value stays as is */
  choosenOrganization: OrganizationCategory | (string & {})
  /**
   * Whether the customer was created with an activation email — the value given at creation, kept once they
   * activate: `state` says whether they have (`CREATED` until then)
   */
  needActivation: boolean
  notify: boolean
  onboarding?: boolean
}

/** Link between the customer and an organization */
export interface CollaboratorLink {
  uuid: string
  state: string
  roles: string[]
  /** Organization name */
  organization: string
  organizationUuid: string
  manager: string | null
}

/** Link where this user is the manager — empty for a customer */
export interface ManagerLink {
  uuid: string
  state: string
  mandate: unknown
  /** `d/m/Y` */
  mandatedUntil: string | null
  /** Email */
  account: string | null
  organizationUuid: string
  roles: string[]
}

/** Active compliance alert */
export interface CustomerAlert {
  uuid: string
  state: 'OPEN' | 'DECLARATED' | 'CONFIRMED'
  severity: 'SUCCESS' | 'WARNING' | 'CRITICAL'
  sources: Record<string, unknown>
}

export interface CustomerBusiness {
  identity: Identity
}

/** Item of `GET /customer` */
export interface Customer {
  uuid: string
  state: CustomerState
  isAvailable: boolean
  createdAt: number
  /** = email */
  login: string
  canLogin: boolean
  account: CustomerAccount
  client: CustomerClient
  action: { setup: CustomerSetup }
  identity: Identity
  business: CustomerBusiness[]
  collaborations: {
    collaborator: CollaboratorLink[]
    manager: ManagerLink[]
  }
  alert: CustomerAlert[]
}

export interface AccountAddress {
  uuid: string
  address: string
}

/** `GET /account/{uuid}` — `account.address` is reduced to `{ uuid, address }` */
export interface Account {
  uuid: string
  identity: Identity
  business: CustomerBusiness[]
  account: Omit<CustomerAccount, 'address'> & { address: AccountAddress | null }
  notifications: { login: boolean, newsletter: boolean }
  setup: CustomerSetup
}

// ─── Parameters ───────────────────────────────────────────────────────────────

export interface CreateCustomerParams {
  account: {
    email: string
    firstname?: string
    lastname?: string
    /** Tax identification number, 100 characters max */
    fin?: string
    /**
     * Default `true`: BITGEN emails the customer an activation link and the account stays `CREATED` (no financial
     * route accepts it) until they activate. `false`: usable right away, BITGEN sends no email — for an organization
     * that handles activation and notifications with its own system, or through webhooks.
     */
    needActivation?: boolean
    /** Default `true`: the customer receives BITGEN's emails (newsletter). `false`: none */
    notify?: boolean
    /**
     * Default `true`: the customer may sign in to the BITGEN web application. `false`: they cannot, and the
     * activation answers only their `uuid` instead of a session — for an organization that drives everything
     * through the API with its own interface.
     */
    canLogin?: boolean
  }
  /** The person is created in the organization of the scope */
  group?: {
    /**
     * The uuid of the collaborator of the organization who follows the person — required with an API key. With a
     * session, the person signed in follows them and this value is not read — BITGEN's administrators excepted.
     */
    manager?: string
    /**
     * Default `CollaborationRole.USER`, a customer. A higher role makes the person a collaborator: `EMPLOYEE`, `DEV`,
     * `RESPONSIBLE`, `COMPLIANCE`, `COMPLIANCE_ADMIN` or `ADMIN`. It is given only if the manager holds it, or a higher
     * one: otherwise the person is created as a customer, without an error.
     */
    role?: Exclude<CollaborationRole, 'ROLE_APP' | 'ROLE_OWNER'>
  }
  /** Default `FR` */
  locale?: Locale
  /** Category, default `OrganizationCategory.CUSTOMER` — `B2B` also opens a KYB file */
  organization?: OrganizationCategory
}

export interface CustomerListParams {
  offset?: number
  limit?: number
  includeClosed?: boolean
  /** Only customers directly managed by this collaborator uuid */
  manager?: string
  /**
   * With a session, bounds the list to the organization of the scope — without it, a person lists the customers of
   * every organization they may read. A key is always bounded to its organization
   */
  strict?: boolean
}

/**
 * A field left out keeps its value. A key writes the settings only; the details need a session — the person changes
 * their own `email` and `fin`, the compliance of the organization all of them
 */
export interface UpdateCustomerParams {
  theme?: string
  locale?: Locale
  notifications?: { login?: boolean, newsletter?: boolean }
  /** 255 characters max */
  firstname?: string
  /** 255 characters max */
  lastname?: string
  /** Changes the login as well — `409 email_already_used` when another account holds it. 512 characters max */
  email?: string
  /** The country calling code, such as `+33` — 6 characters max */
  phoneZone?: string
  /** Without its zone nor its leading zero, such as `612345678` — a whole number up to 2147483647, or its digits */
  phoneNumber?: number | string
  /** Tax identification number, 100 characters max */
  fin?: string
}
