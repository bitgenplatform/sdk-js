export type { ApplicationEnding, ApplicationState } from '../constants.js'
import type { ApplicationEnding, ApplicationState, ExtensionCategory, ExtensionState } from '../constants.js'

/** What an extension costs: a setup fee once, then an amount per cycle — per organization, or per user of its plan */
export interface ExtensionPrice {
  /** Charged once, at the request */
  setup: number
  /** Charged every `cycle` */
  amount: number
  /** `monthly`, `yearly`… — `free` for an extension that costs nothing */
  cycle: string
  /** `organization`, or `user`: the amount is then multiplied by the user quota of the plan */
  by: string
}

/** How the BITGEN interface shows an extension */
export interface ExtensionConfig {
  version: string
  url: string
  /** The page of the BITGEN interface the extension opens */
  access: string
  /** A `data:` URI */
  logo: string
  /** A `data:` URI */
  banner: string
}

/** An extension of the BITGEN store — the disabled ones are listed too */
export interface Extension {
  uuid: string
  state: ExtensionState | (string & {})
  /** Technical name, e.g. `auto-trading` */
  name: string
  category: ExtensionCategory | (string & {})
  /** `{ fr, en }` */
  label: Record<string, string>
  /** `{ fr, en }` */
  description: Record<string, string>
  config: ExtensionConfig
  price: ExtensionPrice
}

/** The extension an installed application runs — the catalogue (`client.extension.list()`) names it */
export interface ApplicationExtension {
  uuid: string
  state: ExtensionState | (string & {})
}

/** The bot that runs an installed application on behalf of the organization — read in full with `client.bot` */
export interface ApplicationBot {
  uuid: string
  state: string
  login: string
}

/** An extension installed by an organization */
export interface Application {
  uuid: string
  /** Epoch seconds */
  createdAt: number
  state: ApplicationState | (string & {})
  extension: ApplicationExtension
  bot: ApplicationBot | null
  /** The end of the period paid — epoch seconds, `null` when nothing recurs */
  nextPaymentAt: number | null
  /** A pause or a cancellation asked for and not applied yet */
  ending: ApplicationEnding | (string & {}) | null
  /** When it applies — epoch seconds */
  endingAt: number | null
}

/** A pause or a cancellation scheduled at the end of the period paid */
export interface ScheduledEnding {
  ending: ApplicationEnding | (string & {})
  /** Epoch seconds */
  endingAt: number
}

/** An installed application as accepted by every method expecting one: its uuid, or the model */
export type ApplicationRef = string | Application

/** An extension as accepted by every method expecting one: its uuid, or the model */
export type ExtensionRef = string | Extension
