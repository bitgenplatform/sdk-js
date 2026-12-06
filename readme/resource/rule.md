# Compliance rules

BITGEN analyses the operations of your customers against regulatory knowledge: the compliance rules of your organization. Each rule is a label and a content — a statement the analysis can apply to a real case —, a weight, the kinds of operations it applies to, and two switches: enabled or disabled, pinned or not. `client.rule` lists the rules of the organization, reads one, creates one, changes one, and imports the rules of PDF documents.

Examples use `client`, a `BitgenClient` configured with an API key ([Configuration](../configuration.md)): every method takes a key or a session.

- **How the analysis reads them**: the pinned rules, and up to 20 rules found by meaning among the others — matched on their label and the first 500 characters of their content, and on the kinds of the operation —, the heaviest first, **until 20 000 characters**: label, content and 16 characters per rule. The analysis stops at the first rule that does not fit in what is left: a rule longer than that would never be read and, the heaviest, would keep every other out — so the SDK refuses a label and a content of more than 19 984 characters together. Put the essence of a rule at its start. A pinned rule is not read for certain either: it takes its place among the others, by weight. A change reaches the analysis within moments.
- **The rules of the organization only**: the rules of its hub and the rules of BITGEN feed its analysis too, yet are neither listed nor changed here — reading or changing one answers `404 rule_not_found`.
- **Who, with a session**: every role from employee up, `ROLE_APP` aside, lists and reads the rules; the administrators and the compliance administrators create, change and import them — and the administrators and owners of the hub of the organization. The owner of the organization reads them, without changing them. **With a key**: the rights in [API keys › Rights](apikeys.md#rights).

## Methods

| Method | What it does | Returns |
|---|---|---|
| `list(params?)` | Lists the rules of the organization, the heaviest first | `Page<Rule>` |
| `get(rule)` | One rule | `Rule` |
| `create(params)` | Creates a rule | `Created` |
| `update(rule, params)` | Changes the fields given, and only them | `void` |
| `import(files)` | Queues PDF documents whose rules BITGEN extracts | `RuleImport` |

TypeScript types used by this resource, exported by the package: `Rule`, `RuleOrganization`, `RuleRef`, `RuleListParams`, `CreateRuleParams`, `UpdateRuleParams`, `RuleImportFile`, `RuleImport`, `Created`, `Page` — the constant `RuleState` (also a type).

## List

```
client.rule.list(params?: RuleListParams): Promise<Page<Rule>>
```

The rules of the organization of the scope, the heaviest first. Two rules of the same weight come in no set order: from one call to the next, a page may repeat one and skip another — read the whole list before relying on a page. Filters: `params` — `state` (`RuleState.ENABLED` or `RuleState.DISABLED`), `pinned` (a boolean), `offset`, `limit` (10 when not given, up to 50). Without `state`, the rules an [import](#import) is still extracting are listed too, `PENDING`.

```ts
import { RuleState } from '@bitgen/sdk'

const { count, items } = await client.rule.list({ state: RuleState.ENABLED, limit: 50 })

for (const rule of items) {
  console.log(rule.weight, rule.pinned, rule.label, rule.kindAffinity)   // 200 true 'High-risk countries' ['KYC', 'KYB']
}
```

Each rule carries `uuid`, `updatedAt`, `createdAt` (epoch seconds), `state`, `organization` (`RuleOrganization`: `uuid`, `hub` — `{ uuid, name }` or `null` —, `name`), `hub` (`null` on a rule of the organization), `label`, `content`, `weight`, `pinned`, and `kindAffinity` — the kinds of operations the rule applies to, uppercase; empty, every kind. The analysis looks today for `KYC` or `KYB` on an identity file, and for `AML`, `KYT`, `TX` and `MICA` on a deposit or a withdrawal: a rule of other kinds only — `OFAC`, which an import may give — is not found by meaning; pin it, or leave its kinds empty. A `PENDING` rule has the name of its file as `label`, an empty `content` and a `weight` of 0.

## Get

```
client.rule.get(rule: RuleRef): Promise<Rule>
```

`rule` is the uuid of the rule, or the model — a `Rule`, or the `Created` of `create()`. An unknown rule answers `404 unknown_rule`; a rule of another organization, of a hub or of BITGEN, `404 rule_not_found`; a `PENDING` rule, `422 rule_extraction_in_progress`.

## Create

```
client.rule.create(params: CreateRuleParams): Promise<Created>
```

Creates a rule in the organization of the scope; it reaches the analysis within moments when it is `ENABLED`. `params`:

| Field | Required | Description |
|---|---|---|
| `label` | yes | A non-empty string of at most 150 characters — `"0"` passes, and the API answers `400 required_index_missing::label`, reading it as empty |
| `content` | yes | A non-empty string — with the label, at most 19 984 characters; `"0"` answers `400 required_index_missing::content` |
| `weight` | no | A whole number from -2147483648 to 2147483647 — 100 when not given. An import gives 50, 100, 150 or 200 |
| `kindAffinity` | no | An array of non-empty strings, put in uppercase by the API — empty, or not given: every kind |
| `state` | no | `RuleState.ENABLED` when not given, or `RuleState.DISABLED` |
| `pinned` | no | A boolean, `false` when not given |

```ts
const { uuid } = await client.rule.create({
  label: 'High-risk countries',
  content: 'Refuse to enter into a relationship with a customer resident in a jurisdiction the FATF calls to act against.',
  weight: 200,
  kindAffinity: ['KYC', 'KYB'],
  pinned: true,
})
```

A value outside these is refused before any request (`TypeError`).

## Update

```
client.rule.update(rule: RuleRef, params: UpdateRuleParams): Promise<void>
```

Changes the fields given, and only them — at least one, else `TypeError`: switch the state or the pin of a rule alone, from the list. The fields and their limits are those of `create` — the SDK checks what it is given: a new label alone is not weighed against the content the rule already has; a rule still `PENDING` answers `422 rule_extraction_in_progress`.

```ts
await client.rule.update('RULE_UUID', { state: RuleState.DISABLED })
await client.rule.update('RULE_UUID', { pinned: false })
```

## Import

```
client.rule.import(files: Array<string | RuleImportFile>): Promise<RuleImport>
```

Hands PDF documents — internal policies, a risk classification — to BITGEN, which extracts their rules. Each file is the base64 of a PDF, a `data:` URI (the SDK takes its prefix off), or `{ name, content }`: `name` labels the rule of the document while it is extracted — a file without a name is named `bulk-<its rank>.pdf`, from `bulk-0.pdf`. **The call only queues the import** and resolves at once with `{ status: 'queued', count, jobs }`: `count` is the number of documents — not of rules —, `jobs` the identifiers of the extraction tasks, which no call reads. Each document is then read and its rules written within seconds to minutes:

- Right away, each document gets a `PENDING` rule of its own, its `label` the name of the file: listed, yet neither read nor changed.
- Once extracted, that rule is deleted — reading it then answers `404 unknown_rule` — and replaced by the rules of the document — new uuids, `ENABLED`, not pinned, of weight 50, 100, 150 or 200, their label cut to 150 characters. **They reach the analysis at once, unread by anyone**: review them, and disable those you do not want.
- When the extraction fails, the `PENDING` rule disappears and nothing else tells it: an import whose rule vanished without new rules failed. A long document may fail where a shorter one passes: split it.

```ts
const { count, jobs } = await client.rule.import([
  'BASE64_OF_THE_PDF',
  { name: 'aml-policy.pdf', content: 'data:application/pdf;base64,BASE64_OF_THE_PDF' },
])
```

Refused before any request (`TypeError`): no file or more than 10, an empty file, a `data:` URI that is not in base64, a file larger than 5 MiB once decoded, a name empty or longer than 150 characters, two files of the same name — the API would keep the second only —, and **an import larger than the 20 MiB a request may carry**, about 15 MiB of PDF, base64 weighing a third more: split it into several imports. A large import takes time to send: give the client a longer `timeout` ([Configuration](../configuration.md)) if it may need more than 30 seconds.

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `required_index_missing::label` | `create`: `label` is `"0"`, read as empty |
| `400` | `required_index_missing::content` | `create`: `content` is `"0"`, read as empty |
| `403` | `identity_not_verified` | With a session: the organization asks for a validated identity file and the person has none |
| `404` | `unknown_rule` | `get`, `update`: no such rule |
| `404` | `rule_not_found` | `get`, `update`: the rule is not one of the organization |
| `410` | `organization_closed` | With a session: the organization is closed |
| `422` | `rule_extraction_in_progress` | `get`, `update`: the rule is `PENDING`, an import is extracting it |
| `422` | `invalid_base64` | `import`: a file is not valid base64 |
| `422` | `invalid_file_type` | `import`: a file is not a PDF |

## Related

- [Compliance alerts](alert.md) — what the analysis raises when an operation looks suspicious
- [Transactions](transaction.md) — the operations the analysis reads
- [API keys › Rights](apikeys.md#rights) — the rights a key needs to read and to write the rules
- [Errors](../errors.md)
