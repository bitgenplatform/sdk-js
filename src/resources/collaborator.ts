import type { HttpClient } from '../http.js'
import type {
  AddCollaboratorParams,
  AssignCollaboratorParams,
  Collaboration,
  CollaborationRef,
  CollaborationRole,
  Collaborator,
  CollaboratorListParams,
  Created,
  OrganizationRef,
  Page,
  PageParams,
  Person,
  RemoveCollaborationParams,
  UpdateCollaborationParams,
} from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * The people of an organization and the roles they hold. A **collaboration** is the link between a person
 * and an organization; `list()` and `accounts()` answer the people with their links, the other methods work
 * on one link at a time. Links awaiting an answer (`CollaborationState.WAIT`) are invitations under way, and
 * `client.invitation` is what answers them.
 */
export class CollaboratorResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * The collaborators reachable: the people who hold a role above the plain customer one. A signed-in user
   * sees every organization they administer at once; `strict` bounds the answer to the scope of the client.
   */
  async list(params: CollaboratorListParams = {}): Promise<Page<Collaborator>> {
    return await this.http.get('/user', { ...params })
  }

  /** Every person reachable, the customers of the organization included — same parameters as `list` */
  async accounts(params: CollaboratorListParams = {}): Promise<Page<Person>> {
    return await this.http.get('/accounts', { ...params })
  }

  /** The active links of one organization — neither the links awaiting an answer, nor the revoked ones */
  async collaborations(organization: OrganizationRef, params: PageParams = {}): Promise<Page<Collaboration>> {
    return await this.http.get(`/organization/${this.organization(organization)}/collaborations`, { ...params })
  }

  /** One link, by uuid or by model */
  async get(organization: OrganizationRef, collaboration: CollaborationRef): Promise<Collaboration> {
    return await this.http.get(`/organization/${this.organization(organization)}/collaborations/${this.collaboration(collaboration)}`)
  }

  /** Attaches a person to an organization. The link is active at once, with nothing to accept */
  async add(organization: OrganizationRef, params: AddCollaboratorParams): Promise<Created> {
    return await this.http.post(`/organization/${this.organization(organization)}/collaborations`, { ...params })
  }

  /** Adds a role and names who is responsible, on a link that already exists */
  async assign(organization: OrganizationRef, params: AssignCollaboratorParams): Promise<Created> {
    return await this.http.post(`/organization/${this.organization(organization)}/collaborations/assign`, { ...params })
  }

  /** Replaces the roles of a link, and who is responsible for it */
  async update(organization: OrganizationRef, collaboration: CollaborationRef, params: UpdateCollaborationParams): Promise<void> {
    await this.http.put(`/organization/${this.organization(organization)}/collaborations/${this.collaboration(collaboration)}`, { ...params })
  }

  /** Revokes a link — `rebalanceTo` names who takes over the people it was responsible for */
  async remove(organization: OrganizationRef, collaboration: CollaborationRef, params: RemoveCollaborationParams = {}): Promise<void> {
    await this.http.delete(`/organization/${this.organization(organization)}/collaborations/${this.collaboration(collaboration)}`, { ...params })
  }

  /** Takes one role off a link. Taking the last one revokes the link */
  async removeRole(organization: OrganizationRef, collaboration: CollaborationRef, role: CollaborationRole | (string & {})): Promise<void> {
    const path = `/organization/${this.organization(organization)}/collaborations/${this.collaboration(collaboration)}/roles/${pathSegment(role, 'role')}`
    await this.http.delete(path)
  }

  private organization(organization: OrganizationRef): string {
    return pathSegment(idOf(organization, 'organization'), 'organization')
  }

  private collaboration(collaboration: CollaborationRef): string {
    return pathSegment(idOf(collaboration, 'collaboration'), 'collaboration')
  }
}
