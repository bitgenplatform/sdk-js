export type { RuleState } from '../constants.js'
import type { RuleState } from '../constants.js'
import type { Created, OrganizationHub, PageParams } from './index.js'

/** The states a rule is given or filtered on — `PENDING` is the API's own, while an import extracts the rule */
type RuleSetState = Exclude<RuleState, 'PENDING'>

/** The organization a rule belongs to — `{ uuid, hub, name }` */
export interface RuleOrganization {
  uuid: string
  /** The hub of the organization, `null` when it has none */
  hub: OrganizationHub | null
  name: string
}

/**
 * A compliance rule of the organization (`client.rule`): a piece of regulatory knowledge the analysis of the
 * operations of the customers reads. Timestamps are epoch seconds.
 */
export interface Rule {
  uuid: string
  updatedAt: number
  createdAt: number
  /** `PENDING` while an import extracts the rule: its label is the name of the file, its content empty */
  state: RuleState
  /** The organization the rule belongs to */
  organization: RuleOrganization | null
  /** Never set on a rule of the organization */
  hub: OrganizationHub | null
  /** At most 150 characters */
  label: string
  content: string
  /** The heavier rules are read first by the analysis, and listed first */
  weight: number
  /** Offered to every analysis of the organization, not only to those it matches by meaning */
  pinned: boolean
  /** The kinds of operations the rule applies to, uppercase — the analysis looks today for `KYC`, `KYB`, `AML`, `KYT`, `TX`, `MICA`; empty: every kind */
  kindAffinity: string[]
}

/** A rule as accepted by every method expecting one: its uuid, or the model (the `Created` of `create()` too) */
export type RuleRef = string | Rule | Created

/** The filters of `client.rule.list()` */
export interface RuleListParams extends PageParams {
  state?: RuleSetState
  pinned?: boolean
}

/** A new rule (`client.rule.create()`) — `label` and `content` are required */
export interface CreateRuleParams {
  /** A non-empty string of at most 150 characters */
  label: string
  /** A non-empty string — with the label, at most 19 984 characters: the analysis reads at most 20 000 characters of rules */
  content: string
  /** A whole number, `100` when not given */
  weight?: number
  /** `[]` when not given: the rule applies to every kind */
  kindAffinity?: string[]
  /** `ENABLED` when not given */
  state?: RuleSetState
  /** `false` when not given */
  pinned?: boolean
}

/** The changes of `client.rule.update()`: only the fields given change — at least one */
export type UpdateRuleParams = Partial<CreateRuleParams>

/** A PDF to import (`client.rule.import()`) with its name, which labels its rule while it is extracted */
export interface RuleImportFile {
  /** A non-empty string of at most 150 characters, unique in the import */
  name: string
  /** The PDF in base64, or a `data:` URI */
  content: string
}

/** What `client.rule.import()` answers: the import is queued, the rules come later */
export interface RuleImport {
  status: 'queued'
  /** The number of files queued — not of rules */
  count: number
  /** The identifiers of the extraction tasks, one per file: no call reads them */
  jobs: string[]
}
