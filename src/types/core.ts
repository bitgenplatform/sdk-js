import type { AssetInput, AssetRef } from './index.js'

export type { CoreType, CoreState } from '../constants.js'
import type { CoreType, CoreState } from '../constants.js'

/** One field of a connector's configuration schema — secrets live in the organization's configuration, never here */
export interface CoreConfigField {
  name: string
  label: Record<string, string>
  data: { type: string, value: unknown }
}

/** Platform connector: bank (`RAMP`), exchange (`TRADING`), custodian (`CUSTODY`), staking provider… */
export interface Core {
  uuid: string
  state: CoreState
  /** Connector identifier; for a `STAKING` core: `<provider>_<iso>` (`bitgen_eth`, `figment_sol`) */
  name: string
  label: string
  type: CoreType
  /** Derived from the `name` suffix — null outside `STAKING` */
  asset: AssetRef | null
  config: CoreConfigField[]
}

/** One field of the configuration of an organization — a `password` field is read as `***` */
export interface CoreSettingField {
  name: string
  data: { type: string, value: unknown }
}

/** The connector an organization uses for one type, and its configuration */
export interface CoreSetting {
  enabled: boolean
  /** The `name` of a connector of the catalogue — `null` for `STAKING`, which takes its providers by asset */
  provider: string | null
  config: CoreSettingField[]
}

/** The configuration of an organization, type by type — the types it never configured are absent */
export type CoreSettings = Partial<Record<CoreType, CoreSetting>>

/** What `client.core.configure()` sends for one type: `enabled: false` takes the type off */
export interface CoreSettingInput {
  enabled: boolean
  /** Required when enabled — `null` for `STAKING`, whose providers go by asset */
  provider?: string | null
  /** Every field of the connector, by `name` — `***` keeps a secret as it is, as long as the provider stays; `[]` for `STAKING` */
  config?: CoreSettingField[]
}

/** The types to change — the ones left out are kept as they are */
export type CoreSettingsInput = Partial<Record<CoreType, CoreSettingInput>>

/** All optional, combinable — the list is not paginated */
export interface CoreListParams {
  type?: CoreType
  /** Only the cores attached to this asset (the `STAKING` ones): uuid or ISO code, or an `Asset` / `AssetRef` model (its uuid is sent) */
  asset?: AssetInput
  state?: CoreState
}
