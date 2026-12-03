import { IdentityMode } from '../constants.js'
import type { HttpClient } from '../http.js'
import type {
  IdentityDocument,
  IdentityRef,
  IdentityRenewal,
  IdentityUpload,
  KybSurvey,
  KycSurvey,
  UserRef,
} from '../types/index.js'
import { idOf, pathSegment, requireText } from '../utils.js'

/** The fields of a document that carry a file */
const FILE_FIELDS = ['passport', 'recto', 'verso', 'residency', 'kbis', 'status', 'domiciliation', 'rbe']
/** The documents made of one file, carried by the field of their name */
const SINGLE_FILE = ['residency', 'kbis', 'status', 'domiciliation', 'rbe']
/** The answers of the KYC questionnaire the API reads as true or false */
const FLAGS = ['european_residency', 'ppe', 'ppp']

/**
 * The verification of a person (KYC) or of a business (KYB): the questionnaire, the documents, the renewal — with a
 * key or a session — and the review of the documents by the compliance of the organization, with a session only.
 */
export class IdentityResource {
  constructor(private readonly http: HttpClient) {}

  /**
   * Answers the questionnaire of a file still `CREATED` or `IN_PROGRESS`. Answers the page of the verification
   * provider to send the person to, or `null` when there is none: the documents are then sent with `upload()`.
   */
  async survey(identity: IdentityRef, answers: KycSurvey | KybSurvey): Promise<string | null> {
    if (!isObject(answers)) {
      throw new TypeError('answers must be an object: the questionnaire')
    }
    for (const flag of FLAGS) {
      const value = (answers as Record<string, unknown>)[flag]
      if (value !== undefined && typeof value !== 'boolean') {
        throw new TypeError(`answers.${flag} must be true or false`)
      }
    }
    const answer = await this.http.post<{ url?: string | null }>(`/identity/survey/${target(identity)}`, answers)
    return answer?.url ?? null
  }

  /** Sends one document of a file — once every document is sent, the file awaits the decision of the compliance */
  async upload(identity: IdentityRef, document: IdentityUpload): Promise<void> {
    checkUpload(document)
    await this.http.post(`/identity/documents/${target(identity)}`, document)
  }

  /**
   * Renews a file `VALIDATED` or `EXPIRED`. With a key, or by the compliance, the file starts again at once
   * (`reset`) and the person is no longer verified; by the person themselves, only in the 30 days before it
   * expires — otherwise the compliance is asked (`requested`).
   */
  async renew(user: UserRef, mode: IdentityMode): Promise<IdentityRenewal> {
    if (mode !== IdentityMode.KYC && mode !== IdentityMode.KYB) {
      throw new TypeError('mode must be KYC or KYB')
    }
    const answer = await this.http.patch<{ status: IdentityRenewal }>(`/identity/renew/${pathSegment(idOf(user, 'user'), 'user')}/${mode}`)
    return answer.status
  }

  /** The files of a document, in base64 — one, two for an identity card. Compliance of the organization, session only */
  async document(identity: IdentityRef, document: IdentityDocument | (string & {})): Promise<string[]> {
    this.http.requireSession('client.identity.document()')
    const answer = await this.http.get<{ data: string[] }>(`${documents(identity)}/${pathSegment(document, 'document')}`)
    return answer.data
  }

  /** Validates a step `PENDING`; the file is validated with its last step. Compliance of the organization, session only */
  async validate(identity: IdentityRef, step: IdentityDocument | (string & {}), reason?: string): Promise<void> {
    this.http.requireSession('client.identity.validate()')
    if (reason !== undefined && typeof reason !== 'string') {
      throw new TypeError('reason must be a string')
    }
    await this.review(identity, step, reason === undefined ? { action: 'validate' } : { action: 'validate', reason })
  }

  /** Rejects a step — and with it the whole file, until the compliance asks for the step again. Session only */
  async reject(identity: IdentityRef, step: IdentityDocument | (string & {}), reason: string): Promise<void> {
    this.http.requireSession('client.identity.reject()')
    await this.review(identity, step, { action: 'reject', reason: requireText(reason, 'reason') })
  }

  /** Asks for a step again: the person sends it anew, a rejected file is reopened. Session only */
  async request(identity: IdentityRef, step: IdentityDocument | (string & {}), reason: string): Promise<void> {
    this.http.requireSession('client.identity.request()')
    await this.review(identity, step, { action: 'request', reason: requireText(reason, 'reason') })
  }

  private async review(identity: IdentityRef, step: string, body: { action: string, reason?: string }): Promise<void> {
    await this.http.patch(`${documents(identity)}/${pathSegment(step, 'step')}`, body)
  }
}

function target(identity: IdentityRef): string {
  return pathSegment(idOf(identity, 'identity'), 'identity')
}

function documents(identity: IdentityRef): string {
  return `/identity/documents/${target(identity)}`
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A file the API cannot read answers an error 500: every file is checked before the request */
function checkUpload(document: unknown): void {
  if (!isObject(document)) {
    throw new TypeError('document must be an object: { mode, … } and its files')
  }
  const mode = requireText(document.mode, 'document.mode')
  const required = SINGLE_FILE.includes(mode) ? [mode] : []
  if (mode === 'identity') {
    const type = requireText(document.documentType, 'document.documentType')
    required.push(...(type === 'passport' ? ['passport'] : type === 'id' ? ['recto', 'verso'] : []))
  }
  for (const field of FILE_FIELDS) {
    const file = document[field]
    if ((file !== undefined || required.includes(field)) && !isFile(file)) {
      throw new TypeError(`document.${field} must be a file: { data, extension }, data in base64`)
    }
  }
}

function isFile(file: unknown): boolean {
  return isObject(file)
    && typeof file.data === 'string' && file.data.trim() !== ''
    && typeof file.extension === 'string' && file.extension.trim() !== ''
}
