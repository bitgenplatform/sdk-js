export type { ApikeyState, ApikeyDuration } from '../constants.js'
import type { ApikeyState } from '../constants.js'

export interface Apikey {
  uuid: string
  state: ApikeyState
  name: string
  permissions: string[]
  expireAt: number
  createdAt: number
  organization: {
    uuid: string
    state: string
    name: string
    hub: { uuid: string, state: string, name: string, options: Record<string, unknown> } | null
    owner: { uuid: string, login: string, firstname: string, lastname: string | null } | null
  }
}

/** One call made with the key (`GET …/apikeys/{apikey}/logs`) */
export interface ApikeyLog {
  date: number
  /** `"GET /custody/…"` */
  path: string
  /** JSON of the inputs, PII masked */
  payload: string
  status: number
  error: string | null
}

/** A key just created (`client.apikeys.create()`) — the only time the API gives its secret */
export interface CreatedApikey {
  /** The secret of the key, to keep at once: the API stores only its hashes and never gives it again */
  apiKey: string
  name: string
}

export interface ApikeyListParams {
  offset?: number
  limit?: number
  includeRevoked?: boolean
}
