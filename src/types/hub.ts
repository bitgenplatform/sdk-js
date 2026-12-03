export type { HubRole, HubState } from '../constants.js'
import type { HubRole } from '../constants.js'
import type { PageParams } from './index.js'
import type { OrganizationHubBrief, OrganizationHubDetails, OrganizationOwner } from './organization.js'

/** A hub as accepted by every method expecting one: its uuid, or a model that carries it — what `list()` and `get()` answer */
export type HubRef = string | OrganizationHubBrief | OrganizationHubDetails

/** The filters of `client.hub.list()` and `client.hub.organizations()` */
export interface HubListParams extends PageParams {
  /** Also the closed ones — default `false` */
  includeClosed?: boolean
}

/** The account of a member of a hub, as the API answers it */
export interface HubMemberAccount {
  email: string
  firstname: string
  lastname: string | null
  fin: string | null
  phoneNumber: number | null
  phoneZone: string | null
  /** The postal address — rely on `uuid` and `address` only, the other fields are internal */
  address: ({ uuid: string, address: string } & Record<string, unknown>) | null
}

/** The person a membership is for */
export interface HubMemberPerson {
  uuid: string
  state: string
  /** Email */
  login: string
  account: HubMemberAccount
  bot: boolean
}

/** A member of a hub, and the roles they hold in it */
export interface HubMember {
  /** The membership — what `member()`, `updateMember()` and `removeMember()` take */
  uuid: string
  createdAt: number
  /** `ENABLED`, or `REVOKED` once the member was removed */
  state: string
  member: HubMemberPerson
  hub: OrganizationHubBrief
  roles: (HubRole | (string & {}))[]
}

/** A membership as accepted by every method expecting one: its uuid, or a `HubMember` */
export type HubMemberRef = string | HubMember

/** An organization of a hub, as `client.hub.organizations()` answers it */
export interface HubOrganization {
  uuid: string
  createdAt: number
  state: string
  name: string
  owner: OrganizationOwner | null
}

/** A feature of the plan of a hub: what it is, and its value — a quota, a rate, a yes or no */
export interface HubFeature {
  /** `{ fr, en }` */
  label: Record<string, string>
  /** `{ fr, en }` */
  description: Record<string, string>
  /** A number, `true` or `false`, or a text such as `'30+'` — the value of the plan, or of the feature when the plan does not override it */
  data: unknown
  isHidden: boolean
}

/** The subscription of a hub to its plan */
export interface HubEnrollment {
  /** `ENABLED` — a hub without an active subscription answers `404 unknown_enrollment` */
  state: string
  /** Epoch seconds */
  startedAt: number
  /** The next renewal, epoch seconds */
  nextAt: number
}

/** The plan of a hub and its subscription — `label` and `description` decoded into `{ fr, en }` */
export interface HubSubscription {
  /** `{ fr, en }` */
  label: Record<string, string>
  /** `{ fr, en }` */
  description: Record<string, string>
  /** Euros before VAT, every `cycle` */
  price: number
  /** Euros before VAT, once */
  setupFee: number
  /** `monthly`, `yearly`… */
  cycle: string
  features: HubFeature[]
  enrollment: HubEnrollment
}
