import type { HttpClient } from '../http.js'
import type {
  Organization,
  OrganizationListItem,
  OrganizationConfig,
  OrganizationConfigData,
  OrganizationListParams,
  OrganizationRef,
  Page,
  UpdateOrganizationParams,
} from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * The organizations of the caller. A signed-in user works in every organization they collaborate in, and
 * reads them all here; an API key knows only its own, the one its scope names. The organization a call acts
 * on is the one given, not the scope — pass it, or leave it out to act on the scope.
 */
export class OrganizationResource {
  constructor(private readonly http: HttpClient) {}

  /** The organizations of the caller — closed ones with `includeClosed` */
  async list(params: OrganizationListParams = {}): Promise<Page<OrganizationListItem>> {
    return await this.http.get('/organization', { ...params })
  }

  /** One organization, by uuid or by model — the scope of the client when nothing is given */
  async get(organization?: OrganizationRef): Promise<Organization> {
    return await this.http.get(`/organization/${this.segment(organization)}`)
  }

  /** Changes an organization — `owner` hands its ownership over to someone else */
  async update(organization: OrganizationRef, params: UpdateOrganizationParams): Promise<void> {
    await this.http.put(`/organization/${this.segment(organization)}`, { ...params })
  }

  /** Closes an organization and revokes its API keys — refused while a collaborator is still attached */
  async close(organization: OrganizationRef): Promise<void> {
    await this.http.delete(`/organization/${this.segment(organization)}`)
  }

  /** The configuration of an organization: what its customers may do and receive, and its look — needs a session */
  async config(organization?: OrganizationRef): Promise<OrganizationConfig> {
    this.http.requireSession('client.organization.config()')
    return await this.http.get(`/config/${this.segment(organization)}`)
  }

  /**
   * Changes the configuration of an organization: what is sent is merged into it, key by key, and what is left out
   * is kept. It applies to the customers at once — needs a session
   */
  async configure(settings: OrganizationConfigData, organization?: OrganizationRef): Promise<void> {
    this.http.requireSession('client.organization.configure()')
    checkSettings(settings)
    await this.http.patch(`/config/${this.segment(organization)}`, settings)
  }

  private segment(organization?: OrganizationRef): string {
    return pathSegment(organization === undefined ? this.http.scope : idOf(organization, 'organization'), 'organization')
  }
}

const TEXTS = { global: ['domain'], interface: ['logo', 'color', 'textColor'] } as const

/**
 * The known keys keep their shape: the API merges what it receives into the configuration as it is, so a `global`
 * sent as a string would wipe out every setting under it
 */
function checkSettings(settings: OrganizationConfigData): void {
  if (!isObject(settings)) {
    throw new TypeError('settings must be an object: { global?, interface? }')
  }
  for (const branch of ['global', 'interface'] as const) {
    const value = settings[branch]
    if (value === undefined) {
      continue
    }
    if (!isObject(value)) {
      throw new TypeError(`settings.${branch} must be an object`)
    }
    for (const key of TEXTS[branch]) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] !== 'string') {
        throw new TypeError(`settings.${branch}.${key} must be a string or null`)
      }
    }
  }
  checkGlobal(settings.global)
}

function checkGlobal(global: OrganizationConfigData['global']): void {
  if (global === undefined) {
    return
  }
  if (!isFlag(global.user_can_actions)) {
    throw new TypeError('settings.global.user_can_actions must be true, false or null')
  }
  if (global.apps_access !== undefined && !isObject(global.apps_access)) {
    throw new TypeError('settings.global.apps_access must be an object')
  }
  const notifications = global.users_notifications
  if (notifications === undefined) {
    return
  }
  if (!isObject(notifications)) {
    throw new TypeError('settings.global.users_notifications must be an object, by email')
  }
  for (const [name, value] of Object.entries(notifications)) {
    if (!isFlag(value)) {
      throw new TypeError(`settings.global.users_notifications.${name} must be true, false or null`)
    }
  }
}

/** A switch of the configuration: only `true` turns it on, `false` and `null` keep it off */
function isFlag(value: unknown): boolean {
  return value === undefined || value === null || typeof value === 'boolean'
}

/** An object — or `[]`, the way the API answers an empty one, which changes nothing once merged */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && (!Array.isArray(value) || value.length === 0)
}
