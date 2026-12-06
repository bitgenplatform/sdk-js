import { CollaborationRole } from '../constants.js'
import type { HttpClient } from '../http.js'
import type {
  Account,
  AccountAddressParams,
  AccountCollaborationsParams,
  CloseAccountParams,
  Collaboration,
  CreateCustomerParams,
  Created,
  Customer,
  CustomerListParams,
  Page,
  UpdateCustomerParams,
  UserRef,
} from '../types/index.js'
import { pathSegment, requireText, resolveUuid } from '../utils.js'

/** The roles `create` gives: the plain customer, then the collaborators up to the administrator */
const ROLES: readonly string[] = [
  CollaborationRole.USER,
  CollaborationRole.EMPLOYEE,
  CollaborationRole.DEV,
  CollaborationRole.RESPONSIBLE,
  CollaborationRole.COMPLIANCE,
  CollaborationRole.COMPLIANCE_ADMIN,
  CollaborationRole.ADMIN,
]

/** The details `update` writes under `account`, with the length of their column: beyond it, the API fails */
const DETAILS = { firstname: 255, lastname: 255, email: 512, phoneZone: 6, fin: 100 } as const

/** `phone_number` is a signed integer column */
const PHONE_MAX = 2147483647

/**
 * `/customer`, `/account` — permissions `customer.write`, `customer.read`, `account.read`, `account.write`,
 * `account.admin`. Freezing an account and writing its address are the compliance's, with a session; removing one
 * is kept for BITGEN's administrators.
 */
export class CustomerResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Create a customer of the organization — or, with `group.role`, a collaborator — or invite an existing,
   * KYC-validated account to it. By default an activation email is sent: the account stays `CREATED` and invisible
   * to the financial routes (bank, custody, trading, staking) until they activate (`account.needActivation: false`
   * skips it).
   */
  async create(params: CreateCustomerParams): Promise<Created> {
    const { group, ...rest } = params
    const manager = group?.manager
    const role = group?.role
    if (manager !== undefined) {
      requireText(manager, 'group.manager')
    } else if (!this.http.hasSession()) {
      throw new TypeError('group.manager is required with an API key: the uuid of the collaborator who follows the person')
    }
    if (role !== undefined && !ROLES.includes(role)) {
      throw new TypeError(`group.role must be ${ROLES.slice(0, -1).join(', ')} or ${ROLES[ROLES.length - 1]}`)
    }
    // The organization is always the scope: a caller never picks another one
    return await this.http.post('/customer', { ...rest, group: { manager, role, organization: this.http.scope } })
  }

  /** List the organization's customers (a freshly created one appears as `CREATED`) */
  async list(params: CustomerListParams = {}): Promise<Page<Customer>> {
    return await this.http.get('/customer', { ...params })
  }

  /** Get an account by uuid, email (login) or model (`Created`, `Customer`…) */
  async get(user: UserRef): Promise<Account> {
    return await this.http.get(`/account/${pathSegment(resolveUuid(user), 'user')}`)
  }

  /**
   * Update an account — a field left out keeps its value. A key writes the settings: theme, locale, notifications.
   * The details — names, email, phone, tax number — need a session: the person may change their own `email` and
   * `fin`, the compliance of the organization all of them; for anybody else, the API writes none and answers all
   * the same. A key giving them is refused before any request.
   */
  async update(user: UserRef, params: UpdateCustomerParams): Promise<void> {
    const path = `/account/${pathSegment(resolveUuid(user), 'user')}`
    const account = details(params)
    if (account !== undefined) {
      this.http.requireSession('client.customer.update() with firstname, lastname, email, phoneZone, phoneNumber or fin')
    }
    await this.http.put(path, {
      action: { theme: params.theme, locale: params.locale },
      notifications: params.notifications,
      account,
    })
  }

  /** Freezes an account, by uuid: every session of it ends, and it stays blocked until `unfreeze()`. A session of the compliance */
  async freeze(user: UserRef): Promise<void> {
    this.http.requireSession('client.customer.freeze()')
    await this.http.patch(`/account/freeze/${pathSegment(resolveUuid(user), 'user')}`)
  }

  /** Makes an account, by uuid, `ENABLED` — whatever its state, frozen or not: only unfreeze an account you froze. A session of the compliance */
  async unfreeze(user: UserRef): Promise<void> {
    this.http.requireSession('client.customer.unfreeze()')
    await this.http.patch(`/account/unfreeze/${pathSegment(resolveUuid(user), 'user')}`)
  }

  /** The postal address of an account, in the three forms of `client.account.address()` — a session of the compliance */
  async address(user: UserRef, params: AccountAddressParams): Promise<void> {
    this.http.requireSession('client.customer.address()')
    await this.http.put(`/account/address/${pathSegment(resolveUuid(user), 'user')}`, { ...params })
  }

  /**
   * The links of an account, active ones — revoked ones with `includeRevoked`. Only the links to the organizations
   * the caller may read the people of are answered. Not paginated
   */
  async collaborations(user: UserRef, params: AccountCollaborationsParams = {}): Promise<Page<Collaboration>> {
    return await this.http.get(`/account/${pathSegment(resolveUuid(user), 'user')}/collaborations`, { ...params })
  }

  /**
   * Removes an account, by uuid — kept for BITGEN's administrators, with a session. A person who also belongs to
   * other organizations only loses their link to this one; otherwise the account is closed. `rebalanceTo` is the uuid
   * of the account that takes over the people this one was responsible for.
   */
  async remove(user: UserRef, params: CloseAccountParams = {}): Promise<void> {
    this.http.requireSession('client.customer.remove()')
    const path = `/account/${pathSegment(resolveUuid(user), 'user')}`
    const rebalanceTo = params.rebalanceTo === undefined ? undefined : requireText(params.rebalanceTo, 'rebalanceTo')
    await this.http.delete(path, rebalanceTo === undefined ? {} : { rebalanceTo })
  }
}

/** The details of `update`, checked — `undefined` when none is given */
function details(params: UpdateCustomerParams): Record<string, string | number> | undefined {
  const account: Record<string, string | number> = {}
  for (const [name, max] of Object.entries(DETAILS)) {
    const value: unknown = params[name as keyof typeof DETAILS]
    if (value === undefined) continue
    if (typeof value !== 'string' || value.trim() === '' || [...value].length > max) {
      throw new TypeError(`${name} must be a non-empty string of at most ${max} characters`)
    }
    account[name] = value
  }
  if (params.phoneNumber !== undefined) {
    account.phoneNumber = phoneNumber(params.phoneNumber)
  }
  return Object.keys(account).length === 0 ? undefined : account
}

/** A phone number without its zone, as a whole number or the string of its digits */
function phoneNumber(value: number | string): number | string {
  const digits = typeof value === 'string' && /^[0-9]+$/.test(value)
  const whole = typeof value === 'number' && Number.isInteger(value) && value >= 0
  if ((!digits && !whole) || Number(value) > PHONE_MAX) {
    throw new TypeError(`phoneNumber must be a whole number from 0 to ${PHONE_MAX}, or the string of its digits`)
  }
  return value
}
