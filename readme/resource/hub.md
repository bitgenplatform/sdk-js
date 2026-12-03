# Hubs

A hub gathers organizations — a network of firms, a group and its subsidiaries — under people who run them together. Its members hold a role in it, `HubRole.ADMIN` or `HubRole.OWNER`. **An administrator of a hub holds every right in each organization of the hub**, those that move funds and those of the compliance included, and an organization of a hub runs on the **subscription of the hub**, not on its own.

`client.hub` reads the hubs of the person signed in, renames one, manages its members, lists its organizations, takes one out, and reads its subscription. **Every method needs a session**: a client built on an API key gets a `TypeError` before any request. The administrators of a hub — its owner included — read it, rename it, read its members, list and detach its organizations and read its subscription; adding a member, changing their roles and removing them are kept for the **owner** of the hub, and naming another owner for BITGEN. Opening and closing a hub is kept for BITGEN, and an organization joins a hub through [`client.organization.update()`](organization.md#update), which asks for the rights on the organization and on the hub.

Examples use `client`, a `BitgenClient` configured with a login and a password ([Configuration](../configuration.md#session)).

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list(params?)` | The hubs the person is a member of | `Page<OrganizationHubBrief>` |
| `get(hub)` | One hub | `OrganizationHubBrief` |
| `update(hub, name)` | Renames it | `void` |
| `members(hub, params?)` | Its members | `Page<HubMember>` |
| `member(hub, membership)` | One member | `HubMember` |
| `addMember(hub, member, roles)` | Adds a member — the owner of the hub | `Created` |
| `updateMember(hub, membership, roles)` | Replaces their roles — the owner of the hub | `void` |
| `removeMember(hub, membership)` | Removes them — the owner of the hub | `void` |
| `organizations(hub, params?)` | Its organizations | `Page<HubOrganization>` |
| `detach(hub, organization)` | Takes an organization out of the hub | `void` |
| `subscription(hub)` | Its plan and its subscription | `HubSubscription` |

TypeScript types used by this resource, exported by the package: `OrganizationHubBrief`, `HubRef`, `HubListParams`, `HubMember`, `HubMemberPerson`, `HubMemberAccount`, `HubMemberRef`, `HubOrganization`, `HubSubscription`, `HubFeature`, `HubEnrollment`, `Created`, `Page`, `PageParams` — the constants `HubRole`, `HubState` (also types).

Wherever a hub is expected, give its uuid or a hub `list()` or `get()` answered; wherever a membership is, its uuid or a `HubMember`.

## List

```
client.hub.list(params?: HubListParams): Promise<Page<OrganizationHubBrief>>
```

| Parameter | Type | Description |
|---|---|---|
| `offset` | `number` | Default 0 |
| `limit` | `number` | Default 10, up to 50 |
| `includeClosed` | `boolean` | Default `false`: the hubs BITGEN closed are left out |

The hubs the person is a member of, whatever their role in it. The scope of the client plays no part.

```ts
const hubs = await client.hub.list()

console.log(hubs.items[0]?.name)    // 'ACME Group'
```

## Get

```
client.hub.get(hub: HubRef): Promise<OrganizationHubBrief>
```

```ts
const hub = await client.hub.get('HUB_UUID')

console.log(hub.state)              // 'ENABLED'
```

Returns an `OrganizationHubBrief`, the hub as [`search`](search.md) answers it too:

| Field | Description |
|---|---|
| `uuid` | The hub |
| `state` | `ENABLED`, or `CLOSED` once BITGEN closed it — `HubState` |
| `name` | Its name |
| `options` | Always empty: no option of a hub is open to an integration |

A person who does not administer the hub is refused with `403 forbidden_role`. A closed hub is still read.

## Update

```
client.hub.update(hub: HubRef, name: string): Promise<void>
```

`name` is the new name: a `string` of 1 to 255 characters, anything else refused before any request. Only the name is sent. A closed hub answers `410 hub_closed`.

```ts
await client.hub.update('HUB_UUID', 'ACME Holding')
```

## Members

```
client.hub.members(hub: HubRef, params?: PageParams): Promise<Page<HubMember>>
```

| Parameter | Type | Description |
|---|---|---|
| `offset` | `number` | Default 0 |
| `limit` | `number` | Default 10, up to 50 |

The members of the hub still in it, with their roles — the members removed are left out. Each is a `HubMember`: the membership (`uuid`, `createdAt`, `state`), the person (`member`: `uuid`, `state`, `login` — their email —, `account` with their names, tax number, phone and postal address, and `bot`), the `hub` and the `roles`.

```ts
const { items } = await client.hub.members('HUB_UUID')

for (const membership of items) {
  console.log(membership.member.login, membership.roles)   // 'marie@acme.fr' ['ROLE_HUB_OWNER']
}
```

## Member

```
client.hub.member(hub: HubRef, membership: HubMemberRef): Promise<HubMember>
```

One membership — a removed one included, `REVOKED`.

```ts
const membership = await client.hub.member('HUB_UUID', 'MEMBERSHIP_UUID')

console.log(membership.member.account.firstname)   // 'Marie'
```

## AddMember

```
client.hub.addMember(hub: HubRef, member: UserRef, roles: HubRole[]): Promise<Created>
```

`member` is the person: their uuid, their email, or a model that carries their uuid.

| Parameter | Type | Description |
|---|---|---|
| `roles` | `HubRole[]` | `HubRole` values — `HubRole.ADMIN`; each is sent once, anything else is refused before any request |

Made by the owner of the hub. **The person becomes an administrator of every organization of the hub at once.** A person removed earlier gets their membership back. Naming an owner is kept for BITGEN (`403 hub_owner_requires_super`). The person must be active (`412 member_not_enabled`) and their identity file must not be blocked (`412 member_identity_blocked`); a member already answers `409 membership_exists`. Each person counts in the user quota of the plan of the hub: `426 subscription_required`, `426 users_quota_exceeded`.

```ts
import { HubRole } from '@bitgen/sdk'

const created = await client.hub.addMember('HUB_UUID', 'paul@acme.fr', [HubRole.ADMIN])

console.log(created.uuid)           // 'MEMBERSHIP_UUID'
```

## UpdateMember

```
client.hub.updateMember(hub: HubRef, membership: HubMemberRef, roles: HubRole[]): Promise<void>
```

| Parameter | Type | Description |
|---|---|---|
| `roles` | `HubRole[]` | `HubRole` values — `HubRole.ADMIN`; each is sent once, anything else is refused before any request |

Made by the owner of the hub. **The roles sent replace the roles held.** Giving `HubRole.OWNER` is kept for BITGEN, and the last owner of a hub keeps it (`409 cannot_remove_last_hub_owner`).

```ts
import { HubRole } from '@bitgen/sdk'

await client.hub.updateMember('HUB_UUID', 'MEMBERSHIP_UUID', [HubRole.ADMIN])
```

## RemoveMember

```
client.hub.removeMember(hub: HubRef, membership: HubMemberRef): Promise<void>
```

Made by the owner of the hub. The member loses their rights on the organizations of the hub at once; the last owner stays (`409 cannot_remove_last_hub_owner`).

```ts
await client.hub.removeMember('HUB_UUID', 'MEMBERSHIP_UUID')
```

## Organizations

```
client.hub.organizations(hub: HubRef, params?: HubListParams): Promise<Page<HubOrganization>>
```

| Parameter | Type | Description |
|---|---|---|
| `offset` | `number` | Default 0 |
| `limit` | `number` | Default 10, up to 50 |
| `includeClosed` | `boolean` | Default `false`: the organizations closed are left out |

Each is a `HubOrganization`: `uuid`, `createdAt`, `state`, `name`, and `owner` — `uuid`, `login`, `firstname`, `lastname` — or `null`.

```ts
const organizations = await client.hub.organizations('HUB_UUID')

console.log(organizations.items[0]?.name)   // 'ACME'
```

## Detach

```
client.hub.detach(hub: HubRef, organization: OrganizationRef | HubOrganization): Promise<void>
```

`organization` is its uuid, or a model that carries it — a `HubOrganization` included.

Takes the organization out of the hub, **at once**: the administrators of the hub lose their rights on it, and it goes back to its own subscription — without one, what needs a plan answers `426 subscription_required`. Nobody is notified. An organization of another hub answers `404 organization_not_in_hub`.

```ts
await client.hub.detach('HUB_UUID', 'ORGANIZATION_UUID')
```

## Subscription

```
client.hub.subscription(hub: HubRef): Promise<HubSubscription>
```

The plan of the hub and its subscription — what its organizations run on. Returns a `HubSubscription`: `label` and `description` of the plan, **decoded into `fr` and `en`** (the API answers them as the text of a JSON object), `price` and `setupFee` in euros before VAT — every `cycle`, and once —, `cycle` (`monthly`, `yearly`…), the `features` of the plan — each a `HubFeature`: `label` and `description` decoded the same way — the texts kept, nothing else —, `data` — a number, `true` or `false`, or a text such as `'30+'`: the value the plan gives, or else the one of the feature, which the API answers as the text of `{ type, value }` and the SDK decodes — and `isHidden` —, and `enrollment`: `state`, `startedAt` and `nextAt`, the next renewal, in epoch seconds. A hub without an active subscription answers `404 unknown_enrollment`.

```ts
const subscription = await client.hub.subscription('HUB_UUID')

console.log(subscription.label.en, subscription.price, subscription.cycle)   // 'Growth offer' 350 'monthly'
console.log(subscription.features[0]?.label.en, subscription.features[0]?.data)   // 'CRM users' 20
```

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `required_index_missing::roles` | No role was sent — the SDK refuses an empty list before |
| `400` | `invalid_hub_role` | A role that is not a `HubRole` value — the SDK refuses it before |
| `403` | `forbidden_role` | The person does not administer this hub — or, to add, change or remove a member, does not own it |
| `403` | `hub_owner_requires_super` | Naming an owner of a hub is kept for BITGEN |
| `403` | `identity_not_verified` | The identity file of the person is not validated, and their organization asks for it |
| `404` | `unknown_hub` | No such hub |
| `404` | `unknown_membership` | No such membership |
| `404` | `unknown_user` | `addMember`: no account holds this uuid or email |
| `404` | `unknown_organization` | `detach`: no such organization |
| `404` | `organization_not_in_hub` | `detach`: the organization is not in this hub |
| `404` | `unknown_enrollment` | `subscription`: the hub has no active subscription |
| `409` | `membership_exists` | `addMember`: the person is a member already |
| `409` | `cannot_remove_last_hub_owner` | The last owner of a hub keeps the role |
| `410` | `hub_closed` | BITGEN closed the hub: it is only read |
| `412` | `member_not_enabled` | `addMember`: the account is not active |
| `412` | `member_identity_blocked` | `addMember`: their identity file is blocked |
| `422` | `invalid_include_closed` | `includeClosed` is neither `true` nor `false` |
| `426` | `subscription_required` | `addMember`: the hub has no active subscription |
| `426` | `users_quota_exceeded` | `addMember`: the plan of the hub has no seat left |

## Related

- [Organizations](organization.md) — joining a hub, and the organizations of the person signed in
- [Search](search.md) — finding a hub by its name
- [Invoices](invoice.md) — what a subscription bills
- [Errors](../errors.md)
