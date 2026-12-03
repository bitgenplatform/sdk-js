import type { AssetInput, OrganizationHub, OrganizationSummary, UserRef, UserSummary } from './index.js'

export type { TransactionState, TransactionSource, TransactionDirection } from '../constants.js'
import type { TransactionState, TransactionSource, TransactionDirection } from '../constants.js'

/** Compliance alert attached to a transaction */
export interface TransactionAlert {
  uuid: string
  state: 'OPEN' | 'RESOLVED' | 'DISMISSED' | 'DECLARATED' | 'CONFIRMED'
  severity: 'SUCCESS' | 'WARNING' | 'CRITICAL'
  type: 'KYT' | 'KYC_EXPIRE' | 'SUSPICIOUS_ACTIVITY' | 'AML' | 'SANCTIONS'
  description: string
  confidence: number
  recommendation: string | null
  factors: unknown
  sources: Record<string, unknown>
  history: unknown
  incidentKey: string | null
  createdAt: number
  updatedAt: number
  user: unknown
  assignee: unknown
  organization: unknown
}

/** Unified journal of fiat and crypto movements — created internally, never through REST */
export interface Transaction {
  uuid: string
  state: TransactionState
  source: TransactionSource
  direction: TransactionDirection
  asset: string
  amount: number
  eurValue: number | null
  reference: string | null
  credited: boolean
  /** Internal leg (staking, sale), not a customer operation */
  silent: boolean
  data: Record<string, unknown>
  createdAt: number
  updatedAt: number
  /** The customer */
  owner: UserSummary | null
  /** The compliance officer assigned while the transaction is on hold */
  assignee: UserSummary | null
  organization: (OrganizationSummary & { hub: OrganizationHub | null }) | null
  alert: TransactionAlert | null
}

export interface TransactionListParams {
  /** Customer uuid (unknown → `404 unknown_user`) */
  user?: UserRef
  /** One state (anything else → `400 invalid_transaction_state`) */
  status?: TransactionState
  source?: TransactionSource
  direction?: TransactionDirection
  /** Only this asset: ISO code, uuid, or an `Asset` / `AssetRef` model */
  asset?: AssetInput
  offset?: number
  /** Max 100 on this list */
  limit?: number
}

/** Where a seized bank deposit goes: the account of the authority that ordered the seizure */
export interface BankSeizure {
  iban: string
  /** Who holds that account */
  beneficiary: string
  /** The reference the authority gave */
  reference: string
  bic?: string
  /** The name of the bank */
  bank?: string
}

/** Where a seized crypto deposit goes: an address the API checks for the asset of the transaction */
export interface CustodySeizure {
  address: string
  /** The tag or memo some networks ask for */
  tag?: string
}

/** The destination of `client.transaction.seize()`: a bank account for a bank transaction, an address for a crypto deposit */
export type TransactionSeizure = BankSeizure | CustodySeizure

/**
 * The account a failed bank deposit is refunded to — **it replaces the bank details of the customer**. Leave it out to
 * refund the account on file.
 */
export interface TransactionRefund {
  iban?: string
  bic?: string
  /** The name of the bank */
  bank?: string
}

