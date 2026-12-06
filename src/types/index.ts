import type { Env } from '../constants.js'
import type { Asset as AssetModel } from './asset.js'
import type { Bot, BotApplication } from './bot.js'
import type { Strategy } from './autotrading.js'
import type { Account, Customer } from './customer.js'
import type { OrderUser } from './trading.js'
import type { UserOrganization } from './organization.js'

// ─── Client config ────────────────────────────────────────────────────────────

/** `'production' | 'sandbox' | 'staging' | 'localhost'` — the values of `Env` */
export type BitgenEnv = (typeof Env)[keyof typeof Env]

export interface BitgenConfig {
  /**
   * uuid of the organization the calls are made in (`BITGEN-Scope` header). Required with `apiKey`. With a session it
   * may wait: signing in, the second factor, signing out, a forgotten password, signing up, an activation and
   * `client.account.get()` go without it, and `client.useScope()` gives it once the user has chosen among the
   * `organizations` of their session
   */
  scope?: string
  /** Credentials of a machine integration — exclusive with `login` / `password` and with `token` */
  apiKey?: string
  /** Email of the user the SDK signs in as, with `password` — the session is opened on the first call */
  login?: string
  /** Password of that user */
  password?: string
  /** Token of a session already open — the SDK sends it as is and never signs in */
  token?: string
  /** With `login` / `password`: ask for a session that lasts a week instead of an hour — default `false` */
  remember?: boolean
  env?: BitgenEnv
  host?: string
  port?: number
  isSsl?: boolean
  /** Request timeout in seconds — default 30, `0` = no timeout. Expiry → `BitgenError { status: 0, code: 'request_timeout' }` */
  timeout?: number
}

/** The session the SDK holds, as `client.auth` answers it */
export interface AuthSession {
  /** uuid of the user the session belongs to — `null` while the second factor is awaited */
  user: string | null
  /** The token sent on every call; while `isTfaRequired`, the one `tfa()` completes */
  token: string
  /** Epoch seconds — `null` while the second factor is awaited */
  startAt: number | null
  /** Epoch seconds: a week after `startAt` with `remember`, an hour otherwise — `null` while the second factor is awaited */
  endAt: number | null
  /** Whether the session was opened for a week */
  rememberMe: boolean
  /** `true` when the account carries a second factor and `tfa()` has not been called yet: no call is authenticated until then */
  isTfaRequired: boolean
  /**
   * The organizations of the user, as the sign-in answered them — an invitation awaiting an answer included
   * (`collaboration.state` `WAIT`); `[]` when they work in none. `null` when the SDK holds no sign-in answer: a
   * token given in the configuration or to `use()`, or a second factor still awaited — `client.account.get()` reads them
   */
  organizations: UserOrganization[] | null
}

// ─── Shared ───────────────────────────────────────────────────────────────────

/** `{ uuid }` — what a creation answers (`customer.create`, `bank.credit`, `staking.stake`, `webhooks.subscribe`, `bot.create`, `autotrading.create`); carries a customer's uuid where it is one */
export interface Created {
  uuid: string
}

/** The asset of a wallet, an order, a movement, a connector — `{ uuid, iso, label }`; `iso` has the case the API stores: compare it case-insensitively */
export interface AssetRef {
  uuid: string
  iso: string
  label: string
}

/** An asset as accepted by every method expecting one: its uuid or ISO code (`Asset.ETH`), or an `Asset` / `AssetRef` returned by the SDK — its uuid is then sent */
export type AssetInput = string | AssetModel | AssetRef

/**
 * A user as a transaction, a staking movement or a strategy references them — `{ uuid, state, login, account: { firstname, lastname, fin } }`:
 * the customer (`owner`) or the compliance officer in charge (`assignee`). An `owner` carries the customer's uuid.
 */
export interface UserSummary {
  uuid: string
  state: string
  /** Email */
  login: string
  account: { firstname: string, lastname: string | null, fin: string | null }
}

/** The hub an organization belongs to — `{ uuid, name }` */
export interface OrganizationHub {
  uuid: string
  name: string
}

/** An organization as a transaction, a staking movement or a strategy references it — `hub` is only given on a transaction */
export interface OrganizationSummary {
  uuid: string
  state: string
  name: string
  hub?: OrganizationHub | null
}

/**
 * A customer, as accepted by every method expecting one: their uuid (or an email, where the API resolves it) as a string,
 * or one of the models that carry a customer's uuid — the `Created` of `customer.create`, a `Customer`, an `Account`,
 * the `user` of an `Order`, the `owner` of a `Transaction` or of a `StakingMovement`. The SDK sends the uuid.
 */
export type UserRef = string | Created | Customer | Account | UserSummary | OrderUser

/** A bot as accepted by every method expecting one: its uuid, or one of the models that carry it — the `Created` of `bot.create`, or a `Bot` */
export type BotRef = string | Created | Bot

/** A module as accepted by every method expecting one: its uuid, or a `BotApplication` returned by the SDK */
export type BotModuleRef = string | BotApplication

/** A strategy as accepted by every method expecting one: its uuid, or one of the models that carry it — the `Created` of `autotrading.create`, or a `Strategy` */
export type StrategyRef = string | Created | Strategy

/** An amount as accepted by the SDK — always sent to the API as a string; prefer strings, a `number` only keeps ~15 significant digits */
export type Amount = string | number

/** Pagination query — `limit` default 10, max 50 (100 on `/transaction`) */
export interface PageParams {
  offset?: number
  limit?: number
}

/** Paginated list: query `offset` / `limit` in, `{ count, items }` out */
export interface Page<T> {
  count: number
  items: T[]
}

/**
 * Time series returned by the API: `d` = last 24 h (hourly), `w`/`m` = daily,
 * `y`/`all` = monthly. Each point is `[epoch seconds, value]`, last point = current value.
 */
export type History = Record<'d' | 'w' | 'm' | 'y' | 'all', [number, number][]>

// ─── Error ────────────────────────────────────────────────────────────────────

/** Error body sent by the API along with the real HTTP status */
export interface BitgenErrorBody {
  error: true
  /** Stable snake_case error code (e.g. `invalid_amount`), never a sentence */
  message: string
  /** HTTP status, duplicated in the body */
  code: number
}

// ─── Resources ────────────────────────────────────────────────────────────────

export type {
  Asset,
  AssetState,
  AssetTicker,
  AssetFees,
  AssetNetwork,
  AssetNetworkType,
} from './asset.js'

export type {
  Locale,
  CustomerState,
  IdentityState,
  IdentityMode,
  OrganizationCategory,
  IdentityReview,
  IdentityStep,
  KycIdentity,
  KybIdentity,
  Identity,
  CustomerAccount,
  CustomerClient,
  CustomerSetup,
  CollaboratorLink,
  ManagerLink,
  CustomerAlert,
  CustomerBusiness,
  Customer,
  AccountAddress,
  Account,
  CreateCustomerParams,
  CustomerListParams,
  UpdateCustomerParams,
} from './customer.js'

export type {
  BankDirection,
  BankAccount,
  BankOperation,
  BankOperationsParams,
  BankWithdrawParams,
  BankCreditParams,
} from './bank.js'

export type {
  WalletState,
  WalletType,
  Wallet,
  CustodyPortfolio,
  TravelRule,
  CustodyWithdrawParams,
} from './custody.js'

export type {
  OrderState,
  OrderSide,
  TradingDirection,
  OrderUser,
  OrderOrganization,
  Order,
  TradingOrderParams,
  TradingListParams,
} from './trading.js'

export type {
  TransactionState,
  TransactionSource,
  TransactionDirection,
  TransactionAlert,
  Transaction,
  TransactionListParams,
  BankSeizure,
  CustodySeizure,
  TransactionSeizure,
  TransactionRefund,
} from './transaction.js'

export type {
  CoreType,
  CoreState,
  CoreConfigField,
  Core,
  CoreListParams,
  CoreSettingField,
  CoreSetting,
  CoreSettings,
  CoreSettingInput,
  CoreSettingsInput,
} from './core.js'

export type {
  ApplicationEnding,
  ApplicationState,
  ExtensionPrice,
  ExtensionConfig,
  Extension,
  ApplicationExtension,
  ApplicationBot,
  Application,
  ScheduledEnding,
  ApplicationRef,
  ExtensionRef,
} from './extension.js'

export type {
  BusinessActivity,
  CryptoExperience,
  IdentityDocument,
  IdentityDocumentType,
  IdentityRenewal,
  IncomeSource,
  NetIncome,
  KycSurvey,
  KybSurvey,
  IdentityFile,
  IdentityUpload,
  IdentityRef,
} from './identity.js'

export type {
  DashboardAction,
  DashboardShare,
  DashboardOperation,
  OrganizationDashboard,
  CustomerDashboard,
} from './dashboard.js'

export type {
  InvoiceState,
  InvoiceLine,
  InvoiceData,
  Invoice,
  InvoiceRef,
} from './invoice.js'

export type {
  HubRole,
  HubState,
  HubRef,
  HubListParams,
  HubMemberAccount,
  HubMemberPerson,
  HubMember,
  HubMemberRef,
  HubOrganization,
  HubFeature,
  HubEnrollment,
  HubSubscription,
} from './hub.js'

export type {
  AlertState,
  AlertSeverity,
  AlertType,
  Alert,
  AlertListParams,
  AlertInspection,
  AlertRef,
} from './alert.js'

export type {
  RuleState,
  Rule,
  RuleOrganization,
  RuleRef,
  RuleListParams,
  CreateRuleParams,
  UpdateRuleParams,
  RuleImportFile,
  RuleImport,
} from './rule.js'

export type {
  StakingMovementState,
  StakingMovementKind,
  StakingPositionState,
  CoreRef,
  StakingPosition,
  StakingMovement,
  StakingOperation,
  StakingPortfolio,
  StakeParams,
  StakingListParams,
  StakingAmountParams,
  StakingOperationsParams,
} from './staking.js'

export type {
  WebhookEventName,
  SubscriberState,
  WebhookType,
  Subscriber,
  WebhookSubscriptions,
  DeliveryLog,
  WebhookEvent,
  VerifyInput,
} from './webhooks.js'

export type {
  ApikeyState,
  ApikeyDuration,
  Apikey,
  ApikeyLog,
  ApikeyListParams,
  CreatedApikey,
} from './apikeys.js'

export type {
  TfaMode,
  MeTfa,
  MeClient,
  MeSession,
  Me,
  UpdateAccountParams,
  AccountAddressParams,
  ChangePasswordParams,
  TfaParams,
  PhishingParams,
  AccountCollaborationsParams,
  CloseAccountParams,
  RequestPasswordResetParams,
  ResetPasswordParams,
  RegisterParams,
  ActivateParams,
} from './account.js'

export type {
  OrganizationMode,
  CustomerNotification,
  Fee,
  OrganizationFees,
  OrganizationOptions,
  OrganizationOwner,
  OrganizationHubBrief,
  OrganizationHubDetails,
  Organization,
  OrganizationListItem,
  UserOrganization,
  OrganizationRef,
  OrganizationConfigGlobal,
  OrganizationConfigInterface,
  OrganizationConfigData,
  OrganizationConfig,
  UpdateOrganizationParams,
  OrganizationListParams,
} from './organization.js'

export type {
  CollaborationRole,
  CollaborationState,
  CollaborationMember,
  CollaborationOrganization,
  CollaborationInvitation,
  Collaboration,
  PendingInvitation,
  CollaborationLink,
  Person,
  Collaborator,
  CollaborationRef,
  CollaboratorListParams,
  AddCollaboratorParams,
  AssignCollaboratorParams,
  UpdateCollaborationParams,
  RemoveCollaborationParams,
} from './collaboration.js'

export type {
  SearchMatch,
  CustomerMatch,
  MatchedPerson,
  CollaborationMatch,
} from './search.js'

export type {
  BotState,
  BotApplicationState,
  ExtensionState,
  ExtensionCategory,
  BotExtension,
  BotApplication,
  Bot,
  BotListParams,
} from './bot.js'

export type {
  StrategyState,
  StrategyRisk,
  StrategyFrequency,
  StrategyAllocation,
  StrategyClosing,
  StrategyNotifyMode,
  StrategyJournalEvent,
  StrategyExitReason,
  StrategyIdleReason,
  StrategyGuards,
  Strategy,
  StrategyInput,
  StrategyListParams,
  StrategyRatios,
  StrategyHistory,
  StrategyJournalEntry,
  AutotradingPortfolio,
} from './autotrading.js'
