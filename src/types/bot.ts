export type { BotState, BotApplicationState, ExtensionState, ExtensionCategory } from '../constants.js'
import type { BotState, BotApplicationState, ExtensionState, ExtensionCategory } from '../constants.js'

/** The extension a module runs — `label` is the display name by language (`{ fr, en }`) */
export interface BotExtension {
  uuid: string
  state: ExtensionState
  /** Technical name, e.g. `auto-trading` */
  name: string
  category: ExtensionCategory
  label: Record<string, string>
}

/** A module the bot serves: an installed application of the organization and the extension it runs */
export interface BotApplication {
  uuid: string
  /** When the module was installed (epoch seconds) */
  createdAt: number
  state: BotApplicationState
  extension: BotExtension
}

/**
 * A technical customer the organization runs for its own account: an account like any other, flagged `bot`,
 * left out of the assets under management and of the customer count, absent from the customers and from the
 * journal of transactions, and unable to sign in.
 *
 * `bot.list` and `bot.get` answer the identity of the bot and its modules, and nothing more — the details of
 * the account behind it (contact details, identity file, settings) are read through `client.customer`.
 */
export interface Bot {
  uuid: string
  createdAt: number
  state: BotState
  /** `false` once the bot is closed */
  isAvailable: boolean
  /** `bot_<id>@<uuid of the organization>` — rewritten when the bot is closed */
  login: string
  /** The modules this bot serves, empty when it serves none */
  applications: BotApplication[]
}

export interface BotListParams {
  offset?: number
  limit?: number
  /** Also returns the closed bots — default `false` */
  includeClosed?: boolean
}
