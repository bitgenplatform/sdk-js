export type { InvoiceState } from '../constants.js'
import type { InvoiceState } from '../constants.js'

/** One line of an invoice — amounts in euros, for one unit: the total adds `amount` times `quantity`, or `amountWithoutVat` times `quantity` on a line with a service fee */
export interface InvoiceLine {
  label: string
  /** One unit: its price with VAT — or, on a line with a service fee, its price less the fee */
  amount: number
  quantity: number
  /** The price of one unit — before VAT, or, on a line with a service fee, the price the fee is taken from */
  amountWithoutVat: number
  /** The part that is a service fee, `0` when there is none */
  serviceCost: number
  /** The VAT of one unit */
  vat: number
}

/** What an invoice is printed with */
export interface InvoiceData {
  /** The title of the document, in the language of the invoice */
  title: string
  /** `FR` or `EN` */
  locale: string
  /** The billing address, on one line */
  address: string
  items: InvoiceLine[]
  invoice: {
    /** `dd/mm/yyyy` */
    date: string
    number: string
    payment: { mode: string }[]
  }
  /** The person invoiced — for an organization, its owner */
  customer: { firstname: string, lastname: string, email: string }
  /** The organization invoiced — absent from the invoice of a customer */
  organization?: { name: string, number: string, vat: string }
}

/** An invoice (`client.invoice.list()`) */
export interface Invoice {
  uuid: string
  state: InvoiceState | (string & {})
  /** The total to pay, in euros */
  amount: number
  data: InvoiceData
  /** Epoch seconds */
  createdAt: number
  /** Epoch seconds */
  updatedAt: number
}

/** An invoice as accepted by every method expecting one: its uuid, or the model */
export type InvoiceRef = string | Invoice
