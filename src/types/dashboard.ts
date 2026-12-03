export type { DashboardAction } from '../constants.js'
import type { DashboardAction } from '../constants.js'
import type { History } from './index.js'
import type { TransactionAlert } from './transaction.js'

/** The share of one asset in what a dashboard counts — the euro is an asset of its own */
export interface DashboardShare {
  /** The name of the asset, `Euro` for the EUR accounts */
  label: string
  /** Percent; the shares of a dashboard add up to exactly 100 */
  value: number
}

/** One of the latest operations of the customers of an organization */
export interface DashboardOperation {
  /** The customer who made it, `''` when unknown */
  name: string
  action: DashboardAction | (string & {})
  /** ISO code, `EUR` for a euro movement */
  asset: string
  /** In the asset of the line */
  amount: number
  /** Its value in euros, `null` when no price is known */
  value: number | null
  /** Epoch seconds */
  date: number
}

/** The dashboard of an organization — of the customers the caller sees in it */
export interface OrganizationDashboard {
  /** When the figures were computed, epoch seconds */
  at: number
  /** Assets under management in euros, and their variation since the first of the month in percent */
  aum: { total: number, month: number }
  /** Customers, and those created this month */
  clients: { active: number, new: number }
  /** Performance over 30 days in percent, and the one of the crypto market */
  performance: { value: number, market: number }
  /** Staking revenues in euros, and the average yield in percent */
  staking: { revenues: number, apy: number }
  /** The value under management over time, in euros */
  capital: History
  assets: DashboardShare[]
  /** The active compliance alerts: how many, and the three latest */
  alerts: { count: number, items: TransactionAlert[] }
  /** The four latest operations, newest first */
  transactions: DashboardOperation[]
}

/** The dashboard of one customer */
export interface CustomerDashboard {
  /** Balances in euros: the EUR account, the crypto wallets, staking — capital and revenues */
  accounts: { euro: number, crypto: number, staking: number }
  /** The value of the accounts over time, in euros */
  capital: History
  assets: DashboardShare[]
}
