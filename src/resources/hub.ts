import { HubRole } from '../constants.js'
import type { HttpClient } from '../http.js'
import type {
  Created,
  HubListParams,
  HubMember,
  HubMemberRef,
  HubOrganization,
  HubRef,
  HubSubscription,
  OrganizationHubBrief,
  OrganizationRef,
  Page,
  PageParams,
  UserRef,
} from '../types/index.js'
import { idOf, pathSegment, resolveUuid } from '../utils.js'

const NAME_LENGTH = 255
const ROLES: readonly string[] = Object.values(HubRole)

/**
 * `/hub` — the hubs of the signed-in person: a hub gathers organizations, and its administrators hold every right in
 * each of them. Every call needs a session, an API key is refused before any request. Opening and closing a hub is for
 * BITGEN only; an organization joins a hub through `client.organization.update()`, which checks both sides.
 */
export class HubResource {
  constructor(private readonly http: HttpClient) {}

  /** The hubs the person is a member of — closed ones with `includeClosed` */
  async list(params: HubListParams = {}): Promise<Page<OrganizationHubBrief>> {
    this.http.requireSession('client.hub.list()')
    return await this.http.get('/hub', { ...params })
  }

  /** One hub, read by one of its administrators */
  async get(hub: HubRef): Promise<OrganizationHubBrief> {
    this.http.requireSession('client.hub.get()')
    return await this.http.get(this.path(hub))
  }

  /** Renames a hub — an administrator of it */
  async update(hub: HubRef, name: string): Promise<void> {
    this.http.requireSession('client.hub.update()')
    if (typeof name !== 'string' || name.trim() === '' || [...name].length > NAME_LENGTH) {
      throw new TypeError(`name must be a non-empty string of at most ${NAME_LENGTH} characters`)
    }
    await this.http.put(this.path(hub), { name })
  }

  /** The active members of a hub, and their roles */
  async members(hub: HubRef, params: PageParams = {}): Promise<Page<HubMember>> {
    this.http.requireSession('client.hub.members()')
    return await this.http.get(`${this.path(hub)}/memberships`, { ...params })
  }

  /** One membership */
  async member(hub: HubRef, membership: HubMemberRef): Promise<HubMember> {
    this.http.requireSession('client.hub.member()')
    return await this.http.get(this.membershipPath(hub, membership))
  }

  /**
   * Makes a person — by uuid or email — a member of a hub: the owner of the hub only. An administrator holds every
   * right in each organization of the hub; naming an owner is for BITGEN only
   */
  async addMember(hub: HubRef, member: UserRef, roles: HubRole[]): Promise<Created> {
    this.http.requireSession('client.hub.addMember()')
    const body = { member: resolveUuid(member), roles: hubRoles(roles) }
    return await this.http.post(`${this.path(hub)}/memberships`, body)
  }

  /** Replaces the roles of a member — the owner of the hub only */
  async updateMember(hub: HubRef, membership: HubMemberRef, roles: HubRole[]): Promise<void> {
    this.http.requireSession('client.hub.updateMember()')
    const body = { roles: hubRoles(roles) }
    await this.http.put(this.membershipPath(hub, membership), body)
  }

  /** Removes a member from a hub — the owner of the hub only; the last owner stays */
  async removeMember(hub: HubRef, membership: HubMemberRef): Promise<void> {
    this.http.requireSession('client.hub.removeMember()')
    await this.http.delete(this.membershipPath(hub, membership))
  }

  /** The organizations of a hub — closed ones with `includeClosed` */
  async organizations(hub: HubRef, params: HubListParams = {}): Promise<Page<HubOrganization>> {
    this.http.requireSession('client.hub.organizations()')
    return await this.http.get(`${this.path(hub)}/organizations`, { ...params })
  }

  /**
   * Takes an organization out of a hub, at once: the administrators of the hub lose their rights on it, and it goes
   * back to its own subscription — without one, what needs a plan answers `426 subscription_required`
   */
  async detach(hub: HubRef, organization: OrganizationRef | HubOrganization): Promise<void> {
    this.http.requireSession('client.hub.detach()')
    await this.http.delete(`${this.path(hub)}/organizations/${pathSegment(idOf(organization, 'organization'), 'organization')}`)
  }

  /** The plan of a hub and its subscription, `label` and `description` decoded into `{ fr, en }` */
  async subscription(hub: HubRef): Promise<HubSubscription> {
    this.http.requireSession('client.hub.subscription()')
    const answer = await this.http.get<HubSubscription>(`/subscription/hub/${pathSegment(idOf(hub, 'hub'), 'hub')}`)
    return {
      ...answer,
      label: localized(answer.label),
      description: localized(answer.description),
      features: (answer.features ?? []).map((feature) => ({ ...feature, label: localized(feature.label), description: localized(feature.description), data: featureValue(feature.data) })),
    }
  }

  private path(hub: HubRef): string {
    return `/hub/${pathSegment(idOf(hub, 'hub'), 'hub')}`
  }

  private membershipPath(hub: HubRef, membership: HubMemberRef): string {
    return `${this.path(hub)}/memberships/${pathSegment(idOf(membership, 'membership'), 'membership')}`
  }
}

/** The roles of a member: a non-empty list of `HubRole` values, each sent once */
function hubRoles(roles: HubRole[]): HubRole[] {
  if (!Array.isArray(roles) || roles.length === 0 || !roles.every((role) => ROLES.includes(role))) {
    throw new TypeError(`roles must be a non-empty list of ${ROLES.join(' or ')}`)
  }
  return [...new Set(roles)]
}

/**
 * The API stores a text in two languages as the JSON of `{ fr, en }`, and answers that JSON as a string: decoded here.
 * A text that is not that JSON is the same in both languages.
 */
function localized(value: unknown): Record<string, string> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  }
  if (typeof value !== 'string') {
    return {}
  }
  try {
    const decoded: unknown = JSON.parse(value)
    if (typeof decoded === 'object' && decoded !== null && (!Array.isArray(decoded) || decoded.length === 0)) {
      return localized(Array.isArray(decoded) ? {} : decoded)
    }
  } catch {
    // a plain text
  }
  return { fr: value, en: value }
}

/**
 * The value of a feature: the plan of the hub overrides it with the value itself; otherwise the API answers the
 * feature as stored, the JSON of `{ type, value }` as a string — its `value` taken here
 */
function featureValue(data: unknown): unknown {
  if (typeof data !== 'string') {
    return data
  }
  try {
    const decoded: unknown = JSON.parse(data)
    if (typeof decoded === 'object' && decoded !== null && !Array.isArray(decoded) && 'value' in decoded) {
      return decoded.value
    }
  } catch {
    // a plain text, such as '30+'
  }
  return data
}
