import type { HttpClient } from '../http.js'
import type {
  Core,
  CoreListParams,
  CoreSettings,
  CoreSettingsInput,
  OrganizationRef,
  Page,
} from '../types/index.js'
import { assetFilter, idOf, pathSegment } from '../utils.js'

/** The value a configuration reads in place of a secret, and that keeps it as it is when sent back */
const MASK = '***'

/**
 * The connectors of the platform, and the ones an organization uses. `list()` and `get()` read the catalogue;
 * `config()` reads the configuration of an organization, `configure()` changes it — with a session only.
 */
export class CoreResource {
  constructor(private readonly http: HttpClient) {}

  /** Connectors matching the filters — not paginated, `count` is everything that matches */
  async list(params: CoreListParams = {}): Promise<Page<Core>> {
    // spread first: the query keeps the order of the params, `asset` is replaced in place (absent or null = no filter)
    return await this.http.get('/applications/core', { ...params, asset: assetFilter(params.asset) })
  }

  /** One connector by uuid or by model */
  async get(core: string | Core): Promise<Core> {
    return await this.http.get(`/applications/core/${pathSegment(idOf(core, 'core'), 'core')}`)
  }

  /** The connectors an organization uses, type by type, the secrets read as `***` — the scope of the client when none is given */
  async config(organization?: OrganizationRef): Promise<CoreSettings> {
    const answer = await this.http.get<CoreSettings | unknown[]>(`/applications/${this.organization(organization)}/core`)
    // an organization that never configured anything answers an empty list
    return Array.isArray(answer) ? {} : answer
  }

  /**
   * Changes the connectors of an organization, type by type — the types left out are kept. Changing a provider
   * emails a DORA report to the owner of the organization, and every call uses the new one at once.
   */
  async configure(settings: CoreSettingsInput, organization?: OrganizationRef): Promise<void> {
    this.http.requireSession('client.core.configure()')
    if (typeof settings !== 'object' || settings === null || Array.isArray(settings)) {
      throw new TypeError('settings must be an object, by connector type')
    }
    await this.http.put(`/applications/${this.organization(organization)}/core`, settings, secretsOf(settings))
  }

  private organization(organization?: OrganizationRef): string {
    return pathSegment(organization === undefined ? this.http.scope : idOf(organization, 'organization'), 'organization')
  }
}

/** The values of the `password` fields sent, so that no error ever carries them back */
function secretsOf(settings: CoreSettingsInput): string[] {
  const secrets: string[] = []
  for (const setting of Object.values(settings)) {
    // a list, as the catalogue gives it, or an object by name, which the API reads too
    const config: unknown = setting?.config
    for (const field of (typeof config === 'object' && config !== null ? Object.values(config) : []) as Array<{ data?: { type?: unknown, value?: unknown } } | undefined>) {
      const value = field?.data?.value
      if (field?.data?.type === 'password' && typeof value === 'string' && value !== '' && value !== MASK) {
        secrets.push(value)
      }
    }
  }
  return secrets
}
