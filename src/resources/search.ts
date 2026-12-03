import type { HttpClient } from '../http.js'
import type {
  CollaborationMatch,
  CustomerMatch,
  Organization,
  OrganizationHubBrief,
  Person,
  SearchMatch,
} from '../types/index.js'
import { pathSegment } from '../utils.js'

/**
 * Finds people, hubs and organizations from a few characters typed. Each domain answers twice: suggestions
 * (`SearchMatch`, a uuid and the text that names it), and the same search in detail. A search of a single
 * character answers an empty list; at most five matches come per criterion, in no set order.
 *
 * Only the organization searches and `collaboratorsDetailed()` take an API key: the other methods need a
 * session, and refuse a key before any request.
 */
export class SearchResource {
  constructor(private readonly http: HttpClient) {}

  /** Customers whose email holds the text */
  async customers(query: string): Promise<SearchMatch[]> {
    this.http.requireSession('client.search.customers()')
    return await this.http.get('/bff/search/customer', this.query(query))
  }

  /** Customers whose email or uuid holds the text, read in full */
  async customersDetailed(query: string): Promise<CustomerMatch[]> {
    this.http.requireSession('client.search.customersDetailed()')
    return await this.http.get('/bff/search/customer/grid', this.query(query))
  }

  /** Collaborators whose email holds the text — one suggestion per person */
  async collaborators(query: string): Promise<SearchMatch[]> {
    this.http.requireSession('client.search.collaborators()')
    return await this.http.get('/bff/search/collaborator', this.query(query))
  }

  /** The active links of the people whose email or uuid holds the text — one match per link, with an API key too */
  async collaboratorsDetailed(query: string): Promise<CollaborationMatch[]> {
    return await this.http.get('/bff/search/collaborator/grid', this.query(query))
  }

  /** Every person whose email holds the text, customers and collaborators alike */
  async accounts(query: string): Promise<SearchMatch[]> {
    this.http.requireSession('client.search.accounts()')
    return await this.http.get('/bff/search/accounts', this.query(query))
  }

  /** Every person whose email or uuid holds the text, read in full with the links they hold */
  async accountsDetailed(query: string): Promise<Person[]> {
    this.http.requireSession('client.search.accountsDetailed()')
    return await this.http.get('/bff/search/accounts/grid', this.query(query))
  }

  /** The hubs of the caller whose name holds the text */
  async hubs(query: string): Promise<SearchMatch[]> {
    this.http.requireSession('client.search.hubs()')
    return await this.http.get('/bff/search/hub', this.query(query))
  }

  /** The hubs of the caller whose name or uuid holds the text, read in full */
  async hubsDetailed(query: string): Promise<OrganizationHubBrief[]> {
    this.http.requireSession('client.search.hubsDetailed()')
    return await this.http.get('/bff/search/hub/grid', this.query(query))
  }

  /** The organizations of the caller whose name holds the text — with an API key, its own organization only */
  async organizations(query: string): Promise<SearchMatch[]> {
    return await this.http.get('/bff/search/organization', this.query(query))
  }

  /** The organizations of the caller whose name, uuid, registration number or VAT number holds the text, read in full */
  async organizationsDetailed(query: string): Promise<Organization[]> {
    return await this.http.get('/bff/search/organization/grid', this.query(query))
  }

  /** The customer whose uuid — or, with `by: 'login'`, whose email — is the value given; `null` when none is */
  async findCustomer(value: string, by: 'uuid' | 'login' | (string & {}) = 'uuid'): Promise<SearchMatch | null> {
    this.http.requireSession('client.search.findCustomer()')
    return await this.find('customer', value, by)
  }

  /** The collaborator whose uuid — or, with `by: 'login'`, whose email — is the value given; `null` when none is */
  async findCollaborator(value: string, by: 'uuid' | 'login' | (string & {}) = 'uuid'): Promise<SearchMatch | null> {
    this.http.requireSession('client.search.findCollaborator()')
    return await this.find('collaborator', value, by)
  }

  /** The hub of the caller whose uuid — or, with `by: 'name'`, whose name — is the value given; `null` when none is */
  async findHub(value: string, by: 'uuid' | 'name' | (string & {}) = 'uuid'): Promise<SearchMatch | null> {
    this.http.requireSession('client.search.findHub()')
    return await this.find('hub', value, by)
  }

  /** The organization of the caller whose uuid, name, registration number or VAT number is the value given; `null` when none is */
  async findOrganization(
    value: string,
    by: 'uuid' | 'name' | 'registrationNumber' | 'vat' | (string & {}) = 'uuid',
  ): Promise<SearchMatch | null> {
    return await this.find('organization', value, by)
  }

  /** The API answers an empty list, not an object, when nothing is found */
  private async find(domain: string, value: string, by: string): Promise<SearchMatch | null> {
    const answer = await this.http.get<SearchMatch | unknown[]>(
      `/bff/loadby/${domain}/${pathSegment(value, 'value')}/${pathSegment(by, 'by')}`,
    )
    return Array.isArray(answer) ? null : answer
  }

  private query(query: string): { search: string } {
    if (typeof query !== 'string') {
      throw new TypeError('query must be a string')
    }
    return { search: query }
  }
}
