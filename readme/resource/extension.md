# Extensions

An extension is an application of the BITGEN store an organization adds to its own: a back-office for its managers, automated trading… `client.extension` reads the catalogue and the extensions an organization installed, asks for one, and pauses, cancels or takes one up again.

**These calls cost money.** A paid extension asked for is invoiced at once, and taking one up again may invoice a new period: the [Billing](#billing) section says when.

Examples use `client`, a `BitgenClient` configured with a login and a password ([Configuration](../configuration.md#session)): asking for an extension and changing its course need a session, reading takes an API key too.

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list()` | The catalogue of the store | `Page<Extension>` |
| `get(extension)` | One extension of the catalogue | `Extension` |
| `installed(organization?)` | The extensions an organization installed | `Page<Application>` |
| `request(extension, organization?)` | Asks for an extension | `Created` |
| `activate(application)` | Takes an extension up again, or withdraws a pause or a cancellation to come | `ApplicationState \| null` |
| `suspend(application)` | Pauses an extension | `ScheduledEnding \| null` |
| `cancel(application)` | Cancels an extension | `ScheduledEnding \| null` |

TypeScript types used by this resource, exported by the package: `Extension`, `ExtensionPrice`, `ExtensionConfig`, `ExtensionRef`, `Application`, `ApplicationExtension`, `ApplicationBot`, `ApplicationRef`, `ScheduledEnding`, `Created`, `OrganizationRef`, `Page` — the constants `ApplicationState`, `ApplicationEnding`, `ExtensionState`, `ExtensionCategory` (also types).

The organization a call acts on is the one given — the scope of the client when none is. A signed-in user works on every organization they administer; an API key reads its own only.

### Billing

- **Asking for a free extension** activates it at once, and emails the owner of the organization.
- **Asking for a paid extension** leaves it `ApplicationState.PENDING`: the setup fee and the first period are invoiced to the organization, and BITGEN activates the extension once the invoice is paid. An extension priced `by: 'user'` multiplies its amount by the user quota of the plan of the organization, which needs a subscription.
- **Pausing or cancelling** while a paid period runs is scheduled at its end: the extension keeps working until then. Otherwise it applies at once.
- **Taking up a paused extension** whose paid period has ended invoices a new one, and the extension waits in `ApplicationState.PENDING` again.

## List

```
client.extension.list(): Promise<Page<Extension>>
```

Every extension of the store, the disabled ones included — `state` tells them apart. Not paginated.

```ts
import { ExtensionState } from '@bitgen/sdk'

const catalogue = await client.extension.list()

for (const extension of catalogue.items.filter((item) => item.state === ExtensionState.ENABLED)) {
  console.log(extension.label.en, extension.price.amount, extension.price.cycle)   // 'Automated trading' 350 'monthly'
}
```

### Extension

| Attribute | Type | Description |
|---|---|---|
| `uuid` | `string` | The extension |
| `state` | `ExtensionState` | `ENABLED`, or `DISABLED`: withdrawn from the store |
| `name` | `string` | Technical name, e.g. `auto-trading` |
| `category` | `ExtensionCategory` | `AI`, `CGP` or `MISC` |
| `label` | `Record<string, string>` | Name, `{ fr, en }` |
| `description` | `Record<string, string>` | Description, `{ fr, en }` |
| `config` | `ExtensionConfig` | How the BITGEN interface shows it: `version`, `url`, `access`, `logo` and `banner` (`data:` URIs) |
| `price` | `ExtensionPrice` | `setup` once, then `amount` every `cycle` (`monthly`, `yearly`… `free`), `by` the `organization` or per `user` |

## Get

```
client.extension.get(extension: ExtensionRef): Promise<Extension>
```

One extension of the catalogue, by uuid or by model. Unknown: `404 unknown_extension`.

```ts
const extension = await client.extension.get('EXTENSION_UUID')
```

## Installed

```
client.extension.installed(organization?: OrganizationRef): Promise<Page<Application>>
```

The extensions an organization installed, whatever their state. Not paginated.

```ts
import { ApplicationState } from '@bitgen/sdk'

const installed = await client.extension.installed()

for (const application of installed.items) {
  if (application.state === ApplicationState.ENABLED && application.ending) {
    console.log(application.extension.uuid, application.ending, application.endingAt)   // a pause or a cancellation to come
  }
}
```

### Application

| Attribute | Type | Description |
|---|---|---|
| `uuid` | `string` | The installed application — what `activate`, `suspend` and `cancel` take |
| `createdAt` | `number` | When it was asked for, epoch seconds |
| `state` | `ApplicationState` | `ENABLED`; `PENDING` until its invoice is paid; `SUSPENDED`, paused by the organization or at the end of an unpaid period; `LOCKED`, stopped by BITGEN — only BITGEN lifts it |
| `extension` | `ApplicationExtension` | `{ uuid, state }` of the extension — [List](#list) names it |
| `bot` | `ApplicationBot \| null` | `{ uuid, state, login }` of the bot that runs it for the organization ([Bots](bot.md)) |
| `nextPaymentAt` | `number \| null` | The end of the period paid, epoch seconds |
| `ending` | `ApplicationEnding \| null` | `SUSPEND` or `CANCEL`, asked for and not applied yet |
| `endingAt` | `number \| null` | When it applies, epoch seconds |

## Request

```
client.extension.request(extension: ExtensionRef, organization?: OrganizationRef): Promise<Created>
```

Asks for an extension of the catalogue — free, it is active at once; paid, it is invoiced and waits ([Billing](#billing)). Answers the `uuid` of the installed application.

```ts
const asked = await client.extension.request('EXTENSION_UUID')

console.log(asked.uuid)                     // 'APPLICATION_UUID'
```

An extension already installed answers `409 extension_already_installed`.

## Activate

```
client.extension.activate(application: ApplicationRef): Promise<ApplicationState | null>
```

Two cases:

- the application still works and a pause or a cancellation is scheduled: **the end is withdrawn**, and the answer is `null`;
- the application is paused: **it is taken up again**, and the answer is its new state — `ApplicationState.ENABLED`, or `ApplicationState.PENDING` when a new period has to be paid first.

```ts
const state = await client.extension.activate('APPLICATION_UUID')
```

An application still `PENDING` answers `403 application_pending_locked`, one stopped by BITGEN `403 application_locked`, one active with nothing scheduled `409 application_not_activable`, and one whose cancellation is under way `412 extension_cancel_in_progress`.

## Suspend

```
client.extension.suspend(application: ApplicationRef): Promise<ScheduledEnding | null>
```

Pauses an application. While a paid period runs, the pause is scheduled at its end and the answer says when — `{ ending: 'SUSPEND', endingAt }`; otherwise it applies at once and the answer is `null`.

```ts
const ending = await client.extension.suspend('APPLICATION_UUID')

console.log(ending?.endingAt ?? 'paused now')
```

Only an active application can be paused (`409 application_not_suspendable`), and not once its cancellation is scheduled (`412 extension_cancel_scheduled`).

## Cancel

```
client.extension.cancel(application: ApplicationRef): Promise<ScheduledEnding | null>
```

Cancels an application, the same way: at the end of the paid period when one runs, at once otherwise. A cancellation replaces a pause scheduled before it.

```ts
const ending = await client.extension.cancel('APPLICATION_UUID')
```

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | Code | Meaning |
|---|---|---|
| `400` | `required_index_missing::extension` | `request`: no extension given |
| `403` | `forbidden_permission` | The caller does not hold the right this call needs in this organization |
| `403` | `identity_not_verified` | The identity file of the caller is not validated, and this organization asks for it |
| `403` | `application_pending_locked` | The application awaits the payment of its invoice |
| `403` | `application_locked` | The application was stopped by BITGEN |
| `404` | `unknown_extension` | No such extension |
| `404` | `unknown_application` | No such installed application |
| `404` | `unknown_organization` | No such organization |
| `409` | `extension_already_installed` | `request`: the organization has it already |
| `409` | `application_not_activable` | `activate`: active, with nothing scheduled to withdraw |
| `409` | `application_not_suspendable` | `suspend`: the application is not active |
| `410` | `organization_closed` | With a session: the organization is closed |
| `412` | `application_not_app` | `activate`, `suspend`, `cancel`: the uuid is the one of the connectors of the organization, not of an installed extension |
| `412` | `organization_without_owner` | The organization has no owner to invoice |
| `412` | `organization_without_subscription` | `request`, `activate`: an extension priced per user needs a subscription |
| `412` | `organization_without_address` | `activate`: invoicing a new period needs the address of the organization |
| `412` | `plan_users_quota_missing` | `request`, `activate`: the plan of the organization carries no user quota |
| `412` | `extension_cancel_in_progress` | `activate`: the cancellation is under way |
| `412` | `extension_cancel_scheduled` | `suspend`: a cancellation is scheduled already |

## Related

- [Connectors](core.md) — the other half of what an organization installs: its bank, exchange, custodian…
- [Bots](bot.md) — the bot an extension runs for the organization
- [Automated trading](autotrading.md) — the extension `auto-trading`, once installed
- [Errors](../errors.md)
