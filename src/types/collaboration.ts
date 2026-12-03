export type { CollaborationRole, CollaborationState } from '../constants.js'
import type { CollaborationRole, CollaborationState } from '../constants.js'
import type { CustomerAccount, CustomerClient, CustomerSetup, CollaboratorLink, ManagerLink, Identity } from './customer.js'
import type { OrganizationHubBrief, OrganizationOwner } from './organization.js'

/** A person on one end of a link: the collaborator, or the one responsible for them */
export interface CollaborationMember {
  uuid: string
  state: string
  /** Email */
  login: string
  bot: boolean
}

/** The organization of a link, as the link answers it */
export interface CollaborationOrganization {
  uuid: string
  createdAt: number
  state: string
  hub: OrganizationHubBrief | null
  name: string
  mode: string
  owner: OrganizationOwner | null
}

/** The invitation that opened a link, while it awaits an answer — accepting or declining destroys it */
export interface CollaborationInvitation {
  createdAt: number
  state: string
  /** Email the invitation was sent to */
  email: string
  firstname: string
  lastname: string | null
  /** Raw JSON: the name of the organization and of the person who invited */
  data: string
}

/** The link between a person and an organization: the roles it carries, who is responsible, and its state */
export interface Collaboration {
  uuid: string
  createdAt: number
  state: CollaborationState | (string & {})
  collaborator: CollaborationMember | null
  manager: CollaborationMember | null
  organization: CollaborationOrganization
  invitation: CollaborationInvitation | null
  roles: string[]
  mandate: string
  mandatedAt: number | null
}

/** An invitation as the account of its holder shows it — the API answers it unformatted, and the SDK keeps what is of use */
export interface PendingInvitation {
  state: string
  /** Email the invitation was sent to */
  email: string
  firstname: string
  lastname: string | null
}

/** The link as an organization of the signed-in user carries it (`Me.organizations`) */
export interface CollaborationLink {
  uuid: string
  state: CollaborationState | (string & {})
  /** Filled while the link awaits an answer: the invitation to accept or decline */
  invitation: PendingInvitation | null
  roles: string[]
  mandate: string
  mandatedAt: number | null
}

/** A person of the scope, with the links they hold — a `WAIT` link is an invitation under way */
export interface Person {
  uuid: string
  createdAt: number
  state: string
  /** `false` once the account is closed */
  isAvailable: boolean
  /** Email */
  login: string
  account: CustomerAccount
  client: CustomerClient
  action: { setup: CustomerSetup }
  identity: Identity
  canLogin: boolean
  /** A technical customer the organization runs for its own account */
  bot: boolean
  collaborations: { collaborator: CollaboratorLink[], manager: ManagerLink[] }
}

/** A collaborator: a person who holds a role above the plain customer one, in an organization of the scope */
export type Collaborator = Omit<Person, 'isAvailable'>

/** A link as accepted by every method expecting one: its uuid, or a model that carries it */
export type CollaborationRef = string | Collaboration | CollaborationLink

// ─── Parameters ───────────────────────────────────────────────────────────────

/** `strict` bounds the list to the organization of the scope, and to what the caller may see inside it */
export interface CollaboratorListParams {
  offset?: number
  limit?: number
  includeClosed?: boolean
  strict?: boolean
  /** Only the people this collaborator is responsible for */
  manager?: string
}

export interface AddCollaboratorParams {
  /** Who is attached: their uuid, or their email */
  collaborator: string
  /** Roles of the link — on a link that already exists, exactly one role, which is added to the others */
  roles: (CollaborationRole | (string & {}))[]
}

/** `role` and `manager` are both optional, and at least one is needed */
export interface AssignCollaboratorParams {
  collaborator: string
  role?: CollaborationRole | (string & {})
  /** Who becomes responsible — they must hold at least `CollaborationRole.EMPLOYEE` in the organization */
  manager?: string
}

/** `roles` replaces the list, `manager` takes over — `'none'` detaches the current one */
export interface UpdateCollaborationParams {
  roles?: (CollaborationRole | (string & {}))[]
  manager?: string
}

export interface RemoveCollaborationParams {
  /** Who takes over the people this collaborator was responsible for */
  rebalanceTo?: string
}
