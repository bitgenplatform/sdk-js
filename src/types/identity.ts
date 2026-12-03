export type {
  BusinessActivity,
  CryptoExperience,
  IdentityDocument,
  IdentityDocumentType,
  IdentityRenewal,
  IncomeSource,
  NetIncome,
} from '../constants.js'
import type {
  BusinessActivity,
  CryptoExperience,
  IdentityDocumentType,
  IncomeSource,
  NetIncome,
} from '../constants.js'
import type { Identity } from './customer.js'
import type { UserRef } from './index.js'

/** The KYC questionnaire of a person — the API judges the values, the constants list the ones it knows */
export interface KycSurvey {
  source_income: IncomeSource | (string & {})
  net_income: NetIncome | (string & {})
  experience: CryptoExperience | (string & {})
  /** Default `false` */
  european_residency?: boolean
  /** Politically exposed person — default `false` */
  ppe?: boolean
  /** Relative of a politically exposed person — default `false` */
  ppp?: boolean
}

/** The KYB questionnaire of a business */
export interface KybSurvey {
  activity: BusinessActivity | (string & {})
}

/** A file sent with a document: PNG, JPEG or PDF, its content in base64 */
export interface IdentityFile {
  /** The content of the file, in base64 — without a `data:` prefix */
  data: string
  /** `png`, `jpg`, `jpeg` or `pdf`, matching the content */
  extension: 'png' | 'jpg' | 'jpeg' | 'pdf' | (string & {})
}

/** One document of an identity file and its files — `mode` names the document, a field of the same name carries the file */
export type IdentityUpload =
  | { mode: 'identity', documentType: typeof IdentityDocumentType.PASSPORT, passport: IdentityFile }
  | { mode: 'identity', documentType: typeof IdentityDocumentType.ID, recto: IdentityFile, verso: IdentityFile }
  | { mode: 'residency', residency: IdentityFile }
  | { mode: 'kbis', kbis: IdentityFile }
  | { mode: 'status', status: IdentityFile }
  | { mode: 'domiciliation', domiciliation: IdentityFile }
  | { mode: 'rbe', rbe: IdentityFile }

/**
 * An identity file as accepted by `client.identity`: the uuid of a person or one of their models — their KYC file —
 * or the uuid of a file or an `Identity` — a KYC file, or the KYB file of a business (`business[].identity`)
 */
export type IdentityRef = UserRef | Identity
