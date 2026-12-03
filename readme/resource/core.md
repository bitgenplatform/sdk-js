# Connectors

A connector — a *core* — is a service the BITGEN platform is plugged into: a bank (`CoreType.RAMP`), an exchange (`CoreType.TRADING`), a custodian (`CoreType.CUSTODY`), a staking provider (`CoreType.STAKING`), an identity verification service (`CoreType.IDENTITY`) or an anti-money-laundering service (`CoreType.AML`). `client.core` reads this catalogue: which connectors exist, their state, and — for staking providers — the asset and the offer they carry ([Staking](staking.md)). It also reads which connectors an organization uses and their configuration, and changes them.

Examples use `client`, a `BitgenClient` configured with a login and a password ([Configuration](../configuration.md#session)): changing a configuration needs a session, the other methods take an API key too.

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list(params?)` | Lists the connectors of the platform, optionally filtered by type, asset and state | `Page<Core>` |
| `get(core)` | Reads one connector | `Core` |
| `config(organization?)` | Reads the connectors an organization uses, and their configuration | `CoreSettings` |
| `configure(settings, organization?)` | Changes them | `void` |

TypeScript types of this resource, exported by the package: `CoreConfigField`, `Core`, `CoreListParams`, `CoreSetting`, `CoreSettingField`, `CoreSettings`, `CoreSettingInput`, `CoreSettingsInput` — the constants `CoreType`, `CoreState` (also types) — plus the shared `CoreRef`, `AssetRef`, `AssetInput`, `OrganizationRef`, `Page`.

The catalogue is managed by BITGEN. The organization a configuration belongs to is the one given — the scope of the client when none is: a signed-in user reads and changes the organizations where their role carries the right to, an API key reads its own only.

## List

```
client.core.list(params?: CoreListParams): Promise<Page<Core>>
```

Not paginated: `count` is everything that matches. All the filters are optional and combine.

| Parameter | Type | Description |
|---|---|---|
| `params.type` | `CoreType` | `CoreType.IDENTITY`, `AML`, `TRADING`, `CUSTODY`, `STAKING` or `RAMP` — anything else → `424 unknown_core_type` |
| `params.asset` | `AssetInput` | Only the connectors attached to this asset (the `CoreType.STAKING` ones), by uuid or ISO code (`Asset.ETH`) or by model ([Assets](../concepts.md#assets)) — unknown → `404 unknown_asset` |
| `params.state` | `CoreState` | `CoreState.ENABLED` or `CoreState.DISABLED` — anything else → `400 invalid_core_status` |

```ts
import { Asset, CoreState, CoreType } from '@bitgen/sdk'

const banks = await client.core.list({ type: CoreType.RAMP })
const exchanges = await client.core.list({ type: CoreType.TRADING })
const custodians = await client.core.list({ type: CoreType.CUSTODY })
const providers = await client.core.list({ type: CoreType.STAKING, asset: Asset.ETH })   // the staking providers of ETH

for (const provider of providers.items) {
  console.log(provider.name, provider.asset?.iso, provider.state === CoreState.ENABLED)   // 'bitgen_eth' 'ETH' true
}
```

Returns the matching `Core` connectors ([get](#get)).

## Get

```
client.core.get(core: string | Core): Promise<Core>
```

`core` is the uuid of the connector, or a `Core` of `list()`.

```ts
const core = await client.core.get('CORE_UUID')

for (const field of core.config) {
  console.log(field.name, field.data.value)   // 'min_deposit' …
}
```

Returns a `Core`:

| Field | Description |
|---|---|
| `uuid` | The connector |
| `state` | `CoreState.ENABLED` or `CoreState.DISABLED` |
| `name` | The identifier of the connector — for a `CoreType.STAKING` connector, `<provider>_<iso>` (`figment_sol`, `bitgen_eth`) |
| `label` | Display name |
| `type` | `CoreType.IDENTITY`, `AML`, `TRADING`, `CUSTODY`, `STAKING` or `RAMP` |
| `asset` | `AssetRef`: `{ uuid, iso, label }` for a `CoreType.STAKING` connector (derived from its `name`), `null` for the other types |
| `config` | The configuration schema of the connector, a list of `CoreConfigField`: `name` (key), `label` (display names `{ fr, en }`), `data.type` (`string`, `int`, `bool`, `password` or `webhook`), `data.value` (the value — empty for secrets). The secrets of your organization's configuration never appear here. |

An unknown uuid answers `404 unknown_core`.

## Config

```
client.core.config(organization?: OrganizationRef): Promise<CoreSettings>
```

The connectors an organization uses, by type: a `CoreSetting` per type it configured — `enabled`, `provider` (the `name` of a connector of the catalogue, `null` for `CoreType.STAKING`, whose providers go by asset) and `config`, the fields of the connector with the values of the organization. **The `password` fields are read as `***`**, never in clear. An organization that never configured anything answers `{}`.

```ts
import { CoreType } from '@bitgen/sdk'

const settings = await client.core.config()
const custody = settings[CoreType.CUSTODY]

console.log(custody?.provider)                       // 'fireblocks'
for (const field of custody?.config ?? []) {
  console.log(field.name, field.data.type)            // 'apiKey' 'password' …
}
```

A field of type `webhook` carries the address where the provider sends its notifications: the one to give the provider.

## Configure

```
client.core.configure(settings: CoreSettingsInput, organization?: OrganizationRef): Promise<void>
```

Changes the connectors of an organization, **type by type: the types left out are kept as they are**, and `enabled: false` takes a type off. An enabled type names its `provider` — a connector of the catalogue of this type — and sends **every field** of that connector by `name`, no more, no less (`400 invalid_core_config_schema`); `CoreType.STAKING` takes `{ enabled: true, provider: null, config: [] }` — its providers go by asset. The simplest way is to read the configuration, change what has to change, and send it back:

```ts
import { CoreType } from '@bitgen/sdk'

const settings = await client.core.config()
const aml = settings[CoreType.AML]

if (aml) {
  const config = aml.config.map((field) => (field.name === 'threshold' ? { ...field, data: { ...field.data, value: 70 } } : field))
  await client.core.configure({ [CoreType.AML]: { enabled: true, provider: aml.provider ?? '', config } })
}
```

How the secrets travel:

- a `password` field sent back as `***` **keeps the secret** in place — as long as the provider stays the same: a new provider needs its secrets in full;
- an empty value erases the secret;
- the values of the `password` fields sent — 8 characters or more — never appear in a `BitgenError`, even when the answer echoes the request — as sent, or escaped by a JSON encoder, once or more;
- a field is a secret by the `type` it is written with: send each field back with the `data.type` `config()` gave it — a secret written under another type is stored, and read back, in clear.

A `webhook` field is written by BITGEN, whatever is sent. **Changing a provider takes effect at once** — every call of the organization goes through the new one — and emails a DORA report of the change to the owner of the organization.

Needs a session: a client built on an API key is refused before any request.

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `invalid_core_status` | `state` is neither `CoreState.ENABLED` nor `CoreState.DISABLED` |
| `404` | `unknown_asset` | `list`: unknown `asset` |
| `400` | `invalid_core_payload` | `configure`: a type without `enabled`, or enabled without `provider` and `config` |
| `400` | `invalid_core_config_schema` | `configure`: the fields sent are not exactly those of the connector |
| `403` | `forbidden_permission` | `config`, `configure`: the caller does not hold the right this call needs in this organization |
| `403` | `identity_not_verified` | `config`, `configure`: the identity file of the caller is not validated, and this organization asks for it |
| `404` | `unknown_core` | `get`: unknown connector — `configure`: a `provider` that is not an enabled connector of this type |
| `404` | `unknown_organization` | `config`, `configure`: no such organization |
| `410` | `organization_closed` | `config`, `configure`, with a session: the organization is closed |
| `424` | `unknown_core_type` | `type` — or a type of `configure` — is not one of the connector types |

## Related

- [Staking](staking.md) — `client.staking.providers` is `list` filtered on `CoreType.STAKING`; a `StakingPosition` carries its provider as a `CoreRef`
- [Assets](../concepts.md#assets) — uuid or ISO code, case
- [Extensions](extension.md) — the other half of what an organization installs
