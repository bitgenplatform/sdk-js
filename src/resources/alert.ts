import type { HttpClient } from '../http.js'
import type { Alert, AlertInspection, AlertListParams, AlertRef, Page } from '../types/index.js'
import { idOf, pathSegment, resolveUuid } from '../utils.js'

const TRACFIN_REF_LENGTH = 100

/**
 * `/alert` — the compliance alerts of the organization. Listing takes an API key or a session; inspecting and acting
 * on an alert take the session of its compliance — with real effects: an alert closed unblocks the customer, an
 * escalation or a request emails, a report files a declaration.
 */
export class AlertResource {
  constructor(private readonly http: HttpClient) {}

  /** The alerts of the organization of the scope, newest first, filtered; bots are left out */
  async list(params: AlertListParams = {}): Promise<Page<Alert>> {
    const { user } = params
    return await this.http.get('/alert', { ...params, user: user === undefined || user === null ? undefined : resolveUuid(user) })
  }

  /** The alert, the customer and the context — for the compliance, with a session */
  async inspect(alert: AlertRef): Promise<AlertInspection> {
    this.http.requireSession('client.alert.inspect()')
    return await this.http.get(`${this.path(alert)}/inspect`)
  }

  /** Closes an active alert (`RESOLVED`): the customer is unblocked */
  async proceed(alert: AlertRef, reason?: string): Promise<void> {
    await this.act('proceed', alert, reason)
  }

  /** Dismisses an alert still `OPEN` (`DISMISSED`): the customer is unblocked */
  async ignore(alert: AlertRef, reason?: string): Promise<void> {
    await this.act('ignore', alert, reason)
  }

  /** Hands the alert to a compliance administrator of the hierarchy, or to the owner — who is emailed */
  async escalate(alert: AlertRef, reason?: string): Promise<void> {
    await this.act('escalate', alert, reason)
  }

  /** Asks the hierarchy — compliance administrator, administrator, or the owner — for its opinion, by email */
  async request(alert: AlertRef, reason?: string): Promise<void> {
    await this.act('request', alert, reason)
  }

  /** Files a declaration to TRACFIN (`DECLARATED`): its document is produced and emailed to the person */
  async report(alert: AlertRef, reason?: string): Promise<void> {
    await this.act('report', alert, reason)
  }

  /** Records the reference TRACFIN gave the declaration of the alert (`CONFIRMED`) */
  async confirmDeclaration(alert: AlertRef, tracfinRef: string): Promise<void> {
    this.http.requireSession('client.alert.confirmDeclaration()')
    if (typeof tracfinRef !== 'string' || tracfinRef.trim() === '' || [...tracfinRef].length > TRACFIN_REF_LENGTH) {
      throw new TypeError(`tracfinRef must be a non-empty string of at most ${TRACFIN_REF_LENGTH} characters`)
    }
    await this.http.patch(`${this.path(alert)}/declaration`, { tracfinRef })
  }

  private async act(action: string, alert: AlertRef, reason?: string): Promise<void> {
    this.http.requireSession(`client.alert.${action}()`)
    if (reason !== undefined && typeof reason !== 'string') {
      throw new TypeError('reason must be a string')
    }
    await this.http.patch(this.path(alert), reason === undefined ? { action } : { action, reason })
  }

  private path(alert: AlertRef): string {
    return `/alert/${pathSegment(idOf(alert, 'alert'), 'alert')}`
  }
}
