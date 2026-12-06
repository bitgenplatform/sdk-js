import type { HttpClient } from '../http.js'
import type { Created, CreateRuleParams, Page, Rule, RuleImport, RuleImportFile, RuleListParams, RuleRef, UpdateRuleParams } from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/** `label` is a `varchar(150)` column */
const LABEL_MAX = 150
/** The analysis reads at most 20 000 characters of rules, 16 of them per rule besides its label and its content */
const KNOWLEDGE_MAX = 20_000
const KNOWLEDGE_PER_RULE = 16
/** `weight` is a signed integer column */
const WEIGHT_MIN = -2_147_483_648
const WEIGHT_MAX = 2_147_483_647
/** What the API accepts in one import, and what a request may carry through the proxy */
const FILES_MAX = 10
const FILE_MAX_BYTES = 5 * 1024 * 1024
const BODY_MAX_BYTES = 20 * 1024 * 1024
const STATES = ['ENABLED', 'DISABLED']
const DATA_URI = /^data:([^,]*),/
const SPACES = /\s/g

/**
 * `/intelligence/rule` — the compliance rules of the organization, the knowledge its analysis reads. A key or a session:
 * `intelligence.read` lists and reads, `intelligence.write` creates, changes and imports.
 */
export class RuleResource {
  constructor(private readonly http: HttpClient) {}

  /** The rules of the organization of the scope, the heaviest first */
  async list(params: RuleListParams = {}): Promise<Page<Rule>> {
    const { state, pinned, ...page } = params
    return await this.http.get('/intelligence/rule', {
      ...page,
      state: state === undefined ? undefined : ruleState(state),
      pinned: pinned === undefined ? undefined : flag(pinned),
      organization: this.http.scope,
    })
  }

  /** One rule of the organization */
  async get(rule: RuleRef): Promise<Rule> {
    return await this.http.get(this.path(rule))
  }

  /** Creates a rule in the organization of the scope */
  async create(params: CreateRuleParams): Promise<Created> {
    if (params === null || typeof params !== 'object') {
      throw new TypeError('params must be an object with label and content')
    }
    if (params.label === undefined || params.content === undefined) {
      throw new TypeError('label and content are required')
    }
    return await this.http.post('/intelligence/rule', { ...fields(params), organization: this.http.scope })
  }

  /** Changes the fields given, and only them */
  async update(rule: RuleRef, params: UpdateRuleParams): Promise<void> {
    const path = this.path(rule)
    const body = params === null || typeof params !== 'object' ? {} : fields(params)
    if (Object.keys(body).length === 0) {
      throw new TypeError('update needs at least one of label, content, weight, kindAffinity, state and pinned')
    }
    await this.http.put(path, body)
  }

  /** Queues PDFs whose rules BITGEN extracts — base64, a `data:` URI, or `{ name, content }` */
  async import(files: Array<string | RuleImportFile>): Promise<RuleImport> {
    const body = { files: importFiles(files), organization: this.http.scope }
    if (new TextEncoder().encode(JSON.stringify(body)).length > BODY_MAX_BYTES) {
      throw new TypeError('the import is larger than the 20 MiB a request may carry: split it into several imports')
    }
    return await this.http.post('/intelligence/rule/bulk', body)
  }

  private path(rule: RuleRef): string {
    return `/intelligence/rule/${pathSegment(idOf(rule, 'rule'), 'rule')}`
  }
}

/** The fields of a rule to send, each checked — those not given are left out */
function fields(params: UpdateRuleParams): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (params.label !== undefined) body.label = text(params.label, 'label', LABEL_MAX)
  if (params.content !== undefined) body.content = text(params.content, 'content')
  if (params.weight !== undefined) body.weight = weight(params.weight)
  if (params.kindAffinity !== undefined) body.kindAffinity = kinds(params.kindAffinity)
  if (params.state !== undefined) body.state = ruleState(params.state)
  if (params.pinned !== undefined) body.pinned = flag(params.pinned)
  const size = length(body.label) + length(body.content) + KNOWLEDGE_PER_RULE
  if (size > KNOWLEDGE_MAX) {
    throw new TypeError(`label and content must not exceed ${KNOWLEDGE_MAX - KNOWLEDGE_PER_RULE} characters together: the analysis reads at most ${KNOWLEDGE_MAX} characters of rules`)
  }
  return body
}

function text(value: unknown, name: string, max?: number): string {
  if (typeof value !== 'string' || value.trim() === '' || (max !== undefined && length(value) > max)) {
    throw new TypeError(max === undefined ? `${name} must be a non-empty string` : `${name} must be a non-empty string of at most ${max} characters`)
  }
  return value
}

function length(value: unknown): number {
  return typeof value === 'string' ? [...value].length : 0
}

function weight(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < WEIGHT_MIN || value > WEIGHT_MAX) {
    throw new TypeError(`weight must be a whole number from ${WEIGHT_MIN} to ${WEIGHT_MAX}`)
  }
  return value
}

function kinds(value: unknown): string[] {
  // Array.from fills the holes of a sparse array with undefined: `some` and `map` would skip them
  const kinds: unknown[] = Array.isArray(value) ? Array.from(value) : []
  if (!Array.isArray(value) || kinds.some((kind) => typeof kind !== 'string' || kind.trim() === '')) {
    throw new TypeError('kindAffinity must be an array of non-empty strings')
  }
  return kinds as string[]
}

function ruleState(value: unknown): string {
  if (typeof value !== 'string' || !STATES.includes(value)) {
    throw new TypeError('state must be ENABLED or DISABLED')
  }
  return value
}

function flag(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    throw new TypeError('pinned must be a boolean')
  }
  return value
}

/** The files of an import, checked one by one: what the API refuses, refused before any request */
function importFiles(files: unknown): Array<string | RuleImportFile> {
  if (!Array.isArray(files) || files.length === 0 || files.length > FILES_MAX) {
    throw new TypeError(`files must be an array of 1 to ${FILES_MAX} PDF`)
  }
  const names = new Set<string>()
  return Array.from(files, (file: unknown, index) => {
    const named = file !== null && typeof file === 'object'
    const name = named ? (file as Partial<RuleImportFile>).name : `bulk-${index}.pdf`
    const content = pdf(named ? (file as Partial<RuleImportFile>).content : file, index)
    if (typeof name !== 'string' || name.trim() === '' || length(name) > LABEL_MAX) {
      throw new TypeError(`files[${index}].name must be a non-empty string of at most ${LABEL_MAX} characters`)
    }
    if (names.has(name)) {
      throw new TypeError(`files[${index}]: two files are named ${name} — a file without a name is named bulk-<its rank>.pdf`)
    }
    names.add(name)
    return named ? { name, content } : content
  })
}

/** A PDF in base64, its `data:` prefix taken off, neither empty nor larger than 5 MiB once decoded */
function pdf(value: unknown, index: number): string {
  if (typeof value !== 'string') {
    throw new TypeError(`files[${index}] must be a PDF in base64, a data: URI, or { name, content }`)
  }
  const uri = DATA_URI.exec(value)
  if (uri !== null && !uri[1].endsWith(';base64')) {
    throw new TypeError(`files[${index}] is a data: URI that is not in base64`)
  }
  const content = uri === null ? value : value.slice(uri[0].length)
  const digits = content.replace(SPACES, '')
  if (digits === '') {
    throw new TypeError(`files[${index}] is empty`)
  }
  const padding = digits.endsWith('==') ? 2 : digits.endsWith('=') ? 1 : 0
  if (Math.floor((digits.length * 3) / 4) - padding > FILE_MAX_BYTES) {
    throw new TypeError(`files[${index}] is larger than 5 MiB`)
  }
  return content
}
