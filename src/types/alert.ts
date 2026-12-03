export type { AlertState, AlertSeverity, AlertType } from '../constants.js'
import type { AlertSeverity, AlertState, AlertType } from '../constants.js'
import type { PageParams, UserRef } from './index.js'
import type { TransactionAlert } from './transaction.js'

/** A compliance alert of the organization (`client.alert.list()`): the alert of a transaction, and a risk profile */
export interface Alert extends TransactionAlert {
  /** The risk profile of the customer in the organization, `null` when none was computed */
  risk_profile: Record<string, unknown> | null
}

/** The filters of `client.alert.list()` */
export interface AlertListParams extends PageParams {
  /** `OPEN` answers every active alert — `OPEN`, `DECLARATED` and `CONFIRMED` */
  status?: AlertState
  severity?: AlertSeverity
  type?: AlertType
  /** Only the alerts of this customer */
  user?: UserRef
}

/** What a compliance officer reads before acting on an alert (`client.alert.inspect()`) */
export interface AlertInspection {
  alert: TransactionAlert
  /** The customer, as the API gives them, with three figures of their own */
  user: Record<string, unknown> & {
    identity_state: string | null
    /** Days since the account was created */
    age: number | null
    risk_profile: Record<string, unknown> | null
  }
  context: {
    /** The events journaled for the customer in the organization */
    events_count: number
    /** The alerts of the customer in the organization, this one included */
    related_alerts_count: number
    /** An ISO 8601 date — not epoch seconds — or `null` */
    last_event_at: string | null
  }
}

/** An alert as accepted by every method expecting one: its uuid, or the model */
export type AlertRef = string | Alert | TransactionAlert
