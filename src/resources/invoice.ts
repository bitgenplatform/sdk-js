import type { HttpClient } from '../http.js'
import type { Invoice, InvoiceRef, Page, PageParams } from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * `/invoice` — the invoices of the organization, with an API key or a session. Creating, settling or sending one again
 * is for BITGEN only.
 */
export class InvoiceResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * The invoices of the organization of the scope. With a session, what the person sees depends on their role: all of
   * them from compliance administrator up, those of the customers below, their own for a customer.
   */
  async list(params: PageParams = {}): Promise<Page<Invoice>> {
    return await this.http.get('/invoice', { ...params })
  }

  /** A link to the PDF of an invoice, valid 150 seconds: open it at once, never store it */
  async download(invoice: InvoiceRef): Promise<string> {
    const answer = await this.http.get<{ url: string }>(`/invoice/${pathSegment(idOf(invoice, 'invoice'), 'invoice')}/download`)
    return answer.url
  }
}
