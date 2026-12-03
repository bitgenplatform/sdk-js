import type { HttpClient } from '../http.js'
import { ApikeyDuration } from '../constants.js'
import type { Apikey, ApikeyListParams, ApikeyLog, CreatedApikey, Page, PageParams } from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DURATIONS: readonly string[] = Object.values(ApikeyDuration)
const NAME_LENGTH = 255

/**
 * `/organization/{scope}/apikeys` — the keys of the organization and the journal of their calls. Reading and
 * revoking take an API key or a session, creating a session only. `{organization}` is always the scope.
 */
export class ApikeysResource {
  constructor(private readonly http: HttpClient) {}

  /** Keys of the organization — revoked ones with `includeRevoked` */
  async list(params: ApikeyListParams = {}): Promise<Page<Apikey>> {
    return await this.http.get(`/organization/${this.organization()}/apikeys`, { ...params })
  }

  /** One key by uuid, or by model */
  async get(apikey: string | Apikey): Promise<Apikey> {
    return await this.http.get(`/organization/${this.organization()}/apikeys/${key(apikey)}`)
  }

  /** Calls made with the key: path, inputs (PII masked), status, error */
  async logs(apikey: string | Apikey, params: PageParams = {}): Promise<Page<ApikeyLog>> {
    return await this.http.get(`/organization/${this.organization()}/apikeys/${key(apikey)}/logs`, { ...params })
  }

  /**
   * Creates a key, with a session: a name, the permissions it carries — each one the person holds in the organization,
   * never `all` — and how long it is valid. Answers its secret, given this once only.
   */
  async create(name: string, permissions: string[], duration: ApikeyDuration): Promise<CreatedApikey> {
    this.http.requireSession('client.apikeys.create()')
    if (typeof name !== 'string' || name.trim() === '' || [...name].length > NAME_LENGTH) {
      throw new TypeError(`name must be a non-empty string of at most ${NAME_LENGTH} characters`)
    }
    if (!Array.isArray(permissions) || permissions.length === 0 || !permissions.every((permission) => typeof permission === 'string' && permission.trim() !== '')) {
      throw new TypeError('permissions must be a non-empty list of non-empty strings')
    }
    if (!DURATIONS.includes(duration)) {
      throw new TypeError(`duration must be ${DURATIONS.slice(0, -1).join(', ')} or ${DURATIONS[DURATIONS.length - 1]}`)
    }
    return await this.http.post(`/organization/${this.organization()}/apikeys`, { name, permissions, duration })
  }

  /** Revokes a key, by uuid or by model: it is refused from the next call on. A key may revoke itself */
  async revoke(apikey: string | Apikey): Promise<void> {
    await this.http.delete(`/organization/${this.organization()}/apikeys/${key(apikey)}`)
  }

  private organization(): string {
    return pathSegment(this.http.scope, 'scope')
  }
}

/** The uuid of a key — never the key itself, which the API would accept and journal in the path */
function key(apikey: string | Apikey): string {
  const uuid = idOf(apikey, 'apikey')
  if (!UUID.test(uuid)) {
    throw new TypeError('apikey must be the uuid of the key, never its secret')
  }
  return uuid
}
