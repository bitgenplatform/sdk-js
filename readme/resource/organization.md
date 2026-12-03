# Organizations

An organization is what a customer, a wallet, an order or an API key belongs to. A signed-in person works in every organization they collaborate in and reads them all here; a client built on an API key knows only its own, the one its scope names ([Configuration](../configuration.md)).

BITGEN opens the organizations: this resource lists, reads, changes and closes them.

The organization a call acts on is **the one given**, not the scope of the client: pass it, or leave it out to act on the scope.

Examples use `client`, a `BitgenClient` configured with a login and a password ([Configuration](../configuration.md#session)).

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list(params?)` | The organizations of the caller | `Page<OrganizationListItem>` |
| `get(organization?)` | One organization — the scope when nothing is given | `Organization` |
| `update(organization, params)` | Changes it, or hands its ownership over | `void` |
| `close(organization)` | Closes it and revokes its API keys | `void` |
| `config(organization?)` | The configuration: what its customers may do and receive, its look | `OrganizationConfig` |
| `configure(settings, organization?)` | Changes it — merged key by key | `void` |

TypeScript types of this resource, exported by the package: `Organization`, `OrganizationListItem`, `UserOrganization`, `OrganizationRef`, `OrganizationFees`, `OrganizationOptions`, `OrganizationOwner`, `OrganizationHubBrief`, `OrganizationHubDetails`, `Fee`, `UpdateOrganizationParams`, `OrganizationListParams`, `OrganizationConfig`, `OrganizationConfigData`, `OrganizationConfigGlobal`, `OrganizationConfigInterface` — the constants `OrganizationMode`, `CustomerNotification` (also types).

Wherever an organization is expected, give its uuid or a model that carries one — an `Organization`, an item of `list()`, or one of the organizations of `client.account.get()`.

## List

```
client.organization.list(params?: OrganizationListParams): Promise<Page<OrganizationListItem>>
```

| Parameter | Type | Description |
|---|---|---|
| `offset` | `number` | Default 0 |
| `limit` | `number` | Default 10, up to 50 |
| `includeClosed` | `boolean` | Default `false`: the organizations that were closed are left out |

A signed-in person reads the organizations of the hubs they belong to and those they have an active link with — **an invitation awaiting an answer is not one of them**, and is read in `client.account.get()`. A client built on an API key reads the one of its scope.

```ts
const organizations = await client.organization.list({ limit: 50 })

console.log(organizations.count)             // 3
console.log(organizations.items[0].name)     // 'Ledgity'
```

An item of this list is an `OrganizationListItem`: the same fields as a single read, except that its `address` is **the text of the address** and its `hub` carries no date.

## Get

```
client.organization.get(organization?: OrganizationRef): Promise<Organization>
```

| Parameter | Type | Description |
|---|---|---|
| `organization` | `OrganizationRef` | Its uuid or a model — the scope of the client when left out |

```ts
const organization = await client.organization.get()

console.log(organization.name)               // 'Ledgity'
console.log(organization.owner?.login)       // 'owner@ledgity.com'
console.log(organization.address?.address)   // '470 Prom. des Anglais, 06200 Nice'
```

Returns an `Organization`:

| Field | Description |
|---|---|
| `uuid` | Identifier of the organization |
| `createdAt` | Epoch seconds |
| `state` | `ENABLED`, or `CLOSED` once it is closed |
| `address` | `{ uuid, address }`, or `null` |
| `hub` | The hub it belongs to, or `null` |
| `name` · `registrationNumber` · `vat` | How it is identified |
| `options` | `canMandate`, and whether an API key may act for it |
| `mode` | One of the values of `OrganizationMode` |
| `fees` | The historical fee grid — the plan of the organization is what bills today |
| `owner` | Who owns it: `{ uuid, login, firstname, lastname }`, or `null` |

## Update

```
client.organization.update(organization: OrganizationRef, params: UpdateOrganizationParams): Promise<void>
```

| Parameter | Type | Description |
|---|---|---|
| `name` · `registrationNumber` · `vat` | `string` | How it is identified |
| `mode` | `OrganizationMode` | How it is set up |
| `address` | `string` | Rewrites its address |
| `options` | `{ canMandate?, openApi? }` | Options BITGEN knows; whether an API key may act for the organization is BITGEN's to set |
| `hub` | `string` | Attaches it to that hub — which asks for the rights on it |
| `owner` | `string` | **Hands the ownership over** |

Everything is optional, and a field left out keeps its value. `owner` moves the ownership: whoever held it loses it, and the person named receives it — on the link they already had, or on a link opened for them. Giving the ownership to someone who held no role yet takes a seat in the plan of the organization, and `426` says the plan has none left.

`hub` attaches the organization to that hub: the person administers its membership, the hub is open (`410 hub_closed`) and the organization belongs to no other hub (`412 organization_already_hubbed`).

**A refused call may already have changed part of the organization**: the ownership moves first, then the address, then the hub, each written on its own. A `426` leaves the former owners without the ownership and nobody holding it; a refusal on `hub` leaves the new owner and the new address in place. Give `owner` and `hub` each in a call of their own, and read the organization again after a refusal.

```ts
await client.organization.update('ORGANIZATION_UUID', { name: 'Ledgity SAS', owner: 'OTHER_UUID' })
```

## Close

```
client.organization.close(organization: OrganizationRef): Promise<void>
```

Closes the organization, **revokes every API key it had** and detaches it from its hub. It is refused while a collaborator is still attached: take them off first ([Collaborators](collaborator.md#remove)).

```ts
await client.organization.close('ORGANIZATION_UUID')
```

## Config

```
client.organization.config(organization?: OrganizationRef): Promise<OrganizationConfig>
```

| Parameter | Type | Description |
|---|---|---|
| `organization` | `OrganizationRef` | Its uuid or a model — the scope of the client when left out |

What the customers of the organization may do on their own, the emails they receive, and the look of its interface. Any role of the organization reads it, a customer included; a client built on an API key gets a `TypeError` before any request.

```ts
import { CustomerNotification } from '@bitgen/sdk'

const config = await client.organization.config()

console.log(config.data.global?.user_can_actions)                                          // true
console.log(config.data.global?.users_notifications?.[CustomerNotification.BANK_CREDITED])   // false
console.log(config.data.interface?.color)                                                  // '#1A1145'
```

Returns an `OrganizationConfig`:

| Field | Description |
|---|---|
| `uuid` | The configuration |
| `state` | `CREATED` |
| `data.global.domain` | The domain of the interface of the organization, or `null` |
| `data.global.user_can_actions` | `true` lets the customers withdraw euros or crypto, buy, sell, stake, claim their rewards and unstake on their own. Anything else — left out, `false`, `null` — refuses them `403 user_actions_disabled`; an API key and the people of the organization are never refused. Reading it, the API also reads `1` and the texts `"1"`, `"true"`, `"on"`, `"yes"` — in any case, between spaces — as `true`, which a configuration written by another client may hold |
| `data.global.users_notifications` | The emails BITGEN sends to the customers, by `CustomerNotification` — **`true` sends one**; the API also reads `1` and the texts `"1"`, `"true"`, `"on"`, `"yes"` — in any case, between spaces — as `true`, which a configuration written by another client may hold |
| `data.global.apps_access` | Which BITGEN applications the organization shows — kept for the BITGEN interface |
| `data.interface` | The look of its interface: `logo` (a `data:` URI), `color` and `textColor` (`#RRGGBB`) — `null` when not set |

Any other key written by `configure()` is read as it was written. A branch left empty — `apps_access` or `users_notifications` with nothing in it — reads `[]`, the way the API writes an empty object; `configure()` takes it back as such.

A configuration never written reads every key empty: **the customers may not act on their own, and receive none of the eight emails**.

## Configure

```
client.organization.configure(settings: OrganizationConfigData, organization?: OrganizationRef): Promise<void>
```

| Parameter | Type | Description |
|---|---|---|
| `settings` | `OrganizationConfigData` | The keys to change, as `config()` reads them under `data` |
| `organization` | `OrganizationRef` | Its uuid or a model — the scope of the client when left out |

**What is sent is merged into the configuration, key by key**: a key left out keeps its value, a key sent replaces it. The owner and the administrators of the organization, or of its hub, change it, on an active organization — **it applies to the customers at once**. So that nothing is wiped out by mistake, the SDK refuses before any request settings that are not an object, a `global`, `interface`, `users_notifications` or `apps_access` that is not an object, a switch neither boolean nor `null`, and a `domain`, `logo`, `color` or `textColor` neither a string nor `null` — an empty `[]` counts as an empty object, as the API answers one.

```ts
import { CustomerNotification } from '@bitgen/sdk'

await client.organization.configure({
  global: { user_can_actions: true, users_notifications: { [CustomerNotification.BANK_CREDITED]: true } },
  interface: { color: '#1A1145' },
})
```

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | Code | Meaning |
|---|---|---|
| `400` | `invalid_organization_mode` | `mode` is not one of the values of `OrganizationMode` |
| `403` | `hub_not_addressable_by_api` | A hub is given, and an API key never reaches one |
| `403` | `missing_scope` | No organization was given, and the client carries no scope |
| `403` | `identity_not_verified` | The identity file of the person is not validated, and this organization asks for it |
| `403` | `forbidden_permission` | `configure`: the role of the person does not change the configuration |
| `404` | `unknown_organization` | No such organization |
| `404` | `unknown_hub` | No such hub |
| `404` | `unknown_user` | The owner named has no account |
| `410` | `organization_closed` | The organization is closed, or not active |
| `410` | `hub_closed` | The hub named is closed |
| `412` | `organization_already_hubbed` | The organization already belongs to another hub |
| `422` | `invalid_include_closed` | `includeClosed` is neither `true` nor `false` |
| `424` | `organization_has_collaborations` | Collaborators are still attached to the organization |
| `426` | `subscription_required` | The organization has no active subscription |
| `426` | `quota_feature_missing` | Its plan carries no seat quota |
| `426` | `users_quota_exceeded` | Its plan has no seat left |

## Related

- [Collaborators](collaborator.md) — the people of an organization and their roles
- [Your account](account.md) — the organizations of the signed-in person, invitations included
- [API keys](apikeys.md) — the keys of an organization
- [Hubs](hub.md) — the hubs an organization belongs to, their members and their subscription
- [Errors](../errors.md)
