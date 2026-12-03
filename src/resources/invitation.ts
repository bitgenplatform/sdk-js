import type { HttpClient } from '../http.js'
import type { CollaborationRef, Created, UserRef } from '../types/index.js'
import { InvitationAction } from '../constants.js'
import { idOf, pathSegment, resolveUuid } from '../utils.js'

/**
 * Invitations received and sent. One is opened when an organization attaches an account that already
 * exists: the link waits, and the person accepts or declines. An account created from scratch has no
 * invitation — it joins the organization by activating itself (`client.account.activate()`).
 *
 * These methods take the **link**, not the invitation: the `collaboration` of an organization of
 * `client.account.get()`, or a `WAIT` link of `client.collaborator.list()`.
 */
export class InvitationResource {
  constructor(private readonly http: HttpClient) {}

  /** Accepts one's own invitation: the link becomes active, and the invitation is destroyed */
  async accept(collaboration: CollaborationRef): Promise<void> {
    this.http.requireSession('client.invitation.accept()')
    await this.http.patch(this.path(collaboration), { action: InvitationAction.ACCEPT })
  }

  /** Declines one's own invitation: the link is revoked, and the invitation is destroyed */
  async decline(collaboration: CollaborationRef): Promise<void> {
    this.http.requireSession('client.invitation.decline()')
    await this.http.patch(this.path(collaboration), { action: InvitationAction.DECLINE })
  }

  /** Emails the invitation again to the person invited */
  async resend(collaboration: CollaborationRef): Promise<void> {
    await this.http.post(`${this.path(collaboration)}/resend`)
  }

  /** Emails the **activation** link again, for an account created by the organization that never activated */
  async resendActivation(user: UserRef): Promise<Created> {
    return await this.http.patch(`/customer/${pathSegment(resolveUuid(user), 'user')}/resend-activation`)
  }

  private path(collaboration: CollaborationRef): string {
    return `/invitation/${pathSegment(idOf(collaboration, 'collaboration'), 'collaboration')}`
  }
}
