import type { HttpClient } from '../http.js'
import type { CustomerDashboard, OrganizationDashboard, UserRef } from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * The figures of a home screen: the dashboard of an organization and the one of a customer. Both take an API key
 * or a session.
 */
export class DashboardResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * The dashboard of the organization of the scope — of the customers the caller sees in it. A signed-in customer —
   * below the employee role — receives their own dashboard instead, a `CustomerDashboard`: tell them apart with
   * `'accounts' in dashboard`.
   */
  async organization(): Promise<OrganizationDashboard | CustomerDashboard> {
    return await this.http.get('/crypto/overview')
  }

  /** The dashboard of one customer of the organization */
  async customer(user: UserRef): Promise<CustomerDashboard> {
    return await this.http.get(`/crypto/overview/${pathSegment(idOf(user, 'user'), 'user')}`)
  }
}
