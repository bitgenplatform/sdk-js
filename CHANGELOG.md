## [1.2.7] - 2026-12-07

### Breaking
- `client.account.activate()` answers `AuthSession | Created` instead of `AuthSession | null`: where the API opens no session, it answers the uuid of the account, `{ uuid }` — the activation of an account an organization created, with the `hash` and the `code` of its link, whose password is then set with that uuid, the `hash` and the `password`; and both calls for an account that may not sign in. `'token' in answer` tells a session from it. An answer that carries neither a session the SDK can send nor a uuid fails with `session_not_opened` (status `0`) rather than answering `null`

### Changed
- Documentation: [Your account](readme/resource/account.md#activate) gives the two calls of an account an organization created, in their order, and the refusals an activation may answer — `410 service_closed`, and those of the sign-in that follows it: `401 login_failed`, `423 service_closed`, `429 account_throttled`; `setup.needActivation` keeps the value given at creation, the `state` of the customer says whether they have activated ([Customers](readme/resource/customer.md)); `412 not_pending_activation` answers an account created without an activation email, and one already activated receives that email again ([Invitations](readme/resource/invitation.md#resendactivation))

## [1.2.6] - 2026-12-06

### Added
- `client.rule`, the compliance rules of the organization — the regulatory knowledge its analysis reads —, with a key or a session: `list({ state, pinned, offset, limit })`, the heaviest first; `get(rule)`; `create({ label, content, weight, kindAffinity, state, pinned })`; `update(rule, params)`, the fields given only — a switch of `state` or `pinned` alone; `import(files)`, which queues PDF documents — base64, a `data:` URI or `{ name, content }` — whose rules BITGEN extracts. Types `Rule`, `RuleOrganization`, `RuleRef`, `RuleListParams`, `CreateRuleParams`, `UpdateRuleParams`, `RuleImportFile`, `RuleImport`, the constant `RuleState`
- Refused with a `TypeError` before any request: a label empty or longer than 150 characters, an empty content, a label and a content of more than 19 984 characters together — the most the analysis reads —, a weight that is not a whole number a 32-bit integer holds, a state other than `ENABLED` or `DISABLED`, an update with no field; for an import, no file or more than 10, an empty file, one larger than 5 MiB once decoded, a name empty, longer than 150 characters or given twice, and an import larger than the 20 MiB a request may carry
- `list`, `create` and `import` send the organization of the scope

### Changed
- Documentation: [Compliance rules](readme/resource/rule.md); the `intelligence.read` and `intelligence.write` rights of [API keys](readme/resource/apikeys.md#rights) name what they open

## [1.2.5] - 2026-12-06

### Added
- `movement` in `client.staking.operations()` (`StakingOperationsParams`): only the operations of one position — the uuid `stake` answers, or a `StakingMovement` — its `reward` and `claim` entries included; an empty one is refused with a `TypeError` before any request

### Removed
- `client.customer.remove()`: the API keeps removing an account for BITGEN's administrators, so an organization only ever got `403 platform_admin_required`. To take a customer out of your organization, revoke their link with `client.collaborator.remove()`: their account stays open

### Changed
- Documentation: [Staking](readme/resource/staking.md) — filtering the operations by position
- Documentation: [Customers](readme/resource/customer.md) — how to take a customer out of your organization; the `account.admin` right of [API keys](readme/resource/apikeys.md#rights) names `account.close` alone again

### Fixed
- `StakingOperation.event` lists the events the API sends: `validated`, `failed`, `canceled`, `reward`, `claim`, `closed` — not `claimed`, `created`, `pending` nor `unstake`

## [1.2.4] - 2026-12-06

### Added
- `client.customer.update()` writes the details of an account with a session: `firstname`, `lastname`, `email`, `phoneZone`, `phoneNumber`, `fin` — the person their own `email` and `fin`, the compliance of the organization all of them
- `client.customer.remove(user, { rebalanceTo })`: removes an account from the organization, or closes it — kept for BITGEN's administrators, with a session
- `strict` in `CustomerListParams`: with a session, only the customers of the organization of the scope
- `IdentityStep.attempts`: how many times the identity provider refused a step on its own

### Changed
- `client.customer.update()` refuses a detail given with an API key, an empty detail, one longer than its column or a phone number that is not a whole number up to 2147483647, with a `TypeError` before any request
- Documentation: [Customers](readme/resource/customer.md) — the details of `update`, `remove` and its errors, `strict`
- Documentation: [Your account](readme/resource/account.md) — what holds back closing an account, and its errors
- Documentation: [Search](readme/resource/search.md) — the people found are those of the organization of the scope only
- Documentation: the `account.admin` right of [API keys](readme/resource/apikeys.md#rights) names `customer.remove`

## [1.2.3] - 2026-12-05

### Added
- `group.role` in `client.customer.create()`: the role of the person — `CollaborationRole.USER` (default), or a collaborator's role up to `ADMIN`

### Changed
- `group.manager` of `customer.create` is optional with a session, where the person signed in follows the customer; with an API key it is still required, and now refused with a `TypeError` before any request when missing or empty
- `customer.create` refuses a role it does not give (`ROLE_APP`, `ROLE_OWNER`, any other value) with a `TypeError` before any request
- Documentation: [Customers](readme/resource/customer.md) — creating a collaborator, the role kept only when the manager holds it, and the errors of `create` (role, manager, seats of the plan)
- Documentation: the rights of [API keys](readme/resource/apikeys.md#rights) list every right an administrator may give, 66 instead of 38, and say which open nothing with a key

## [1.2.2] - 2026-12-04

### Added
- `AuthSession.organizations`: the organizations of the user, answered by `login()`, `tfa()` and `client.account.activate()`, kept by `session()`

### Changed
- `scope` may be left out with a session: the user signs in, then `client.useScope()` gives the organization chosen
- Without a scope, a call that needs one is refused with a `TypeError` before any request; signing in, signing out, `client.account.get()` and the public calls of the account go without
- `client.account.get()` goes with or without a scope
- Documentation: [Sign in](readme/resource/auth.md) shows how to choose the organization, and its diagram the step

### Fixed
- `client.account.get()` answers `organizations: []`, not `null`, for a user who works nowhere

## [1.2.1] - 2026-12-03

### Changed
- Documentation: [Identity](readme/resource/identity.md) carries a diagram of the states of an identity file
- Documentation: [Sign in](readme/resource/auth.md) carries a diagram of the session: sign-in, second factor, renewal, sign-out
- Documentation: [Invitations](readme/resource/invitation.md) says which email to send again: the invitation or the activation

## [1.2.0] - 2026-12-03

### Added
- `client.auth`: sign in with a login and a password — `login()`, `tfa()`, `logout()`, `session()`, `use()`
- `BitgenConfig.token`: carry a session opened elsewhere
- `client.useScope()`: work in another organization
- `client.account`: the account of the signed-in person, sign-up, activation and password reset
- `client.organization`: `list()`, `get()`, `update()`, `close()`, `config()`, `configure()`
- `client.collaborator`: the people of an organization and their links
- `client.invitation`: accept, decline or resend an invitation, resend an activation email
- `client.search`: find customers, collaborators, accounts, hubs and organizations
- `client.extension`: the extension store and the extensions installed
- `client.core`: `config()` and `configure()`, the connectors of an organization
- `client.identity`: KYC and KYB — questionnaire, documents, renewal, review by the compliance
- `client.dashboard`: the dashboard of an organization or of a customer
- `client.apikeys`: `create()` and `revoke()`
- `client.invoice`: list the invoices and download one
- `client.alert`: list, inspect and act on the compliance alerts
- `client.customer`: `freeze()`, `unfreeze()`, `address()`, `collaborations()`
- `client.hub`: the hubs, their members, their organizations and their subscription
- `client.transaction`: the compliance decisions — `validate()`, `complete()`, `freeze()`, `fail()`, `seize()`, `escalate()`, `request()`
- `client.custody`: `freeze()`, `unfreeze()`, `resync()`, `dismiss()` a wallet
- `IdentityStep`: `selected` and `history`
- Constants: `CollaborationRole`, `CollaborationState`, `InvitationAction`, `OrganizationMode`, `TfaMode`, `ApplicationState`, `ApplicationEnding`, `IdentityDocument`, `IdentityDocumentType`, `IdentityRenewal`, `IncomeSource`, `NetIncome`, `CryptoExperience`, `BusinessActivity`, `DashboardAction`, `ApikeyDuration`, `InvoiceState`, `AlertState`, `AlertSeverity`, `AlertType`, `CustomerNotification`, `HubRole`, `HubState`
- The models of each resource, listed on its page

### Changed
- `BitgenConfig.apiKey` is optional: `login` with `password`, or `token`, can stand in its place
- A `401` while a session is carried is retried once with a new session; a session about to run out is renewed before the call
- `client.auth.login()` during a live session answers that session; a sign-in that opens none fails with `session_not_opened`
- A call reserved to a signed-in person throws a `TypeError` with an API key, before any request
- API keys, session tokens and passwords are replaced by `[redacted]` in a `BitgenError`, even JSON-escaped
- An error body that starts as an API error answers the code of that error
- `client.apikeys` names a key by its uuid only
- Documentation: new pages [Sign in](readme/resource/auth.md), [Your account](readme/resource/account.md), [Organizations](readme/resource/organization.md), [Collaborators](readme/resource/collaborator.md), [Invitations](readme/resource/invitation.md), [Search](readme/resource/search.md), [Extensions](readme/resource/extension.md), [Identity](readme/resource/identity.md), [Dashboard](readme/resource/dashboard.md), [Invoices](readme/resource/invoice.md), [Compliance alerts](readme/resource/alert.md), [Hubs](readme/resource/hub.md)
- Documentation: [API keys](readme/resource/apikeys.md) covers creating and revoking a key, and the rights each method needs
- Documentation: [Connectors](readme/resource/core.md), [Customers](readme/resource/customer.md), [Transactions](readme/resource/transaction.md) and [Custody wallets](readme/resource/custody.md) cover their new methods

## [1.1.2] - 2026-11-28

### Removed
- `client.autotrading` — the `reinvest` field is gone, from the frame a write carries as from `Strategy`: a strategy engages at most its `capital`, and what a sale brings stays on the EUR account of the bot. To put a gain to work, raise `capital` or create another strategy. A literal that still carries it is refused at compile time, the field having left `StrategyInput`; passed any other way it stays out of the request

## [1.1.1] - 2026-11-28

### Changed
- `client.autotrading` — `journal()` can answer one more `reason` on a `failed` line, `buy_not_converted`: the purchase was executed but none of the target asset was obtained, and what the euros were converted into stays on the order
- Documentation: what becomes of what is left on the exchange when an order is `PARKED` — the platform sells it and credits the EUR account with what that sale brings, through a sale that carries a `reference` prefixed `residual:` and shows up in `list()`; BITGEN recovers by hand only what that sale cannot carry. The `reference` of an order is not only one you gave it: the platform sets one on the sale it opens itself

## [1.1.0] - 2026-11-28

### Added
- `client.autotrading` — a new resource: the module an organization installs to invest for its own account, driven by strategies. `create()` and `update()` carry the whole frame (`update` replaces it field for field), `list()` and `get()` read the strategies, `pause()` / `resume()` / `close()` drive them, `history()` answers the curve, the performance and the same window on BTC, `journal()` what the strategy did — inside a window of ten thousand lines — and `portfolio()` aggregates the live ones. The bot assigned to the module holds the funds; the guard rails of a strategy (stop loss, take profit, trailing stop, purchase bounds, automatic pause) are applied by the platform without ever asking the engine, and `capital` is a ceiling it never goes past. **Every EUR amount of this resource is a string**, in and out — a number passed on a write is converted to a decimal string. An `assets` that is not an array is refused before any request — a string, iterated, would otherwise reach the API as one asset per letter. Types `Strategy`, `StrategyGuards`, `StrategyInput`, `StrategyListParams`, `StrategyHistory`, `StrategyRatios`, `StrategyJournalEntry`, `AutotradingPortfolio`, `StrategyRef`, and the constants `StrategyState`, `StrategyRisk`, `StrategyFrequency`, `StrategyAllocation`, `StrategyClosing`, `StrategyNotifyMode`, `StrategyJournalEvent`, `StrategyExitReason`, `StrategyIdleReason`
- `WebhookEventName` carries the two events of the resource, `aitrading.setup` and `aitrading.action` — the trading events stay silent for the orders of a bot
- `client.bot` — a new resource: the technical customers an organization runs for its own account. `create()` takes nothing and answers the bot, `list()` and `get()` read the bots with the modules they serve, `assign()` and `detach()` attach a module, `modules()` lists them, `close()` closes the bot. Both reads answer the identity of a bot and its modules, and nothing more: the details of the account behind it are read through `client.customer`. Types `Bot`, `BotApplication`, `BotExtension`, `BotListParams`, `BotRef`, `BotModuleRef`, and the constants `BotState`, `BotApplicationState`, `ExtensionState`, `ExtensionCategory`. Two calls create two bots: the route carries no idempotency key, so a replay after a timeout creates a duplicate. Both the customer quota and the bot quota are counted over the scope of the subscription — the organization, or the hub it belongs to when the subscription is taken there — while the list only ever answers the bots of the organization itself.

### Changed
- `client.bot` — `detach()` and `close()` now answer `412 bot_has_strategies` and `412 unable_to_delete_has_strategy` while a strategy of the automated trading module is not `CLOSED`
- The pages of `client.customer` and `client.transaction` say that the **bots** of an organization are left out of them, and point to the Bots page
- [Concepts](readme/concepts.md) — `bot.list` is listed among the boolean filters and `bot.modules` among the lists that are not paginated, and **Amounts** says that every EUR amount of `client.autotrading` is a string
- Documentation: a `500` is no longer the API's answer to a request it does not recognize — an unknown URL answers `404 not_found`, and a method the API does not allow `405 method_not_allowed`

## [1.0.8] - 2026-10-09

### Changed
- Documentation: the `scope` placeholder in the examples is now `YOUR_ORGANIZATION_SCOPE` (was `YOUR_SCOPE_UUID`) — the uuid of the organization that owns the key

## [1.0.7] - 2026-10-07

### Added
- `customer.create` accepts `account.canLogin` (`boolean`, default `true`): `false` creates a customer who cannot sign in to the BITGEN web application — the activation then answers only their `uuid` instead of a session. For an organization that drives everything through the API with its own interface
- `bank.withdraw` accepts `params.idempotencyKey` (`string`, 64 characters max, unique per customer): an identical replay reserves the amount once and returns the same `transaction`, the same key with a different amount is refused with `412 idempotency_amount_mismatch`, an invalid key with `422 invalid_idempotency_key`. A key identifies one withdrawal for good, a failed one included

### Changed
- `readme/resource/customer.md`: creating a customer from an email that already has an active, KYC-validated account no longer attaches it immediately — the person is invited and the attachment takes effect when they accept, so the customer is not usable on the financial routes until then. `409 user_already_assigned` now fires only when the person is already a **customer** of another organization
- `readme/resource/customer.md`: the `409 account_unavailable` window is **14 days**, not 15 minutes — an email belonging to an account still being created is refused for two weeks, the time the person has to answer their invitation
- `readme/resource/bank.md`: `reference` identifies one deposit and one only — same amount, idempotent; different amount, `412 reference_amount_mismatch`; over 218 characters, `416 reference_too_long`
- `readme/resource/custody.md`: new `409 withdraw_replay_mismatch` — same `idempotencyKey` replayed with a different amount or destination address. An identical replay still returns the existing movement
- `readme/resource/bank.md`: the `transaction` returned by `bank.withdraw` — its line in the journal is opened by the compliance analysis within a minute of the call, so `transaction.get()` answers `404 unknown_transaction` until then. Bank details sent with a withdrawal are written to the account even when the withdrawal is then refused
- `readme/resource/staking.md`: `stake` with a customer uuid it cannot use now answers `403 org_forbidden` instead of `404 unknown_user`

## [1.0.6] - 2026-09-23

### Changed
- Documentation only, no code change. `readme/resource/bank.md`: `credit` on a provider that reports the deposit itself answers `201` with an empty body and no `uuid` (it answered `202` before) — `uuid` is `undefined`, the movement appears in `pending.in` a second later
- `readme/resource/trading.md`: new `429 daily_buy_limit_exceeded` on `buy` — **sandbox only**, purchases are capped per customer and per calendar day because the sandbox buys with test tokens. No such cap exists in production

## [1.0.4] - 2026-09-18

### Changed
- Documentation only, no code change. Ten diagrams in `readme/media/` (shipped with the package): the states of a purchase and of a sale, the activation and identity of a customer, the receiving of a webhook delivery, the movement and the position of a staking, the lifecycle of a transaction, the path of a purchase, of a sale, of an EUR deposit and of an EUR withdrawal
- `readme/concepts.md`: two new sections, `Following a purchase and a sale` and `Following a deposit and a withdrawal` — where the money goes, resource by resource, and what your organization reads afterwards
- Resource pages aligned with the platform's behaviour: `trading` — from which states an order reaches `FAILED` or `PARKED`, and what happens to the money; `staking` — one movement per position, rewritten `UNSTAKE` on a full exit, the cycle of the position, what `rewards` and `unstake` change, the events of the operations journal (`validated`, `failed`, `canceled`, `reward`, `claim`, `closed`) and their `movement`; `transaction` — the lifecycle of a transaction and `credited` for incoming transactions; `bank` — the bank provider holds the funds and BITGEN keeps the ledger, a declared deposit is credited after processing and compliance analysis, a withdrawal is reserved then debited at the confirmation of the wire, `pending.in` and `pending.out`
- Section titles of the resource pages start with a capital letter (`## Get`, `## Wallets`, `## UpdateEndpoint`…); anchors are unchanged

## [1.0.2] - 2026-09-17

### Added
- Constants for every value the API enumerates, exported as frozen objects with a type of the same name: `ApikeyState`, `AssetState`, `BankDirection`, `CoreState`, `CoreType`, `CustomerState`, `IdentityMode`, `IdentityState`, `Locale`, `OrderSide`, `OrderState`, `OrganizationCategory`, `StakingMovementKind`, `StakingMovementState`, `StakingPositionState`, `SubscriberState`, `TradingDirection`, `TransactionDirection`, `TransactionSource`, `TransactionState`, `WalletState`, `WalletType`, `WebhookEventName` — `CreateCustomerParams.organization`, `Apikey.state`, `Subscriber.state` and `WebhookType.state` are typed with them (`CustomerSetup.choosenOrganization` stays open: `OrganizationCategory | string`)
- Typed references: wherever a method expects the uuid of something the SDK returns, it also accepts the model and sends its uuid — `UserRef` is `string | Created | Customer | Account | UserSummary | OrderUser`; assets take `AssetInput` (`string | Asset | AssetRef`); `trading.get(string | Order)`, `transaction.get(string | Transaction)`, `core.get(string | Core)`, `staking.get(string | StakingMovement)`, `staking.rewards` / `unstake(string | StakingPosition)`, `webhooks.subscribe` / `catalogItem(string | WebhookType)`, `webhooks.archive` / `reactivate` / `logs(string | Subscriber)`, `apikeys.get` / `logs(string | Apikey)`
- Types `Created`, `AssetRef`, `AssetInput`, `UserSummary`, `OrganizationSummary`, `OrganizationHub`, `OrderUser`, `OrderOrganization`, `CoreRef`; `customer.create`, `bank.credit`, `staking.stake` and `webhooks.subscribe` return a `Created`

### Changed
- `Locale` is `FR` or `EN` — `ES` and `DE` are gone: the API knows no other value (anything else falls back to `FR` on its side)
- `host` must be a bare hostname (letters, digits, `.`, `-`, `_`): credentials, query, fragment, brackets and spaces are refused
- An empty `asset` — or a model without uuid — is refused with a `TypeError` before any request, in request bodies too (`trading.buy` / `sell`, `custody.withdraw`, `staking.stake`); in the lists, `asset: null` means no filter, like `user: null`
- `Wallet.history` is typed `History | {}`: `{}` on a new wallet until its curve has been computed, as the API answers
- Documentation: the SDK's methods, types and constants — no API routes; constants instead of string literals; minimums stated with their error code, without figures

## [1.0.1] - 2026-09-16

### Changed
- `User-Agent` header is now `bitgen-sdk-nodejs/<version>` (was `bitgen-sdk/<version>`)

## [1.0.0] - 2026-09-16

### Breaking
- Targets the BITGEN API v4: no more `/api/v3` prefix, real HTTP status codes
- `BitgenError` exposes `status` (the HTTP status) and `code` (the stable error code); `service`, `module` and `apiMessage` are removed
- Requires Node.js 20 or later
- Every resource method is `async`: an invalid argument rejects the returned promise with a `TypeError` (the constructor stays synchronous)
- The 0.1.x resources are replaced by the ones below

### Added
- `customer` resource: `create` (with the `needActivation` / `notify` options), `list`, `get`, `update`
- `bank` resource: `get`, `operations`, `withdraw`, `credit`
- `custody` resource: `wallets`, `wallet`, `portfolio`, `withdraw`
- `trading` resource: `buy`, `sell`, `get`, `list`
- `transaction` resource: `list`, `get`
- `staking` resource: `providers`, `stake`, `list`, `movements`, `get`, `rewards`, `unstake`, `operations`, `portfolio`
- `core` resource: `list`, `get`
- `webhooks` resource: `activate`, `updateEndpoint`, `regenerate`, `list`, `subscribe`, `archive`, `reactivate`, `logs`, `catalog`, `catalogItem`, `verify`
- `apikeys` resource: `list`, `get`, `logs`
- `asset` resource: `list`, `get`, `tickers`, `ticker`
- `Env` (`PRODUCTION`, `SANDBOX`) and `Asset` (`BTC`, `ETH`, `USDC`, `XRP`, `SOL` — provisional list) constants, usable from JavaScript and TypeScript
- `Page<T>` and `PageParams` types for paginated lists (`{ count, items }`, `offset` / `limit`)
- `Amount` type: amounts accept `string | number` and are always sent as strings
- `Identity` type as a union discriminated on `mode` (`KycIdentity | KybIdentity`)
- `timeout` option, in seconds (default `30`, `0` disables)
- `request_timeout` / `network_error` errors (`status: 0`, native error in `cause`)
- `webhooks.verify`: HMAC verification of a received delivery (raw bytes, constant time, anti-replay window)
- `User-Agent: bitgen-sdk/<version>` header on every request
- `BitgenError.toJSON()`, and `instanceof` reliable when the ESM and CommonJS builds are both loaded

## [0.1.6] - 2026-03-22

### Changed
- Added `isSsl` config option (default `true`) for custom host mode
- Localhost default port changed from `80` to `14303`

## [0.1.5] - 2026-03-22

### Changed
- Sandbox URL updated from `api.btgn.dev` to `api.staging.btgn.dev`
- Removed `dist/` from repository (built by CI on release)

## [0.1.3] - 2026-03-11

### Changed
- `BitgenRawError` removed — `transaction.create()` now throws `BitgenError` like all other methods

### Breaking
- `BitgenRawError` is no longer exported