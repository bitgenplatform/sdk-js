/** Target environment — value goes in `BitgenConfig.env` (`env: Env.PRODUCTION`) */
export const Env = Object.freeze({
  PRODUCTION: 'production',
  SANDBOX: 'sandbox',
  STAGING: 'staging',
  LOCALHOST: 'localhost',
} as const)

/**
 * Asset ISO codes, accepted wherever an asset is expected (the API takes a uuid or an iso in any case).
 * The `iso` returned by the API has its stored case (`ETH` today): compare it case-insensitively.
 * Provisional list — extended once the production list is confirmed.
 */
export const Asset = Object.freeze({
  BTC: 'btc',
  ETH: 'eth',
  USDC: 'usdc',
  XRP: 'xrp',
  SOL: 'sol',
} as const)

// ─── Enumerated values (mirror of the API's; value and type share the name, like `Env` and `Asset`) ─────

/** States of a compliance alert — `Alert.state`; `OPEN`, `DECLARATED` and `CONFIRMED` are active and block the customer */
export const AlertState = Object.freeze({
  OPEN: 'OPEN',
  RESOLVED: 'RESOLVED',
  DISMISSED: 'DISMISSED',
  DECLARATED: 'DECLARATED',
  CONFIRMED: 'CONFIRMED',
} as const)
/** The values of `AlertState` */
export type AlertState = (typeof AlertState)[keyof typeof AlertState]

/** Severities of a compliance alert — `Alert.severity` */
export const AlertSeverity = Object.freeze({
  SUCCESS: 'SUCCESS',
  WARNING: 'WARNING',
  CRITICAL: 'CRITICAL',
} as const)
/** The values of `AlertSeverity` */
export type AlertSeverity = (typeof AlertSeverity)[keyof typeof AlertSeverity]

/** Types of a compliance alert — `Alert.type` */
export const AlertType = Object.freeze({
  KYT: 'KYT',
  KYC_EXPIRE: 'KYC_EXPIRE',
  SUSPICIOUS_ACTIVITY: 'SUSPICIOUS_ACTIVITY',
  AML: 'AML',
  SANCTIONS: 'SANCTIONS',
} as const)
/** The values of `AlertType` */
export type AlertType = (typeof AlertType)[keyof typeof AlertType]

/** States of an API key — `Apikey.state`; `client.apikeys.list` leaves the `REVOKED` ones out unless `includeRevoked` */
export const ApikeyState = Object.freeze({
  ENABLED: 'ENABLED',
  REVOKED: 'REVOKED',
} as const)
/** The values of `ApikeyState` */
export type ApikeyState = (typeof ApikeyState)[keyof typeof ApikeyState]

/** How long a new key is valid — `client.apikeys.create()` */
export const ApikeyDuration = Object.freeze({
  ONE_MONTH: '1month',
  THREE_MONTHS: '3month',
  ONE_YEAR: '1year',
} as const)
/** The values of `ApikeyDuration` */
export type ApikeyDuration = (typeof ApikeyDuration)[keyof typeof ApikeyDuration]

/** States of an asset — `Asset.state` is a string, compare it with `AssetState.AVAILABLE` */
export const AssetState = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  UNAVAILABLE: 'UNAVAILABLE',
  ARCHIVED: 'ARCHIVED',
  HIDDEN: 'HIDDEN',
} as const)
/** The values of `AssetState` */
export type AssetState = (typeof AssetState)[keyof typeof AssetState]

/** How the end of an extension was asked — `ScheduledEnding.ending`, `Application.ending` */
export const ApplicationEnding = Object.freeze({
  /** A pause: the extension stops, and can be taken up again */
  SUSPEND: 'SUSPEND',
  /** A cancellation */
  CANCEL: 'CANCEL',
} as const)
/** The values of `ApplicationEnding` */
export type ApplicationEnding = (typeof ApplicationEnding)[keyof typeof ApplicationEnding]

/** States of an extension installed by an organization — `Application.state` */
export const ApplicationState = Object.freeze({
  ENABLED: 'ENABLED',
  /** Requested, awaiting the payment of its invoice and BITGEN's validation */
  PENDING: 'PENDING',
  /** Paused, by the organization or at the end of an unpaid period */
  SUSPENDED: 'SUSPENDED',
  /** Stopped by BITGEN: only BITGEN lifts it */
  LOCKED: 'LOCKED',
} as const)
/** The values of `ApplicationState` */
export type ApplicationState = (typeof ApplicationState)[keyof typeof ApplicationState]

/** Filter of the EUR operations (`client.bank.operations`) — `ALL` (default), or one kind */
export const BankDirection = Object.freeze({
  ALL: 'ALL',
  DEPOSIT: 'DEPOSIT',
  WITHDRAWAL: 'WITHDRAWAL',
  PURCHASE: 'PURCHASE',
  SELL: 'SELL',
} as const)
/** The values of `BankDirection` */
export type BankDirection = (typeof BankDirection)[keyof typeof BankDirection]

/** States of a module a bot serves — `BotApplication.state` */
export const BotApplicationState = Object.freeze({
  ENABLED: 'ENABLED',
  PENDING: 'PENDING',
  SUSPENDED: 'SUSPENDED',
} as const)
/** The values of `BotApplicationState` */
export type BotApplicationState = (typeof BotApplicationState)[keyof typeof BotApplicationState]

/** States of a bot — `Bot.state`, compare it with `BotState.ENABLED` */
export const BotState = Object.freeze({
  ENABLED: 'ENABLED',
  CLOSED: 'CLOSED',
  FROZEN: 'FROZEN',
} as const)
/** The values of `BotState` */
export type BotState = (typeof BotState)[keyof typeof BotState]

/** The activity of a business — `activity` of the KYB questionnaire; `NONE` when none of the others applies */
export const BusinessActivity = Object.freeze({
  NONE: 'none',
  LAWYERS: 'lawyers',
  REAL_ESTATE: 'real_estate',
  CONSTRUCTION_PUBLIC_WORKS: 'construction_public_works',
  CHARM_INDUSTRY: 'charm_industry',
  DEFENSE_INDUSTRY: 'defense_industry',
  LUXURY_INDUSTRY: 'luxury_industry',
  DIAMOND_DEALER_PRECIOUS_METALS: 'diamond_dealer_precious_metals',
  GAMBLING: 'gambling',
  JEWELRY: 'jewelry',
  ART_MARKET_ANTIQUE_DEALER: 'art_market_antique_dealer',
  ENERGY: 'energy',
  OFFSHORE_SERVICE: 'offshore_service',
  HOTELS_RESTAURANTS: 'hotels_restaurants',
  TOBACCO: 'tobacco',
  CHEMICAL_INDUSTRY: 'chemical_industry',
  WEAPONS_DEFENSE_SECTOR: 'weapons_defense_sector',
  SHELL_BANK: 'shell_bank',
  NUCLEAR_MATERIAL_AND_ATOMIC_ENRICHMENT: 'nuclear_material_and_atomic_enrichment',
  ANONYMOUS_PAYMENT_METHODS: 'anonymous_payment_methods',
  MINING_OR_EXTRACTIVE_INDUSTRIES: 'mining_or_extractive_industries',
  RELIGIOUS_OR_POLITICAL_ACTIVITIES: 'religious_or_political_activities',
  EMBASSIES_CONSULATES: 'embassies_consulates',
  DOMICILIATION_SERVICES: 'domiciliation_services',
  NGOS_AND_ASSOCIATIONS: 'ngos_and_associations',
} as const)
/** The values of `BusinessActivity` */
export type BusinessActivity = (typeof BusinessActivity)[keyof typeof BusinessActivity]

/** States of a connector — `Core.state`; also the `state` filter of `client.core.list` */
/**
 * Roles a collaboration carries, by growing weight. `USER` is the plain customer; `ADMIN` is the highest a
 * collaborator may hand out. `OWNER` is read, not written: ownership moves with the organization itself.
 */
export const CollaborationRole = Object.freeze({
  USER: 'ROLE_USER',
  EMPLOYEE: 'ROLE_EMPLOYEE',
  APP: 'ROLE_APP',
  DEV: 'ROLE_DEV',
  RESPONSIBLE: 'ROLE_RESPONSIBLE',
  COMPLIANCE: 'ROLE_COMPLIANCE',
  COMPLIANCE_ADMIN: 'ROLE_COMPLIANCE_ADMIN',
  ADMIN: 'ROLE_ADMIN',
  OWNER: 'ROLE_OWNER',
} as const)
/** The values of `CollaborationRole` */
export type CollaborationRole = (typeof CollaborationRole)[keyof typeof CollaborationRole]

/** States of a collaboration — `WAIT` is an invitation awaiting an answer */
export const CollaborationState = Object.freeze({
  ENABLED: 'ENABLED',
  WAIT: 'WAIT',
  REVOKED: 'REVOKED',
} as const)
/** The values of `CollaborationState` */
export type CollaborationState = (typeof CollaborationState)[keyof typeof CollaborationState]

export const CoreState = Object.freeze({
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
} as const)
/** The values of `CoreState` */
export type CoreState = (typeof CoreState)[keyof typeof CoreState]

/** Kinds of connectors — `Core.type`; also the `type` filter of `client.core.list` */
export const CoreType = Object.freeze({
  /** Identity verification service */
  IDENTITY: 'IDENTITY',
  /** Anti-money-laundering service */
  AML: 'AML',
  /** Exchange */
  TRADING: 'TRADING',
  /** Custodian */
  CUSTODY: 'CUSTODY',
  /** Staking provider */
  STAKING: 'STAKING',
  /** Bank */
  RAMP: 'RAMP',
} as const)
/** The values of `CoreType` */
export type CoreType = (typeof CoreType)[keyof typeof CoreType]

/** The experience of a person with crypto-assets — `experience` of the KYC questionnaire */
export const CryptoExperience = Object.freeze({
  NEVER: 'never',
  LESS_THAN_1_YEAR: 'less_than_1_year',
  FROM_1_TO_3_YEARS: 'from_1_to_3_years',
  OVER_3_YEARS: 'over_3_years',
} as const)
/** The values of `CryptoExperience` */
export type CryptoExperience = (typeof CryptoExperience)[keyof typeof CryptoExperience]

/**
 * The emails BITGEN sends to the customers of an organization, one by one — the keys of
 * `OrganizationConfigGlobal.users_notifications`. Only `true` sends the email: a key left out, `false` or `null` does not.
 */
export const CustomerNotification = Object.freeze({
  IDENTITY_VALIDATED: 'identity_validated',
  IDENTITY_STEP_REJECTED: 'identity_step_rejected',
  IDENTITY_STEP_REQUESTED: 'identity_step_requested',
  IDENTITY_RENEWED: 'identity_renewed',
  IDENTITY_EXPIRING: 'identity_expiring',
  BANK_CREDITED: 'bank_credited',
  CUSTODY_RECEIVED: 'custody_received',
  TRADING_SELL_CREDITED: 'trading_sell_credited',
} as const)
/** The values of `CustomerNotification` */
export type CustomerNotification = (typeof CustomerNotification)[keyof typeof CustomerNotification]

/** States of a customer — `Customer.state`, compare it with `CustomerState.ENABLED` */
export const CustomerState = Object.freeze({
  CREATED: 'CREATED',
  ENABLED: 'ENABLED',
  CLOSED: 'CLOSED',
  FROZEN: 'FROZEN',
} as const)
/** The values of `CustomerState` */
export type CustomerState = (typeof CustomerState)[keyof typeof CustomerState]

/** What a line of the latest operations of a dashboard records — `DashboardOperation.action` */
export const DashboardAction = Object.freeze({
  /** A deposit, EUR or crypto */
  DEPOSIT: 'deposit',
  /** A withdrawal, EUR or crypto */
  WITHDRAWAL: 'withdrawal',
  /** Crypto put into staking */
  STAKE: 'stake',
  /** Crypto taken out of staking */
  UNSTAKE: 'unstake',
  /** A purchase */
  BUY: 'buy',
  /** A sale */
  SELL: 'sell',
  /** Staking revenues claimed */
  CLAIM: 'claim',
} as const)
/** The values of `DashboardAction` */
export type DashboardAction = (typeof DashboardAction)[keyof typeof DashboardAction]

/** Categories of an extension — `BotExtension.category` */
export const ExtensionCategory = Object.freeze({
  AI: 'AI',
  CGP: 'CGP',
  MISC: 'MISC',
} as const)
/** The values of `ExtensionCategory` */
export type ExtensionCategory = (typeof ExtensionCategory)[keyof typeof ExtensionCategory]

/** States of an extension — `BotExtension.state` */
export const ExtensionState = Object.freeze({
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
} as const)
/** The values of `ExtensionState` */
export type ExtensionState = (typeof ExtensionState)[keyof typeof ExtensionState]

/** The roles of a member of a hub — `HubMember.roles`; an administrator holds every right in each organization of the hub */
export const HubRole = Object.freeze({
  ADMIN: 'ROLE_HUB_ADMIN',
  OWNER: 'ROLE_HUB_OWNER',
} as const)
/** The values of `HubRole` */
export type HubRole = (typeof HubRole)[keyof typeof HubRole]

/** States of a hub — the `state` of the hubs `client.hub` reads; only BITGEN closes a hub */
export const HubState = Object.freeze({
  ENABLED: 'ENABLED',
  CLOSED: 'CLOSED',
} as const)
/** The values of `HubState` */
export type HubState = (typeof HubState)[keyof typeof HubState]

/** The documents of an identity file — what `client.identity.upload()` sends and `client.identity.document()` reads. KYC: `IDENTITY`, `RESIDENCY`; KYB: `KBIS`, `STATUS`, `DOMICILIATION`, `RBE` */
export const IdentityDocument = Object.freeze({
  /** A passport, or an identity card recto and verso — `IdentityDocumentType` */
  IDENTITY: 'identity',
  /** A proof of address */
  RESIDENCY: 'residency',
  /** The registration extract of the business */
  KBIS: 'kbis',
  /** The articles of association */
  STATUS: 'status',
  /** The proof of the address of the registered office */
  DOMICILIATION: 'domiciliation',
  /** The register of beneficial owners */
  RBE: 'rbe',
} as const)
/** The values of `IdentityDocument` */
export type IdentityDocument = (typeof IdentityDocument)[keyof typeof IdentityDocument]

/** The proof of identity a person gives — `documentType` of the `IDENTITY` document */
export const IdentityDocumentType = Object.freeze({
  /** One file: `passport` */
  PASSPORT: 'passport',
  /** An identity card, two files: `recto` and `verso` */
  ID: 'id',
} as const)
/** The values of `IdentityDocumentType` */
export type IdentityDocumentType = (typeof IdentityDocumentType)[keyof typeof IdentityDocumentType]

/** `KYC` (a person) or `KYB` (a business) — `Identity.mode` */
export const IdentityMode = Object.freeze({
  KYC: 'KYC',
  KYB: 'KYB',
} as const)
/** The values of `IdentityMode` */
export type IdentityMode = (typeof IdentityMode)[keyof typeof IdentityMode]

/** What `client.identity.renew()` did */
export const IdentityRenewal = Object.freeze({
  /** The file was emptied and starts again: the person is not verified until it is validated anew */
  RESET: 'reset',
  /** A request went to the compliance of the organization, which decides */
  REQUESTED: 'requested',
} as const)
/** The values of `IdentityRenewal` */
export type IdentityRenewal = (typeof IdentityRenewal)[keyof typeof IdentityRenewal]

/** States of an identity file — `Identity.state` */
export const IdentityState = Object.freeze({
  CREATED: 'CREATED',
  IN_PROGRESS: 'IN_PROGRESS',
  WAIT: 'WAIT',
  PENDING: 'PENDING',
  VALIDATED: 'VALIDATED',
  REJECTED: 'REJECTED',
  FROZEN: 'FROZEN',
  EXPIRED: 'EXPIRED',
  CLOSED: 'CLOSED',
} as const)
/** The values of `IdentityState` */
export type IdentityState = (typeof IdentityState)[keyof typeof IdentityState]

/** The main source of income of a person — `source_income` of the KYC questionnaire */
export const IncomeSource = Object.freeze({
  SALARY: 'salary',
  SELF_EMPLOYED: 'self_employed',
  RENTAL_INCOME: 'rental_income',
  INVESTMENTS: 'investments',
  PENSION: 'pension',
  INHERITANCE: 'inheritance',
  SOCIAL_BENEFITS: 'social_benefits',
  OTHER: 'other',
} as const)
/** The values of `IncomeSource` */
export type IncomeSource = (typeof IncomeSource)[keyof typeof IncomeSource]

/** Language of the BITGEN web application and of the emails — `Locale.FR` (default) or `Locale.EN` */
/** What one does with an invitation received */
export const InvitationAction = Object.freeze({
  ACCEPT: 'accept',
  DECLINE: 'decline',
} as const)
/** The values of `InvitationAction` */
export type InvitationAction = (typeof InvitationAction)[keyof typeof InvitationAction]

/** States of an invoice — `Invoice.state`: `PENDING` until it is paid; `CANCELLED` by BITGEN */
export const InvoiceState = Object.freeze({
  PENDING: 'PENDING',
  PAID: 'PAID',
  CANCELLED: 'CANCELLED',
} as const)
/** The values of `InvoiceState` */
export type InvoiceState = (typeof InvoiceState)[keyof typeof InvoiceState]

export const Locale = Object.freeze({
  FR: 'FR',
  EN: 'EN',
} as const)
/** The values of `Locale` */
export type Locale = (typeof Locale)[keyof typeof Locale]

/** The net income bracket of a person — `net_income` of the KYC questionnaire */
export const NetIncome = Object.freeze({
  UNDER_15000: 'under_15000',
  FROM_15000_TO_25000: 'from_15000_to_25000',
  FROM_25000_TO_40000: 'from_25000_to_40000',
  FROM_40000_TO_60000: 'from_40000_to_60000',
  FROM_60000_TO_100000: 'from_60000_to_100000',
  OVER_100000: 'over_100000',
} as const)
/** The values of `NetIncome` */
export type NetIncome = (typeof NetIncome)[keyof typeof NetIncome]

/** Side of an order — `Order.side` */
export const OrderSide = Object.freeze({
  BUY: 'BUY',
  SELL: 'SELL',
} as const)
/** The values of `OrderSide` */
export type OrderSide = (typeof OrderSide)[keyof typeof OrderSide]

/** States of an order — `Order.state`. A purchase goes `REGISTERED` → `EXECUTING` → `FILLED` → `DELIVERING` → `DONE`; a sale `REGISTERED` → `TRANSFERRING` → `DEPOSITED` → `EXECUTING` → `FILLED` → `DONE`. `PARKED`: executed but nothing was received (terminal) — what is left on the exchange is sold and the EUR credited to the account; `FAILED` */
export const OrderState = Object.freeze({
  REGISTERED: 'REGISTERED',
  TRANSFERRING: 'TRANSFERRING',
  DEPOSITED: 'DEPOSITED',
  EXECUTING: 'EXECUTING',
  FILLED: 'FILLED',
  DELIVERING: 'DELIVERING',
  DONE: 'DONE',
  PARKED: 'PARKED',
  FAILED: 'FAILED',
} as const)
/** The values of `OrderState` */
export type OrderState = (typeof OrderState)[keyof typeof OrderState]

/** Category of a customer — the `organization` of `client.customer.create` (`CUSTOMER` by default; `B2B` also opens a KYB file) and `setup.choosenOrganization` */
export const OrganizationCategory = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  B2B: 'B2B',
} as const)
/** The values of `OrganizationCategory` */
export type OrganizationCategory = (typeof OrganizationCategory)[keyof typeof OrganizationCategory]

/** Kinds of staking movements — `StakingMovement.kind`; also the `direction` filter of `client.staking.list` / `movements` */
/** How an organization is set up on the platform — `Organization.mode` */
export const OrganizationMode = Object.freeze({
  INDIVIDUAL: 'individual',
  PREMIUM: 'premium',
  ENTERPRISE: 'enterprise',
  ASSOCIATION: 'association',
} as const)
/** The values of `OrganizationMode` */
export type OrganizationMode = (typeof OrganizationMode)[keyof typeof OrganizationMode]

/**
 * States of a compliance rule — `Rule.state`. `PENDING` is a rule an import is still extracting: listed, never read nor
 * changed, and never a value to give — a rule is created and switched `ENABLED` or `DISABLED`.
 */
export const RuleState = Object.freeze({
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
  PENDING: 'PENDING',
} as const)
/** The values of `RuleState` */
export type RuleState = (typeof RuleState)[keyof typeof RuleState]

export const StakingMovementKind = Object.freeze({
  STAKE: 'STAKE',
  UNSTAKE: 'UNSTAKE',
  WITHDRAW: 'WITHDRAW',
  REWARD: 'REWARD',
} as const)
/** The values of `StakingMovementKind` */
export type StakingMovementKind = (typeof StakingMovementKind)[keyof typeof StakingMovementKind]

/** States of a staking movement — `StakingMovement.state` */
export const StakingMovementState = Object.freeze({
  REQUESTED: 'REQUESTED',
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELED: 'CANCELED',
} as const)
/** The values of `StakingMovementState` */
export type StakingMovementState = (typeof StakingMovementState)[keyof typeof StakingMovementState]

/** States of a staking position — `StakingPosition.state` */
export const StakingPositionState = Object.freeze({
  CREATED: 'CREATED',
  ENABLED: 'ENABLED',
  UNSTAKING: 'UNSTAKING',
  CLOSED: 'CLOSED',
  FAILED: 'FAILED',
} as const)
/** The values of `StakingPositionState` */
export type StakingPositionState = (typeof StakingPositionState)[keyof typeof StakingPositionState]

/** States of an automated-trading strategy — `Strategy.state` */
export const StrategyState = Object.freeze({
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED',
  CLOSING: 'CLOSING',
  CLOSED: 'CLOSED',
} as const)
/** The values of `StrategyState` */
export type StrategyState = (typeof StrategyState)[keyof typeof StrategyState]

/** Risk profile of a strategy — the four first buy and sell in real time, `DCA` buys at every due date and holds */
export const StrategyRisk = Object.freeze({
  PRUDENT: 'PRUDENT',
  BALANCED: 'BALANCED',
  DYNAMIC: 'DYNAMIC',
  OFFENSIVE: 'OFFENSIVE',
  DCA: 'DCA',
} as const)
/** The values of `StrategyRisk` */
export type StrategyRisk = (typeof StrategyRisk)[keyof typeof StrategyRisk]

/** Pace of a strategy — `AUTO` is real time; a `DCA` takes a dated pace */
export const StrategyFrequency = Object.freeze({
  AUTO: 'AUTO',
  DAILY: 'DAILY',
  WEEKLY: 'WEEKLY',
  MONTHLY: 'MONTHLY',
} as const)
/** The values of `StrategyFrequency` */
export type StrategyFrequency = (typeof StrategyFrequency)[keyof typeof StrategyFrequency]

/** Who spreads the capital over the universe — only `AUTO` is accepted on a write */
export const StrategyAllocation = Object.freeze({
  AUTO: 'AUTO',
  MANUAL: 'MANUAL',
} as const)
/** The values of `StrategyAllocation` */
export type StrategyAllocation = (typeof StrategyAllocation)[keyof typeof StrategyAllocation]

/** What a closing does with the positions — `KEEP` delivers them to the custody wallets of the bot */
export const StrategyClosing = Object.freeze({
  SELL_ALL: 'SELL_ALL',
  KEEP: 'KEEP',
} as const)
/** The values of `StrategyClosing` */
export type StrategyClosing = (typeof StrategyClosing)[keyof typeof StrategyClosing]

/** Which emails the supervisor of the bot receives — a strategy stuck for want of funds is reported whatever this says */
export const StrategyNotifyMode = Object.freeze({
  EVERY_ORDER: 'EVERY_ORDER',
  THRESHOLDS: 'THRESHOLDS',
  DAILY: 'DAILY',
  NEVER: 'NEVER',
} as const)
/** The values of `StrategyNotifyMode` */
export type StrategyNotifyMode = (typeof StrategyNotifyMode)[keyof typeof StrategyNotifyMode]

/** What a line of the journal of a strategy is — `StrategyJournalEntry.event` */
export const StrategyJournalEvent = Object.freeze({
  BUY: 'buy',
  SELL: 'sell',
  GUARD: 'guard',
  PAUSED: 'paused',
  CLOSING: 'closing',
  CLOSED: 'closed',
  IDLE: 'idle',
  RESUMED: 'resumed',
  DELIVERING: 'delivering',
  DELIVERED: 'delivered',
  DUST: 'dust',
  FAILED: 'failed',
} as const)
/** The values of `StrategyJournalEvent` */
export type StrategyJournalEvent = (typeof StrategyJournalEvent)[keyof typeof StrategyJournalEvent]

/** Why a guard rail or a closing placed an order — the `reason` of an `aitrading.action` delivery, `null` when the engine decided */
export const StrategyExitReason = Object.freeze({
  STOP_LOSS: 'stop_loss',
  TAKE_PROFIT: 'take_profit',
  TRAILING_STOP: 'trailing_stop',
  CLOSED: 'closed',
} as const)
/** The values of `StrategyExitReason` */
export type StrategyExitReason = (typeof StrategyExitReason)[keyof typeof StrategyExitReason]

/** Why a strategy is resting — `Strategy.idleReason`, `null` when it runs normally */
export const StrategyIdleReason = Object.freeze({
  ORGANIZATION_DISABLED: 'organization_disabled',
  EXTENSION_UNAVAILABLE: 'extension_unavailable',
  BOT_UNAVAILABLE: 'bot_unavailable',
} as const)
/** The values of `StrategyIdleReason` */
export type StrategyIdleReason = (typeof StrategyIdleReason)[keyof typeof StrategyIdleReason]

/** States of a webhook subscription (`Subscriber.state`) and of an event of the catalogue (`WebhookType.state`) — `ARCHIVED` ones are left out of `client.webhooks.list` unless `includeArchived` */
export const SubscriberState = Object.freeze({
  ENABLED: 'ENABLED',
  ARCHIVED: 'ARCHIVED',
} as const)
/** The values of `SubscriberState` */
export type SubscriberState = (typeof SubscriberState)[keyof typeof SubscriberState]

/** Filter of `client.trading.list`: only purchases, or only sales — lowercase, as the API expects it */
/** What `account.tfa()` does: turn the second factor on, or off */
export const TfaMode = Object.freeze({
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
} as const)
/** The values of `TfaMode` */
export type TfaMode = (typeof TfaMode)[keyof typeof TfaMode]

export const TradingDirection = Object.freeze({
  BUY: 'buy',
  SELL: 'sell',
} as const)
/** The values of `TradingDirection` */
export type TradingDirection = (typeof TradingDirection)[keyof typeof TradingDirection]

/** Direction of a transaction — `Transaction.direction`; also a filter of `client.transaction.list` */
export const TransactionDirection = Object.freeze({
  IN: 'IN',
  OUT: 'OUT',
} as const)
/** The values of `TransactionDirection` */
export type TransactionDirection = (typeof TransactionDirection)[keyof typeof TransactionDirection]

/** Where a transaction comes from: the EUR account (`BANK`) or a custody wallet (`CUSTODY`) — `Transaction.source`; also a filter of `client.transaction.list` */
export const TransactionSource = Object.freeze({
  BANK: 'BANK',
  CUSTODY: 'CUSTODY',
} as const)
/** The values of `TransactionSource` */
export type TransactionSource = (typeof TransactionSource)[keyof typeof TransactionSource]

/** States of a transaction (`TRANSFERING` is the API's spelling) — `Transaction.state`; also the `status` filter of `client.transaction.list` */
export const TransactionState = Object.freeze({
  ANALYZING: 'ANALYZING',
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  FROZEN: 'FROZEN',
  FAILED: 'FAILED',
  TRANSFERING: 'TRANSFERING',
  SEIZED: 'SEIZED',
} as const)
/** The values of `TransactionState` */
export type TransactionState = (typeof TransactionState)[keyof typeof TransactionState]

/** States of a wallet — `Wallet.state` */
export const WalletState = Object.freeze({
  CREATED: 'CREATED',
  FROZEN: 'FROZEN',
} as const)
/** The values of `WalletState` */
export type WalletState = (typeof WalletState)[keyof typeof WalletState]

/** `USER`: the wallet of a customer — `TREASURY`: a wallet of the organization itself (read-only). `Wallet.type` */
export const WalletType = Object.freeze({
  USER: 'USER',
  TREASURY: 'TREASURY',
} as const)
/** The values of `WalletType` */
export type WalletType = (typeof WalletType)[keyof typeof WalletType]

/** Events of the catalogue — `WebhookEvent.event` and `WebhookType.name` (the catalogue may grow: any string stays accepted); `client.webhooks.subscribe` takes a constant, any name or uuid of the catalogue, or a `WebhookType` */
export const WebhookEventName = Object.freeze({
  USER_CREATED: 'user.created',
  ORGANIZATION_CREATED: 'organization.created',
  USER_IDENTITY_STARTED: 'user.identity.started',
  USER_IDENTITY_PENDING: 'user.identity.pending',
  USER_IDENTITY_STEP_VALIDATED: 'user.identity.step.validated',
  USER_IDENTITY_STEP_REJECTED: 'user.identity.step.rejected',
  USER_IDENTITY_STEP_REQUESTED: 'user.identity.step.requested',
  USER_IDENTITY_VALIDATED: 'user.identity.validated',
  USER_IDENTITY_RENEW: 'user.identity.renew',
  USER_IDENTITY_REQUEST: 'user.identity.request',
  ORGANIZATION_IDENTITY_STARTED: 'organization.identity.started',
  ORGANIZATION_IDENTITY_PENDING: 'organization.identity.pending',
  ORGANIZATION_IDENTITY_STEP_VALIDATED: 'organization.identity.step.validated',
  ORGANIZATION_IDENTITY_STEP_REJECTED: 'organization.identity.step.rejected',
  ORGANIZATION_IDENTITY_STEP_REQUESTED: 'organization.identity.step.requested',
  ORGANIZATION_IDENTITY_VALIDATED: 'organization.identity.validated',
  ORGANIZATION_IDENTITY_RENEW: 'organization.identity.renew',
  ORGANIZATION_IDENTITY_REQUEST: 'organization.identity.request',
  BANK_CREDITED: 'bank.credited',
  BANK_DEBITED: 'bank.debited',
  BANK_TRANSACTION: 'bank.transaction',
  CUSTODY_TRANSACTION: 'custody.transaction',
  CUSTODY_WALLET_CREATED: 'custody.wallet.created',
  CUSTODY_SENT: 'custody.sent',
  CUSTODY_RECEIVED: 'custody.received',
  TRADING_BUY: 'trading.buy',
  TRADING_SELL: 'trading.sell',
  STAKING_REQUESTED: 'staking.requested',
  STAKING_STATUS: 'staking.status',
  STAKING_REWARDS: 'staking.rewards',
  STAKING_CLAIMED: 'staking.claimed',
  ALERT_OPENED: 'alert.opened',
  ALERT_STATUS: 'alert.status',
  AITRADING_SETUP: 'aitrading.setup',
  AITRADING_ACTION: 'aitrading.action',
} as const)
/** Known event names — the catalogue may grow: any string is accepted */
export type WebhookEventName = (typeof WebhookEventName)[keyof typeof WebhookEventName] | (string & {})
