# Customers

A customer is an end user of your organization on the BITGEN platform: a person (KYC) or a business (KYB) with a login, an identity file, settings and — once activated and verified — an EUR account, custody wallets, orders and staking positions. `client.customer` creates customers, lists them, reads or updates an account and lists its links; with a session, the compliance of your organization freezes an account, unfreezes it, writes its address and changes its details, and BITGEN's administrators remove it. It is about the end users of your organization: the **bots** it runs for its own account are left out of `list()`, and are listed by [`client.bot`](bot.md).

Examples use `client`, a configured `BitgenClient` ([Configuration](../configuration.md)) — built with a session for `freeze`, `unfreeze`, `address`, `remove`, and for `update` when it changes the details. A customer is designated by a `UserRef`: their uuid, or a model carrying it — the `Created` returned by `create`, a `Customer` of `list`, an `Account` of `get` ([User references](../concepts.md#user-references)).

![Activation and identity: from the creation of a customer to the financial resources](../media/activation.svg)

## Methods

| Method | What it does | Returns |
|---|---|---|
| `create(params)` | Creates a customer — or, with a role, a collaborator — in your organization, and sends them the activation email | `Created` |
| `list(params?)` | Lists the customers of your organization | `Page<Customer>` |
| `get(user)` | Reads one account: identity files, details, settings | `Account` |
| `update(user, params)` | Updates an account: its settings — and, with a session, its details: names, email, phone, tax number | `void` |
| `freeze(user)` | Freezes an account — a session of the compliance | `void` |
| `unfreeze(user)` | Unfreezes it: `ENABLED` again | `void` |
| `address(user, params)` | Writes the postal address of an account — a session of the compliance | `void` |
| `collaborations(user, params?)` | The links of an account to organizations | `Page<Collaboration>` |
| `remove(user, params?)` | Removes an account from your organization, or closes it — BITGEN's administrators, with a session | `void` |

TypeScript types of this resource, exported by the package: `KycIdentity`, `KybIdentity`, `Identity`, `CustomerAccount`, `CustomerClient`, `CustomerSetup`, `CollaboratorLink`, `ManagerLink`, `CustomerAlert`, `CustomerBusiness`, `Customer`, `AccountAddress`, `Account`, `CreateCustomerParams`, `CustomerListParams`, `UpdateCustomerParams`, `AccountAddressParams`, `AccountCollaborationsParams`, `CloseAccountParams`, `Collaboration` — the constants `Locale`, `CustomerState`, `IdentityState`, `IdentityMode`, `OrganizationCategory` (also types) — plus the shared `UserRef`, `Created`.

## Create

```
client.customer.create(params: CreateCustomerParams): Promise<Created>
```

| Parameter | Type | Description |
|---|---|---|
| `params.account.email` | `string` | Login of the customer — required |
| `params.account.firstname` | `string` | Optional |
| `params.account.lastname` | `string` | Optional |
| `params.account.fin` | `string` | Tax identification number of the customer — optional, 100 characters max |
| `params.account.needActivation` | `boolean` | Default `true`: BITGEN emails the customer an activation link and the account stays `CustomerState.CREATED` (the bank, custody, trading and staking resources refuse it) until they activate. `false`: the account is usable right away and BITGEN sends no email — for an organization that handles activation and notifications with its own system, or through webhooks |
| `params.account.notify` | `boolean` | Default `true`: the customer receives BITGEN's emails (newsletter). `false`: none |
| `params.account.canLogin` | `boolean` | Default `true`: the customer may sign in to the BITGEN web application. `false`: they cannot, and the activation answers only their `uuid` instead of a session |
| `params.group.manager` | `string` | uuid of the collaborator of your organization who follows the person — required with an API key, refused before any request (`TypeError`) when missing or empty. With a session, the person signed in follows them and this value is not read — BITGEN's administrators excepted. The person is created in your organization |
| `params.group.role` | `CollaborationRole` | `CollaborationRole.USER` (default): a customer. `EMPLOYEE`, `DEV`, `RESPONSIBLE`, `COMPLIANCE`, `COMPLIANCE_ADMIN` or `ADMIN` make the person a collaborator, see below. Any other value is refused before any request (`TypeError`) |
| `params.locale` | `Locale` | `Locale.FR` (default) or `Locale.EN` |
| `params.organization` | `OrganizationCategory` | Category: `OrganizationCategory.CUSTOMER` (default) or `OrganizationCategory.B2B` — `B2B` also opens a KYB file |

```ts
import { Locale, OrganizationCategory } from '@bitgen/sdk'

const created = await client.customer.create({
  account: { email: 'jean@valjean.fr', firstname: 'Jean', lastname: 'Valjean' },
  group: { manager: 'MANAGER_UUID' },
  locale: Locale.FR,
  organization: OrganizationCategory.B2B,   // a business: a KYB file is opened too — CUSTOMER by default
})

const account = await client.customer.get(created)   // a `Created` is a `UserRef`
```

Returns a `Created` — the uuid of the customer, a `UserRef` for every other method. By default the API creates the account and sends the customer an activation email. Until they click it, the account stays `CustomerState.CREATED` (`setup.needActivation` is `true`) and the bank, custody, trading and staking resources do not accept it — only `list`, where it appears as `CREATED`, and `get` see it ([Activation and identity](../concepts.md#activation-and-identity)).

```ts
const { uuid } = await client.customer.create({
  account: { email: 'jean@valjean.fr', needActivation: false, notify: false },   // you handle onboarding yourself
  group: { manager: 'MANAGER_UUID' },
})
```

With `needActivation: false` the account is usable right away and BITGEN sends no activation email — for an organization that handles activation and notifications with its own system, or through webhooks ([Webhooks](webhooks.md)); with `notify: false` the customer receives no BITGEN email at all.

When the email already belongs to an active account whose KYC is validated, that account is **invited** to your organization instead of being created: a pending collaboration appears, a `customer.invitation.create` webhook is sent, and the attachment only takes effect once the person accepts. This holds whatever role you ask for. An active account without a validated KYC cannot be invited (`412 user_not_attachable`), a person who is already a **customer** of another organization cannot be invited as a customer (`409 user_already_assigned`) — being an employee elsewhere does not block anything —, a person already linked to your organization answers `409 collaboration_exists`, and an account still being created is refused for 14 days (`409 account_unavailable`).

With a role above `CollaborationRole.USER`, the person becomes a **collaborator** of your organization rather than a customer: `client.collaborator.list()` lists them, `client.customer.list()` does not.

```ts
import { CollaborationRole } from '@bitgen/sdk'

const colleague = await client.customer.create({
  account: { email: 'ada@acme.fr', firstname: 'Ada' },
  group: { manager: 'MANAGER_UUID', role: CollaborationRole.EMPLOYEE },
})
```

The role is given only if the manager holds it, or a higher one: otherwise the person is created — or invited — as a customer, without an error. With a session, the manager is the person signed in, and a role above their own is refused (`403 forbidden_role_above_editor`) — BITGEN's administrators excepted. A role above `CollaborationRole.USER` takes a seat in the user quota of your plan (`426 users_quota_exceeded` when none is left); the customer quota of your plan is checked too, for a collaborator as for a customer (`426 quota_exceeded`).

## List

```
client.customer.list(params?: CustomerListParams): Promise<Page<Customer>>
```

With an API key, the list answers the customers of the organization of the `scope`. With a session, it answers the customers of every organization the user collaborates in ([Sign in](auth.md)) — `strict` bounds it to the organization of the `scope`.

| Parameter | Type | Description |
|---|---|---|
| `params.offset`, `params.limit` | `number` | [Pagination](../concepts.md#pagination) |
| `params.includeClosed` | `boolean` | Also returns the `CustomerState.CLOSED` customers — default `false` ([Query booleans](../concepts.md#query-booleans)) |
| `params.manager` | `string` | Only the customers whose direct manager is this collaborator (uuid) |
| `params.strict` | `boolean` | With a session, only the customers of the organization of the `scope` — default `false`. A key is always bounded to its organization |

```ts
import { CustomerState } from '@bitgen/sdk'

const { count, items } = await client.customer.list({ offset: 0, limit: 50 })

for (const customer of items) {
  console.log(customer.login, customer.state === CustomerState.ENABLED)   // 'jean@valjean.fr' true
}
```

Returns a page of `Customer`:

| Field | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
|---|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `uuid`, `createdAt` | Identifier and creation time (epoch seconds)                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `state` | `CustomerState.CREATED` (activation pending), `ENABLED`, `CLOSED` or `FROZEN`                                                                                                                                                                                                                                                                                                                                                                                                               |
| `isAvailable` | `false` until the customer has activated their account, then `true`                                                                                                                                                                                                                                                                                                                                                                                                           |
| `canLogin` | Whether the customer may sign in to the BITGEN web application                                                                                                                                                                                                                                                                                                                                                                                                                |
| `login` | The email                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `account` | `email`, `firstname`, `lastname`, `fin` (tax identification number), `birthdate` (date of birth, epoch seconds, or `null`), `phoneZone` and `phoneNumber` (dialing code, `+33` by default, and the number as an integer), `address` (`{ uuid, state, address }` or `null` — `state` is the state of the address record), `referralCode` (the customer's own referral code, generated at creation)                                                                             |
| `client` | `roles` (platform roles of the account — always `ROLE_USER` for a customer), `hasTfa` (two-factor authentication enabled), `hasPhishing` (anti-phishing code enabled), `isValid` (`true` once the account has been activated)                                                                                                                                                                                                                                                 |
| `action.setup` | `theme` (theme of the BITGEN web application, `light` by default), `currency` (display currency, `EUR`), `locale` (language of the web application and of the emails, `Locale.FR` or `Locale.EN`), `choosenOrganization` (category chosen at signup: `OrganizationCategory.CUSTOMER`, `B2B` — a string, compare it with the constants), `needActivation` (activation email pending), `notify` (whether the customer accepts BITGEN emails), `onboarding` (whether the web onboarding has been completed) |
| `identity` | The KYC or KYB file of the customer ([Identity](#identity))                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `business` | The businesses of the customer, each with its KYB file: `{ identity }[]`                                                                                                                                                                                                                                                                                                                                                                                                      |
| `collaborations.collaborator` | The customer's attachment to your organization: `uuid`, `state` (`WAIT` until activation, then `ENABLED`; `REVOKED` once removed), `roles` (`ROLE_USER` for a customer), `organization` (its name), `organizationUuid`, `manager` (uuid of the collaborator in charge of them)                                                                                                                                                                                                |
| `collaborations.manager` | Attachments where this account manages other people — always empty for a customer (`mandate`, `mandatedUntil`: CRM data, not needed for an integration)                                                                                                                                                                                                                                                                                                                       |
| `alert` | Active compliance alerts: `uuid`, `state` (`OPEN`, `DECLARATED`, `CONFIRMED`), `severity` (`SUCCESS`, `WARNING`, `CRITICAL`), `sources` (the observations behind the alert — analysis data)                                                                                                                                                                                                                                                                                   |

## Get

```
client.customer.get(user: UserRef): Promise<Account>
```

`user` is the customer, by uuid or model.

```ts
import { IdentityState } from '@bitgen/sdk'

const account = await client.customer.get('CUSTOMER_UUID')

console.log(account.setup.needActivation)                              // true until the activation email is clicked
console.log(account.identity.state === IdentityState.VALIDATED)        // true once the verification is done
```

Returns an `Account`:

| Field | Description |
|---|---|
| `uuid` | The customer |
| `identity` | The KYC or KYB file of the customer ([Identity](#identity)) |
| `business` | The businesses of the customer, each with its KYB file: `{ identity }[]` |
| `account` | The same fields as `Customer.account`, with `address` reduced to `{ uuid, address }` (or `null`) |
| `notifications` | Email preferences: `login` (login-related emails), `newsletter` (BITGEN newsletter) |
| `setup` | The same fields as `Customer.action.setup`: theme, display currency, language, category chosen at signup, activation pending, BITGEN emails accepted, onboarding completed |

An unknown customer answers `404 unknown_user`.

### Identity

`Identity` is the verification file of a person (`mode` `IdentityMode.KYC`) or of a business (`IdentityMode.KYB`). The questionnaire, the documents, their review and the renewal go through `client.identity` ([Identity](identity.md)): read the progress here. Whether a validated identity is required before the financial resources depends on your organization ([Activation and identity](../concepts.md#activation-and-identity)).

| Field | Description |
|---|---|
| `uuid` | The file |
| `state` | `IdentityState.CREATED`, `IN_PROGRESS`, `WAIT`, `PENDING`, `VALIDATED`, `REJECTED`, `FROZEN`, `EXPIRED` or `CLOSED` |
| `mode` | `IdentityMode.KYC` or `IdentityMode.KYB` |
| `form` | KYC — the answers of the KYC questionnaire: `european_residency` (boolean), `ppe` (politically exposed person, boolean), `ppp` (relative of a politically exposed person, boolean), `source_income`, `net_income`, `experience` (crypto experience); plus `score` (internal scoring) and `submittedAt` — KYB: `activity` (business activity), `score`, `submittedAt` |
| `data.steps` | One `IdentityStep` per step, `{ status, submittedAt }` — KYC: `info`, `selfie`, `identity`, `residency`; KYB: `info`, `kbis`, `status`, `domiciliation`, `rbe`. The step `identity` adds `selected`: `passport`, `id` or `null`. Once reviewed, a step adds `history`, its decisions oldest first — `IdentityReview`: `action` (`validate`, `reject` or `request`), `reason` (or `null`), `at`, `by` (the uuid of the person who decided, or the name of the identity provider for an automatic check). Once the identity provider refused it on its own, a step adds `attempts`, how many times: at the third, the step is rejected and goes to a person — the count starts again when the file is renewed |
| `data.verificationUrl` | URL of the identity verification when the provider hosts it, `null` otherwise |
| `data.hosted` | Whether the verification is hosted by the provider |
| `data.notifications` | Internal flag |
| `validatedAt`, `expiresAt` | Epoch seconds, or `null` |
| `renewalNotifiedAt` | When the renewal reminder was sent (epoch seconds, or `null`) — an identity expires after 12 months (6 for a politically exposed person) |

In TypeScript, `Identity` is the union `KycIdentity | KybIdentity`, discriminated on `mode`: narrow on it to type `form`.

```ts
import { IdentityMode } from '@bitgen/sdk'

const { identity } = await client.customer.get('CUSTOMER_UUID')

if (identity.mode === IdentityMode.KYC) {
  console.log(identity.form.source_income)   // KycIdentity
} else {
  console.log(identity.form.activity)        // KybIdentity
}
```

## Update

```
client.customer.update(user: UserRef, params: UpdateCustomerParams): Promise<void>
```

`user` is the account, by uuid or model. Each field is optional: a field left out keeps its value.

| Parameter | Type | Description |
|---|---|---|
| `params.theme` | `string` | Theme of the BITGEN web application (`light` by default) |
| `params.locale` | `Locale` | Language of the web application and of the emails: `Locale.FR` or `Locale.EN` |
| `params.notifications` | `{ login?: boolean, newsletter?: boolean }` | Email preferences: `login` (login-related emails), `newsletter` (BITGEN newsletter) |
| `params.firstname`, `params.lastname` | `string` | The names — 255 characters max |
| `params.email` | `string` | Changes the email, and the login with it — 512 characters max |
| `params.phoneZone` | `string` | The country calling code, such as `+33` — 6 characters max |
| `params.phoneNumber` | `number \| string` | The number without its zone nor its leading zero, such as `612345678`: a whole number up to `2147483647`, or the string of its digits |
| `params.fin` | `string` | Tax identification number — 100 characters max |

An API key writes the settings: `theme`, `locale`, `notifications`. **The details — names, email, phone, tax number — need a session**, and a key giving one is refused before any request. With a session, the person may change their own `email` and `fin`, and the compliance of your organization every detail of its customers; for anybody else, the API writes none of them and still answers. A detail cannot be emptied: an empty value is refused before any request.

```ts
import { Locale } from '@bitgen/sdk'

await client.customer.update('CUSTOMER_UUID', {
  locale: Locale.EN,
  notifications: { login: true, newsletter: false },
})

// with a session of the compliance
await client.customer.update('CUSTOMER_UUID', { lastname: 'Valjean', phoneZone: '+33', phoneNumber: 612345678 })
```

An email another account already holds answers `409 email_already_used`, and a `fin` longer than 100 characters `400 invalid_fin` — both once the settings given with them are written: send a new email on its own to know what was kept. The API answers with an empty body: the promise resolves with `undefined`.

## Freeze

```
client.customer.freeze(user: UserRef): Promise<void>
```

`user` is the account, **by uuid** or by model — an email answers `404 unknown_user`. Needs a session of the compliance of the customer — the administrators and the compliance administrators of the organization, and a compliance officer for the customers of its branch ([Configuration](../configuration.md#session)); a client built on an API key gets a `TypeError` before any request.

**The freeze takes effect at once**: the account becomes `FROZEN`, every session of it ends, and its operations are refused until it is unfrozen. Freezing a frozen account changes nothing.

```ts
await client.customer.freeze('CUSTOMER_UUID')
```

## Unfreeze

```
client.customer.unfreeze(user: UserRef): Promise<void>
```

Makes the account `ENABLED`, with the same session — **whatever its state, frozen or not**: an account still awaiting its activation, frozen or never frozen, becomes `ENABLED` without it. Unfreeze only an account you froze, and freeze only an account that is active. Unfreezing an active account changes nothing.

```ts
await client.customer.unfreeze('CUSTOMER_UUID')
```

## Address

```
client.customer.address(user: UserRef, params: AccountAddressParams): Promise<void>
```

`user` is the account, by uuid, email or model. Needs a session of the compliance of the customer — the administrators and the compliance administrators of the organization, and a compliance officer for the customers of its branch ([Configuration](../configuration.md#session)); a client built on an API key gets a `TypeError` before any request. The three forms of [`client.account.address()`](account.md#address): `address` alone writes the first address of the account, `uuid` with `address` rewrites that one, `main` makes an address already known the main one.

| Parameter | Type | Description |
|---|---|---|
| `params.address` | `string` | The address, as one line of text — alone, it writes the first address of the account |
| `params.uuid` | `string` | With `address`: the address to rewrite |
| `params.asDefault` | `boolean` | With `uuid`: makes that one the main address |
| `params.main` | `string` | Makes an address already known the main one |

```ts
await client.customer.address('CUSTOMER_UUID', { address: '35 rue du Bac, 75007 Paris' })
```

An account without an address yet takes `address` (`400 required_index_missing::address`), `uuid` and `main` playing no part. Once it has one, `address` alone answers `417 missing_address_identifier` — name the address to change with `uuid`, or choose the main one with `main` —, and an address of another account `404 unknown_address`.

## Collaborations

```
client.customer.collaborations(user: UserRef, params?: AccountCollaborationsParams): Promise<Page<Collaboration>>
```

`user` is the account, by uuid, email or model — with a key or a session.

| Parameter | Type | Description |
|---|---|---|
| `params.includeRevoked` | `boolean` | Default `false`: the links that were revoked are left out; a link awaiting an answer — an invitation, or the account of a customer not yet activated — is never listed |

**Only the links to the organizations where the caller may read the collaborators are answered**: a key reads the link to its own organization, and gets an empty list without the right to read them ([Rights](apikeys.md#rights)). The list is not paginated: `count` is everything there is. Each item is a `Collaboration`, as [Collaborators](collaborator.md#get) answers it.

```ts
const links = await client.customer.collaborations('CUSTOMER_UUID')

console.log(links.items[0]?.organization.name)   // 'ACME'
console.log(links.items[0]?.roles)               // ['ROLE_USER']
```

## Remove

```
client.customer.remove(user: UserRef, params?: CloseAccountParams): Promise<void>
```

`user` is the account, by uuid, email or model. **Kept for BITGEN's administrators, with a session**: anybody else gets `403 platform_admin_required`, and a key is refused before any request.

| Parameter | Type | Description |
|---|---|---|
| `params.rebalanceTo` | `string` | The uuid of the account that takes over the people this one was responsible for |

A person who also belongs to other organizations only loses their link to yours. Otherwise the account is closed, with its sessions and all its links — and it is closed only once nothing is left on it: an EUR balance, crypto, a staking position, an order, an open transaction or a movement in progress — and, for a bot, a strategy of the automated trading module not closed yet or a module it still serves — each answer their own `412` ([Errors](#errors)). The owner of your organization is never removed (`412 unable_to_delete_owner`), and a person responsible for others needs `rebalanceTo` (`412 unable_to_delete_has_managed_collaborations`).

```ts
await client.customer.remove('CUSTOMER_UUID')
```

The API answers with an empty body: the promise resolves with `undefined`.

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `invalid_fin` | `account.fin` of `create`, or `fin` of `update` (tax identification number), is longer than 100 characters, or not a scalar |
| `400` | `required_index_missing::address` | `address`: the account has none yet, and `address` is missing |
| `403` | `manager_not_in_scope` | `create`, with an API key: the manager is not an active collaborator of your organization |
| `403` | `forbidden_role_above_editor` | `create`, with a session: the role is above the one of the person signed in |
| `403` | `insufficient_role` | `list`, with a session and without `strict`: the person may read the customers of no organization |
| `403` | `platform_admin_required` | `remove`: kept for BITGEN's administrators |
| `403` | `cannot_target_self` | `freeze`, `unfreeze`: the account is the caller's own |
| `403` | `forbidden_role` | `get`, `update`, `collaborations`, `address`, with a session: the person holds no role above this customer in your organization |
| `403` | `identity_not_verified` | `get`, `update`, `collaborations`, `address`, with a session: the identity file of the person is not validated, and your organization asks for it |
| `403` | `forbidden_account_freeze` | `freeze`: the caller is not the compliance of the customer |
| `403` | `forbidden_account_unfreeze` | `unfreeze`: the caller is not the compliance of the customer |
| `403` | `not_compliance` | `address`: the caller is not the compliance of the customer |
| `404` | `unknown_user` | Unknown customer, or one outside your organization (`get`, `freeze`…) — `freeze` and `unfreeze` take the uuid only; or unknown `manager` (`list`) or `rebalanceTo` (`remove`) |
| `404` | `unknown_address` | `address`: that address does not belong to the account |
| `409` | `user_already_assigned` | The person is already a **customer** of another organization. Being an employee elsewhere does not block anything: only the customer role is exclusive |
| `409` | `account_unavailable` | The email belongs to an account still being created (less than 14 days ago) |
| `409` | `collaboration_exists` | `create`: the email belongs to a person already linked to your organization |
| `409` | `email_already_used` | `update`: another account holds that email |
| `412` | `user_not_attachable` | The email belongs to an active account without a validated KYC |
| `412` | `unable_to_delete_owner` | `remove`: the account owns your organization |
| `412` | `unable_to_delete_has_managed_collaborations` | `remove`: the account is responsible for people, and `rebalanceTo` was not given |
| `412` | `rebalance_target_insufficient_role` | `remove`: whoever takes over does not hold enough |
| `412` | `unable_to_delete_has_balance` | `remove`: its EUR account is not empty |
| `412` | `unable_to_delete_has_pending_movement` | `remove`: a bank movement is in progress |
| `412` | `unable_to_delete_has_crypto` | `remove`: one of its custody wallets is not empty |
| `412` | `unable_to_delete_has_custody_movement` | `remove`: a custody movement is in progress |
| `412` | `unable_to_delete_has_staking` | `remove`: a staking position is open |
| `412` | `unable_to_delete_has_trading_order` | `remove`: an order is in progress |
| `412` | `unable_to_delete_has_open_transaction` | `remove`: a transaction of the account is still open |
| `412` | `unable_to_delete_has_strategy` | `remove`: the account is a bot, and one of its strategies of the automated trading module is not `CLOSED` yet |
| `412` | `unable_to_delete_assigned_bot` | `remove`: the account is a bot that still serves a module |
| `417` | `missing_address_identifier` | `address`: `address` alone on an account that has an address already, or none of `address`, `uuid` and `main` |
| `422` | `invalid_include_closed` | `includeClosed` is not a boolean value |
| `422` | `invalid_include_revoked` | `includeRevoked` is neither `true` nor `false` |
| `422` | `invalid_strict` | `strict` is neither `true` nor `false` |
| `423` | `collaboration_lock_unavailable` | `create`: another call is writing the links of this person — send it again |
| `426` | `subscription_required` | `create`: your organization has no active subscription |
| `426` | `quota_feature_missing` | `create`: the plan of your organization carries no customer quota |
| `426` | `quota_exceeded` | `create`: the customer quota of your plan is reached |
| `426` | `users_quota_exceeded` | `create`, with a role above the customer one: the user quota of your plan has no seat left |

## Related

- [User references](../concepts.md#user-references) — uuid or model (`Created`, `Customer`, `Account`…)
- [Activation and identity](../concepts.md#activation-and-identity) — what a customer can do before and after activation, and when a validated identity is required
- [Bank accounts](bank.md) — the EUR account of a customer
- [Custody wallets](custody.md) — their crypto wallets
- [Invitations](invitation.md) — sending the activation email again, and the invitation a customer created on an account that already exists receives
- [Identity](identity.md) — the questionnaire, the documents and their review, the renewal of a file
- [Compliance alerts](alert.md) — the other way a customer is blocked
- [Collaborators](collaborator.md) — the shape of a link
- [Webhooks](webhooks.md) — `user.created` and the `user.identity.*` events
