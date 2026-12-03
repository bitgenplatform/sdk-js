# Transactions

The transaction journal is the unified record of the fiat and crypto movements of your organization: bank deposits and withdrawals, custody deposits and withdrawals, and the internal legs of sales and staking. Transactions are created by the platform — never through the API — and referenced by the other resources: `bank.withdraw` and `custody.withdraw` return the uuid of the transaction they create. `client.transaction` lists and reads them, with an API key or a session; and, with the session of its compliance, decides on a transaction the analysis held — **with real effects**: funds credited, sent, refunded or seized, emails. The journal is about what your customers move: the transactions of your **bots** are left out of it ([Bots](bot.md)).

Examples use `client`, a configured `BitgenClient` ([Configuration](../configuration.md)).

![The lifecycle of a transaction: the compliance analysis, the nominal path of an incoming and of an outgoing transaction, the hold, the freeze, the refusal and the seizure](../media/transaction-lifecycle.svg)

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list(params?)` | Lists the transactions of your organization | `Page<Transaction>` |
| `get(transaction)` | Reads one transaction, by uuid or reference | `Transaction` |
| `validate(transaction)` | Clears a transaction `PENDING` or `FROZEN` | `void` |
| `complete(transaction)` | Ends a withdrawal `TRANSFERING` | `void` |
| `freeze(transaction)` | Holds a transaction `PENDING` | `void` |
| `fail(transaction, refund?)` | Refuses it, and refunds the customer | `void` |
| `seize(transaction, destination)` | Seizes a transaction `FROZEN` | `void` |
| `escalate(transaction)` | Hands it to the hierarchy, by email | `void` |
| `request(transaction)` | Asks the hierarchy for its opinion, by email | `void` |

TypeScript types of this resource, exported by the package: `TransactionAlert`, `Transaction`, `TransactionListParams`, `TransactionRefund`, `TransactionSeizure`, `BankSeizure`, `CustodySeizure` — the constants `TransactionState`, `TransactionSource`, `TransactionDirection` (also types) — plus the shared `UserRef`, `UserSummary`, `OrganizationSummary`, `OrganizationHub`, `AssetInput`, `Page`.

## List

```
client.transaction.list(params?: TransactionListParams): Promise<Page<Transaction>>
```

| Parameter | Type | Description |
|---|---|---|
| `params.user` | `UserRef` | Only the transactions of this customer (uuid or model; unknown → `404 unknown_user`) |
| `params.status` | `TransactionState` | Only this state: `TransactionState.ANALYZING`, `PENDING`, `COMPLETED`, `FROZEN`, `FAILED`, `TRANSFERING` or `SEIZED` — anything else → `400 invalid_transaction_state` |
| `params.source` | `TransactionSource` | `TransactionSource.BANK` or `TransactionSource.CUSTODY` |
| `params.direction` | `TransactionDirection` | `TransactionDirection.IN` or `TransactionDirection.OUT` |
| `params.asset` | `AssetInput` | Only this asset, by ISO code (`Asset.ETH`), uuid or model |
| `params.offset`, `params.limit` | `number` | [Pagination](../concepts.md#pagination) — `limit` up to 100 on this list |

```ts
import { Asset, TransactionDirection, TransactionSource, TransactionState } from '@bitgen/sdk'

const { count, items } = await client.transaction.list({
  user: 'CUSTOMER_UUID',
  status: TransactionState.PENDING,
  source: TransactionSource.CUSTODY,
  direction: TransactionDirection.IN,
  asset: Asset.ETH,
  offset: 0,
  limit: 100,
})

for (const transaction of items) {
  console.log(transaction.direction, transaction.asset, transaction.amount, transaction.state)
}
```

Returns a page of `Transaction`.

## Get

```
client.transaction.get(transaction: string | Transaction): Promise<Transaction>
```

`transaction` is the uuid of the transaction, its `reference`, or a `Transaction` of `list()`.

```ts
import { TransactionState } from '@bitgen/sdk'

const { transaction } = await client.bank.withdraw('CUSTOMER_UUID', { amount: '50.00' })

const withdrawal = await client.transaction.get(transaction)
console.log(withdrawal.state === TransactionState.PENDING)   // true
```

Returns a `Transaction`:

| Field | Description |
|---|---|
| `uuid` | The transaction |
| `state` | `TransactionState.ANALYZING`, `PENDING`, `COMPLETED`, `FROZEN`, `FAILED`, `TRANSFERING` or `SEIZED` — the cycle is below the table |
| `source` | `TransactionSource.BANK` (EUR) or `TransactionSource.CUSTODY` (crypto) |
| `direction` | `TransactionDirection.IN` or `TransactionDirection.OUT` |
| `asset` | The asset iso — `EUR` for bank transactions |
| `amount` | The amount, in that asset (a number — for crypto, the exact amount is the string held by the custody wallet) |
| `eurValue` | EUR value when recorded, or `null` |
| `reference` | The reference, or `null` |
| `credited` | For an incoming transaction: `true` once the EUR account or the wallet has actually been credited, right after `COMPLETED` |
| `silent` | `true` for an internal leg (staking, sale) that is not an operation of the customer |
| `data` | Additional context set by the platform (compliance details, internal flags) — varies with the transaction, not needed for an integration |
| `createdAt`, `updatedAt` | Epoch seconds |
| `owner` | The customer, a `UserSummary`: `{ uuid, state, login, account: { firstname, lastname, fin } }` — a `UserRef` — or `null` |
| `assignee` | The compliance officer assigned while the transaction is on hold (`PENDING`, `FROZEN`), same shape as `owner`; `null` otherwise |
| `organization` | `OrganizationSummary` with its `hub`: `{ uuid, state, name, hub }` — `hub` is the hub the organization belongs to (`OrganizationHub`, `{ uuid, name }`, or `null`) — or `null` |
| `alert` | The compliance alert attached to the transaction (`TransactionAlert`), or `null`: `uuid`, `state` (`OPEN`, `RESOLVED`, `DISMISSED`, `DECLARATED`, `CONFIRMED`), `severity` (`SUCCESS`, `WARNING`, `CRITICAL`), `type` (`KYT`, `KYC_EXPIRE`, `SUSPICIOUS_ACTIVITY`, `AML`, `SANCTIONS`), `description`, `confidence` (confidence of the analysis, 0–100), `recommendation` (suggested action), `factors` (elements that weighed in the analysis), `sources` (the observations analysed), `history` (state changes of the alert), `incidentKey` (groups the alerts of a same incident), `createdAt`, `updatedAt`, `user` (the customer), `assignee` (the compliance officer), `organization` |

An unknown uuid or reference, or a transaction outside your organization, answers `404 unknown_transaction`.

Every transaction is born `ANALYZING`, the compliance analysis — the internal legs too. A clean verdict sends an incoming transaction to `COMPLETED`, then the EUR account or the wallet is credited; an outgoing one to `TRANSFERING` — the wire or the on-chain send executes — then `COMPLETED` at its confirmation. An alert, or a crypto deposit on a frozen wallet, holds it in `PENDING`: an `alert` is attached and the compliance of your organization becomes the `assignee`. The compliance then freezes it (`PENDING` → `FROZEN`), validates it (`PENDING` or `FROZEN` → `COMPLETED` for an incoming transaction, `TRANSFERING` for an outgoing one; the alert is `RESOLVED`), refuses it (`PENDING` or `FROZEN` → `FAILED`) or seizes it (`FROZEN` → `SEIZED`); an execution that fails also ends `FAILED` (`TRANSFERING` → `FAILED`). `COMPLETED`, `FAILED` and `SEIZED` are terminal. A failed incoming transaction was never credited; a failed outgoing one releases its reserve or re-credits the wallet. Two exceptions appear in the list: a crypto deposit that failed on chain is recorded `FAILED` right away, and the return or the seizure of a refused or seized deposit is a separate outgoing transaction, born `TRANSFERING`. The internal legs (`silent`) go through the analysis like the others and send no event.

## Validate

```
client.transaction.validate(transaction: string | Transaction): Promise<void>
```

Clears a transaction `PENDING` or `FROZEN`: **the funds move** — a deposit becomes `COMPLETED` and is credited, a withdrawal becomes `TRANSFERING` and leaves —, and the open alert of the transaction is closed.

Needs a session of the compliance of the customer of the transaction — the administrators and the compliance administrators of the organization, and a compliance officer for the customers of its branch ([Configuration](../configuration.md#session)); a client built on an API key gets a `TypeError` before any request. `transaction` is its uuid or a model — the reference is not accepted here.

```ts
await client.transaction.validate('TRANSACTION_UUID')
```

## Complete

```
client.transaction.complete(transaction: string | Transaction): Promise<void>
```

Ends a withdrawal `TRANSFERING` whose transfer went through: `COMPLETED`.

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.complete('TRANSACTION_UUID')
```

## Freeze

```
client.transaction.freeze(transaction: string | Transaction): Promise<void>
```

Holds a transaction `PENDING`: `FROZEN`. The compliance administrators of your organization are emailed.

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.freeze('TRANSACTION_UUID')
```

## Fail

```
client.transaction.fail(transaction: string | Transaction, refund?: TransactionRefund): Promise<void>
```

Refuses a transaction `PENDING` or `FROZEN`: `FAILED`, and the customer is refunded — a deposit sent back, a withdrawal released. **For a bank deposit, the account given replaces the bank details of the customer** before the refund is sent there — even when the decision then loses to another one (`409 transaction_already_decided`). On any other transaction, or for a customer without bank details, it is ignored.

| Parameter | Type | Description |
|---|---|---|
| `refund` | `TransactionRefund` | `{ iban?, bic?, bank? }` — for a bank deposit, the account it is refunded to; any other field is refused before any request, and a field left `null` is left out. Leave it out to refund the account on file |

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.fail('TRANSACTION_UUID', { iban: 'FR7630006000011234567890189', bic: 'AGRIFRPP' })
```

## Seize

```
client.transaction.seize(transaction: string | Transaction, destination: TransactionSeizure): Promise<void>
```

Seizes a transaction `FROZEN`: `SEIZED`, and **the funds go to the destination given** — a crypto seizure takes deposits only (`422 custody_seizure_deposit_only`). The SDK refuses before any request a destination that is neither a whole bank account nor an address, mixes the two, or carries another field; the API checks the IBAN (`422 invalid_iban`) and the address for the asset.

| Parameter | Type | Description |
|---|---|---|
| `destination` | `TransactionSeizure` | A bank account — `{ iban, beneficiary, reference, bic?, bank? }` — for a bank transaction, or an address — `{ address, tag? }` — for a crypto deposit; never both |

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.seize('TRANSACTION_UUID', {
  iban: 'FR7630006000011234567890189',
  beneficiary: 'Trésor public',
  reference: 'SEIZURE-2026-12',
})
```

## Escalate

```
client.transaction.escalate(transaction: string | Transaction): Promise<void>
```

Hands a transaction `PENDING` or `FROZEN` to a compliance administrator above the customer — the owner when there is none —, who is emailed. Its state does not change; one already with a compliance administrator, an administrator or the owner answers `409 transaction_already_escalated`, and `422 transaction_no_compliance_admin_available` when nobody can take it.

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.escalate('TRANSACTION_UUID')
```

## Request

```
client.transaction.request(transaction: string | Transaction): Promise<void>
```

Asks a compliance administrator, an administrator or the owner above the customer for their opinion, by email. Its state does not change; the same refusals as `escalate`.

The same session and the same `transaction` as `validate`.

```ts
await client.transaction.request('TRANSACTION_UUID')
```

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `invalid_transaction_state` | `status` is not one of the transaction states |
| `404` | `unknown_user` | `list`: unknown `user` |
| `404` | `unknown_asset` | `list`: unknown `asset` |
| `403` | `not_compliance` | A decision: the caller is not the compliance of the customer |
| `404` | `unknown_transaction` | Unknown uuid or reference, or outside your organization |
| `409` | `transaction_already_decided` | A decision: the transaction was decided in the meantime |
| `409` | `transaction_already_escalated` | `escalate`, `request`: the transaction is already with a compliance administrator, an administrator or the owner |
| `422` | `invalid_transition` | A decision: the transaction is not in the state the action needs |
| `422` | `transaction_no_compliance_admin_available` | `escalate`, `request`: nobody can take the transaction |
| `422` | `invalid_iban` | `fail`, `seize`: the IBAN is not valid |
| `422` | `custody_seizure_deposit_only` | `seize`: a crypto withdrawal is not seized |
| `422` | `seizure_target_invalid` | `seize`: the address is not one of the network of the asset |
| `422` | `seizure_target_tag_required` | `seize`: the network asks for a `tag` |
| `422` | `custody_seizure_wallet_unresolved` | `seize`: the wallet of the crypto deposit cannot be found |
| `422` | `custody_seizure_org_unresolved` | `seize`: the organization of the wallet of the crypto deposit cannot be found |
| `503` | `custody_address_unverifiable` | `seize`: the address could not be checked right now |

## Related

- [Bank accounts](bank.md) — EUR withdrawals return a transaction uuid
- [Custody wallets](custody.md) — on-chain withdrawals return a transaction uuid
- [Pagination](../concepts.md#pagination) — `limit` up to 100 on this list
- [Webhooks](webhooks.md) — `bank.transaction`, `custody.transaction`, `alert.opened`, `alert.status`
