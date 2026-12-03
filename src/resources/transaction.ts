import type { HttpClient } from '../http.js'
import type { Page, Transaction, TransactionListParams, TransactionRefund, TransactionSeizure } from '../types/index.js'
import { assetFilter, idOf, pathSegment, resolveUuid } from '../utils.js'

/**
 * `/transaction` — permissions `transaction.read`, `transaction.admin`. Unified journal of fiat and crypto movements:
 * read with a key or a session; decided by the compliance of the organization, with a session — with real effects.
 */
export class TransactionResource {
  constructor(private readonly http: HttpClient) {}

  /** Transactions of the organization, optionally filtered — `limit` up to 100 on this route */
  async list(params: TransactionListParams = {}): Promise<Page<Transaction>> {
    const { user } = params
    // spread first: the query keeps the order of the params, `user` and `asset` are replaced in place (absent or null = no filter)
    return await this.http.get('/transaction', { ...params, user: user === undefined || user === null ? undefined : resolveUuid(user), asset: assetFilter(params.asset) })
  }

  /** One transaction by uuid, by reference, or by model */
  async get(transaction: string | Transaction): Promise<Transaction> {
    return await this.http.get(`/transaction/${pathSegment(idOf(transaction, 'transaction'), 'transaction')}`)
  }

  /**
   * Clears a transaction `PENDING` or `FROZEN`: the funds move — a deposit is credited, a withdrawal leaves
   * (`TRANSFERING`) — and the open alert of the transaction is closed
   */
  async validate(transaction: string | Transaction): Promise<void> {
    await this.decide('validate', transaction)
  }

  /** Ends a withdrawal `TRANSFERING`: `COMPLETED` */
  async complete(transaction: string | Transaction): Promise<void> {
    await this.decide('complete', transaction)
  }

  /** Holds a transaction `PENDING`: `FROZEN` — the compliance administrators of the organization are emailed */
  async freeze(transaction: string | Transaction): Promise<void> {
    await this.decide('freeze', transaction)
  }

  /**
   * Fails a transaction `PENDING` or `FROZEN`: `FAILED`, and the customer is refunded. For a bank deposit, `refund`
   * **replaces the bank details of the customer** before the refund is sent there
   */
  async fail(transaction: string | Transaction, refund?: TransactionRefund): Promise<void> {
    await this.decide('fail', transaction, refund === undefined || refund === null ? {} : texts(given(refund, REFUND, 'refund'), REFUND, [], 'refund'))
  }

  /**
   * Seizes a transaction `FROZEN`: `SEIZED`, the funds go to the destination given — a bank account
   * (`{ iban, beneficiary, reference }`) for a bank transaction, an address for a crypto deposit
   */
  async seize(transaction: string | Transaction, destination: TransactionSeizure): Promise<void> {
    await this.decide('seize', transaction, seizure(destination))
  }

  /** Hands a transaction `PENDING` or `FROZEN` to a compliance administrator of the hierarchy — or the owner — who is emailed */
  async escalate(transaction: string | Transaction): Promise<void> {
    await this.decide('escalate', transaction)
  }

  /** Asks the hierarchy — compliance administrator, administrator, or the owner — for its opinion, by email */
  async request(transaction: string | Transaction): Promise<void> {
    await this.decide('request', transaction)
  }

  private async decide(action: string, transaction: string | Transaction, body: Record<string, string> = {}): Promise<void> {
    this.http.requireSession(`client.transaction.${action}()`)
    await this.http.patch(`/transaction/${pathSegment(idOf(transaction, 'transaction'), 'transaction')}`, { ...body, action })
  }
}

const REFUND = ['iban', 'bic', 'bank']
const BANK = ['iban', 'beneficiary', 'reference', 'bic', 'bank']
const ADDRESS = ['address', 'tag']
const BOTH = 'a seizure goes to a bank account (iban, beneficiary, reference) or to an address, never both'

/** A destination of a seizure: a bank account or an address, never both — a field of the one excludes the other */
function seizure(destination: TransactionSeizure): Record<string, string> {
  if (typeof destination !== 'object' || destination === null || Array.isArray(destination)) {
    throw new TypeError('destination must be { iban, beneficiary, reference } or { address }')
  }
  const fields = given(destination, [...BANK, ...ADDRESS], 'destination')
  const bank = BANK.some((key) => key in fields)
  if (bank === ADDRESS.some((key) => key in fields)) {
    throw new TypeError(BOTH)
  }
  return bank
    ? texts(fields, ['bic', 'bank'], ['iban', 'beneficiary', 'reference'], 'destination')
    : texts(fields, ['tag'], ['address'], 'destination')
}

/** The fields given — those left `undefined` or `null` dropped, as absent —, each one known: no other is sent */
function given(value: object, known: string[], name: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(`${name} must be an object`)
  }
  const fields = Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined && field !== null))
  const unknown = Object.keys(fields).find((key) => !known.includes(key))
  if (unknown !== undefined) {
    throw new TypeError(`${name} takes ${known.join(', ')}: not ${unknown}`)
  }
  return fields
}

/** The fields given are strings — the required ones not empty */
function texts(fields: Record<string, unknown>, optional: string[], required: string[], name: string): Record<string, string> {
  for (const key of required) {
    const text = fields[key]
    if (typeof text !== 'string' || text.trim() === '') {
      throw new TypeError(`${name}.${key} must be a non-empty string`)
    }
  }
  for (const key of optional) {
    if (fields[key] !== undefined && typeof fields[key] !== 'string') {
      throw new TypeError(`${name}.${key} must be a string`)
    }
  }
  return fields as Record<string, string>
}
