import type { HttpClient } from '../http.js'
import type {
  Application,
  ApplicationRef,
  ApplicationState,
  Created,
  Extension,
  ExtensionRef,
  OrganizationRef,
  Page,
  ScheduledEnding,
} from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * The extensions of the BITGEN store, and the ones an organization installed. Reading takes an API key; asking
 * for an extension and changing its course need a session, and refuse a key before any request.
 *
 * These calls cost money: a paid extension asked for is invoiced, and taking one up again may invoice a new period.
 */
export class ExtensionResource {
  constructor(private readonly http: HttpClient) {}

  /** The catalogue — the disabled extensions are listed too */
  async list(): Promise<Page<Extension>> {
    return await this.http.get('/applications/extensions')
  }

  /** One extension of the catalogue, by uuid or by model */
  async get(extension: ExtensionRef): Promise<Extension> {
    return await this.http.get(`/applications/extensions/${pathSegment(idOf(extension, 'extension'), 'extension')}`)
  }

  /** The extensions an organization installed — the scope of the client when none is given */
  async installed(organization?: OrganizationRef): Promise<Page<Application>> {
    return await this.http.get(`/applications/${this.organization(organization)}/apps`)
  }

  /**
   * Asks for an extension: a free one is active at once, a paid one waits in `PENDING` for its invoice to be paid
   * and BITGEN to validate it. Answers the uuid of the installed application.
   */
  async request(extension: ExtensionRef, organization?: OrganizationRef): Promise<Created> {
    this.http.requireSession('client.extension.request()')
    const body = { extension: idOf(extension, 'extension') }
    return await this.http.post(`/applications/${this.organization(organization)}/extension`, body)
  }

  /**
   * Takes an application up again, or withdraws a pause or a cancellation still to come. Answers the state after
   * taking it up — `ENABLED`, or `PENDING` while a new period awaits payment — and `null` when a scheduled end
   * was withdrawn.
   */
  async activate(application: ApplicationRef): Promise<ApplicationState | null> {
    this.http.requireSession('client.extension.activate()')
    const answer = await this.http.patch<{ state?: ApplicationState } | unknown[]>(`${this.application(application)}/activate`)
    return Array.isArray(answer) ? null : (answer.state ?? null)
  }

  /** Pauses an application: at the end of the period paid when one runs (answered), at once otherwise (`null`) */
  async suspend(application: ApplicationRef): Promise<ScheduledEnding | null> {
    this.http.requireSession('client.extension.suspend()')
    return ending(await this.http.patch(`${this.application(application)}/suspend`))
  }

  /** Cancels an application: at the end of the period paid when one runs (answered), at once otherwise (`null`) */
  async cancel(application: ApplicationRef): Promise<ScheduledEnding | null> {
    this.http.requireSession('client.extension.cancel()')
    return ending(await this.http.patch(`${this.application(application)}/cancel`))
  }

  private organization(organization?: OrganizationRef): string {
    return pathSegment(organization === undefined ? this.http.scope : idOf(organization, 'organization'), 'organization')
  }

  private application(application: ApplicationRef): string {
    return `/applications/extensions/${pathSegment(idOf(application, 'application'), 'application')}`
  }
}

/** The API answers an empty list when the end applied at once */
function ending(answer: ScheduledEnding | unknown[]): ScheduledEnding | null {
  return Array.isArray(answer) ? null : answer
}
