export type { CustomerNotification, OrganizationMode } from '../constants.js'
import type { CustomerNotification, OrganizationMode } from '../constants.js'
import type { AccountAddress } from './customer.js'
import type { CollaborationLink } from './collaboration.js'

/** Fee of the historical grid — `-1` where no value was set; the grid of the plan is what bills today */
export interface Fee {
  percent: number
  fiat: number
}

export interface OrganizationFees {
  deposit: Fee
  transaction: Fee
  staking: Fee
  custody: Fee
  exit: Fee
}

export interface OrganizationOptions {
  canMandate: boolean
  openApi: boolean
}

/** The owner of an organization, as it answers them */
export interface OrganizationOwner {
  uuid: string
  /** Email */
  login: string
  firstname: string
  lastname: string | null
}

/** The hub of an organization, as the lists answer it */
export interface OrganizationHubBrief {
  uuid: string
  state: string
  name: string
  options: Record<string, unknown>
}

/** The hub as a single read answers it: the same, with the dates */
export interface OrganizationHubDetails extends OrganizationHubBrief {
  createdAt: number
  updatedAt: number
  isAvailable: boolean
}

/** An organization, read on its own */
export interface Organization {
  uuid: string
  createdAt: number
  state: string
  address: AccountAddress | null
  hub: OrganizationHubDetails | null
  name: string
  registrationNumber: string
  vat: string
  options: OrganizationOptions
  mode: OrganizationMode | (string & {})
  fees: OrganizationFees
  owner: OrganizationOwner | null
}

/** An organization in the list: its `address` is the text of the address, and its `hub` is the short form */
export interface OrganizationListItem extends Omit<Organization, 'address' | 'hub'> {
  address: string
  hub: OrganizationHubBrief | null
}

/** An organization of the signed-in user, with the link that attaches them to it */
export interface UserOrganization extends Omit<Organization, 'createdAt'> {
  collaboration: CollaborationLink
}

/** An organization as accepted by every method expecting one: its uuid, or a model that carries it */
export type OrganizationRef = string | Organization | OrganizationListItem | UserOrganization

/** What the organization lets its customers do and receive, under `global` of its configuration */
export interface OrganizationConfigGlobal {
  /** The domain of the interface of the organization, or `null` */
  domain?: string | null
  /** `true` lets the customers move funds themselves — the API also reads `1` and the texts `1`, `true`, `on`, `yes` as `true`; anything else refuses them `403 user_actions_disabled` */
  user_can_actions?: boolean | null
  /** The emails sent to the customers, one by one — `true` sends one, read as `user_can_actions` is */
  users_notifications?: Partial<Record<CustomerNotification, boolean | null>>
  /** Which BITGEN applications the organization shows: kept for the BITGEN interface, the API does not read it */
  apps_access?: Record<string, unknown>
  [key: string]: unknown
}

/** The look of the interface of the organization, under `interface` of its configuration */
export interface OrganizationConfigInterface {
  /** A `data:` URI, or `null` */
  logo?: string | null
  /** Main color, as `#RRGGBB`, or `null` */
  color?: string | null
  /** Color of the text on the main color, or `null` */
  textColor?: string | null
  [key: string]: unknown
}

/** The settings of an organization: the known keys typed, any other key kept as stored */
export interface OrganizationConfigData {
  global?: OrganizationConfigGlobal
  interface?: OrganizationConfigInterface
  [key: string]: unknown
}

/** The configuration of an organization, as `client.organization.config()` reads it */
export interface OrganizationConfig {
  uuid: string
  /** `CREATED` */
  state: string
  data: OrganizationConfigData
}

// ─── Parameters ───────────────────────────────────────────────────────────────

/** Everything is optional — `owner` hands the ownership over to someone else */
export interface UpdateOrganizationParams {
  name?: string
  registrationNumber?: string
  vat?: string
  mode?: OrganizationMode | (string & {})
  address?: string
  options?: Partial<OrganizationOptions>
  hub?: string
  owner?: string
}

export interface OrganizationListParams {
  offset?: number
  limit?: number
  includeClosed?: boolean
}
