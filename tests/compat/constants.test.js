// The enumerated values of the API are frozen objects of constants, exported with value and type of the same name (contract § 3–11).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as sdk from '../../dist/esm/index.js'

const EXPECTED = {
  Env: { PRODUCTION: 'production', SANDBOX: 'sandbox', STAGING: 'staging', LOCALHOST: 'localhost' },
  Asset: { BTC: 'btc', ETH: 'eth', USDC: 'usdc', XRP: 'xrp', SOL: 'sol' },
  AlertState: { OPEN: 'OPEN', RESOLVED: 'RESOLVED', DISMISSED: 'DISMISSED', DECLARATED: 'DECLARATED', CONFIRMED: 'CONFIRMED' },
  AlertSeverity: { SUCCESS: 'SUCCESS', WARNING: 'WARNING', CRITICAL: 'CRITICAL' },
  AlertType: { KYT: 'KYT', KYC_EXPIRE: 'KYC_EXPIRE', SUSPICIOUS_ACTIVITY: 'SUSPICIOUS_ACTIVITY', AML: 'AML', SANCTIONS: 'SANCTIONS' },
  ApikeyState: { ENABLED: 'ENABLED', REVOKED: 'REVOKED' },
  ApikeyDuration: { ONE_MONTH: '1month', THREE_MONTHS: '3month', ONE_YEAR: '1year' },
  ApplicationEnding: { SUSPEND: 'SUSPEND', CANCEL: 'CANCEL' },
  ApplicationState: { ENABLED: 'ENABLED', PENDING: 'PENDING', SUSPENDED: 'SUSPENDED', LOCKED: 'LOCKED' },
  AssetState: { AVAILABLE: 'AVAILABLE', UNAVAILABLE: 'UNAVAILABLE', ARCHIVED: 'ARCHIVED', HIDDEN: 'HIDDEN' },
  BankDirection: { ALL: 'ALL', DEPOSIT: 'DEPOSIT', WITHDRAWAL: 'WITHDRAWAL', PURCHASE: 'PURCHASE', SELL: 'SELL' },
  BotApplicationState: { ENABLED: 'ENABLED', PENDING: 'PENDING', SUSPENDED: 'SUSPENDED' },
  BotState: { ENABLED: 'ENABLED', CLOSED: 'CLOSED', FROZEN: 'FROZEN' },
  BusinessActivity: {
    NONE: 'none', LAWYERS: 'lawyers', REAL_ESTATE: 'real_estate', CONSTRUCTION_PUBLIC_WORKS: 'construction_public_works',
    CHARM_INDUSTRY: 'charm_industry', DEFENSE_INDUSTRY: 'defense_industry', LUXURY_INDUSTRY: 'luxury_industry', DIAMOND_DEALER_PRECIOUS_METALS: 'diamond_dealer_precious_metals',
    GAMBLING: 'gambling', JEWELRY: 'jewelry', ART_MARKET_ANTIQUE_DEALER: 'art_market_antique_dealer', ENERGY: 'energy',
    OFFSHORE_SERVICE: 'offshore_service', HOTELS_RESTAURANTS: 'hotels_restaurants', TOBACCO: 'tobacco', CHEMICAL_INDUSTRY: 'chemical_industry',
    WEAPONS_DEFENSE_SECTOR: 'weapons_defense_sector', SHELL_BANK: 'shell_bank', NUCLEAR_MATERIAL_AND_ATOMIC_ENRICHMENT: 'nuclear_material_and_atomic_enrichment',
    ANONYMOUS_PAYMENT_METHODS: 'anonymous_payment_methods', MINING_OR_EXTRACTIVE_INDUSTRIES: 'mining_or_extractive_industries',
    RELIGIOUS_OR_POLITICAL_ACTIVITIES: 'religious_or_political_activities', EMBASSIES_CONSULATES: 'embassies_consulates',
    DOMICILIATION_SERVICES: 'domiciliation_services', NGOS_AND_ASSOCIATIONS: 'ngos_and_associations',
  },
  CollaborationRole: { USER: 'ROLE_USER', EMPLOYEE: 'ROLE_EMPLOYEE', APP: 'ROLE_APP', DEV: 'ROLE_DEV', RESPONSIBLE: 'ROLE_RESPONSIBLE', COMPLIANCE: 'ROLE_COMPLIANCE', COMPLIANCE_ADMIN: 'ROLE_COMPLIANCE_ADMIN', ADMIN: 'ROLE_ADMIN', OWNER: 'ROLE_OWNER' },
  CollaborationState: { ENABLED: 'ENABLED', WAIT: 'WAIT', REVOKED: 'REVOKED' },
  CoreState: { ENABLED: 'ENABLED', DISABLED: 'DISABLED' },
  CoreType: { IDENTITY: 'IDENTITY', AML: 'AML', TRADING: 'TRADING', CUSTODY: 'CUSTODY', STAKING: 'STAKING', RAMP: 'RAMP' },
  CryptoExperience: { NEVER: 'never', LESS_THAN_1_YEAR: 'less_than_1_year', FROM_1_TO_3_YEARS: 'from_1_to_3_years', OVER_3_YEARS: 'over_3_years' },
  CustomerNotification: { IDENTITY_VALIDATED: 'identity_validated', IDENTITY_STEP_REJECTED: 'identity_step_rejected', IDENTITY_STEP_REQUESTED: 'identity_step_requested', IDENTITY_RENEWED: 'identity_renewed', IDENTITY_EXPIRING: 'identity_expiring', BANK_CREDITED: 'bank_credited', CUSTODY_RECEIVED: 'custody_received', TRADING_SELL_CREDITED: 'trading_sell_credited' },
  CustomerState: { CREATED: 'CREATED', ENABLED: 'ENABLED', CLOSED: 'CLOSED', FROZEN: 'FROZEN' },
  DashboardAction: { DEPOSIT: 'deposit', WITHDRAWAL: 'withdrawal', STAKE: 'stake', UNSTAKE: 'unstake', BUY: 'buy', SELL: 'sell', CLAIM: 'claim' },
  ExtensionCategory: { AI: 'AI', CGP: 'CGP', MISC: 'MISC' },
  ExtensionState: { ENABLED: 'ENABLED', DISABLED: 'DISABLED' },
  HubRole: { ADMIN: 'ROLE_HUB_ADMIN', OWNER: 'ROLE_HUB_OWNER' },
  HubState: { ENABLED: 'ENABLED', CLOSED: 'CLOSED' },
  IdentityDocument: { IDENTITY: 'identity', RESIDENCY: 'residency', KBIS: 'kbis', STATUS: 'status', DOMICILIATION: 'domiciliation', RBE: 'rbe' },
  IdentityDocumentType: { PASSPORT: 'passport', ID: 'id' },
  IdentityMode: { KYC: 'KYC', KYB: 'KYB' },
  IdentityRenewal: { RESET: 'reset', REQUESTED: 'requested' },
  IdentityState: { CREATED: 'CREATED', IN_PROGRESS: 'IN_PROGRESS', WAIT: 'WAIT', PENDING: 'PENDING', VALIDATED: 'VALIDATED', REJECTED: 'REJECTED', FROZEN: 'FROZEN', EXPIRED: 'EXPIRED', CLOSED: 'CLOSED' },
  IncomeSource: {
    SALARY: 'salary', SELF_EMPLOYED: 'self_employed', RENTAL_INCOME: 'rental_income', INVESTMENTS: 'investments', PENSION: 'pension',
    INHERITANCE: 'inheritance', SOCIAL_BENEFITS: 'social_benefits', OTHER: 'other',
  },
  InvitationAction: { ACCEPT: 'accept', DECLINE: 'decline' },
  InvoiceState: { PENDING: 'PENDING', PAID: 'PAID', CANCELLED: 'CANCELLED' },
  Locale: { FR: 'FR', EN: 'EN' },
  NetIncome: {
    UNDER_15000: 'under_15000', FROM_15000_TO_25000: 'from_15000_to_25000', FROM_25000_TO_40000: 'from_25000_to_40000',
    FROM_40000_TO_60000: 'from_40000_to_60000', FROM_60000_TO_100000: 'from_60000_to_100000', OVER_100000: 'over_100000',
  },
  OrderSide: { BUY: 'BUY', SELL: 'SELL' },
  OrganizationCategory: { CUSTOMER: 'CUSTOMER', B2B: 'B2B' },
  OrganizationMode: { INDIVIDUAL: 'individual', PREMIUM: 'premium', ENTERPRISE: 'enterprise', ASSOCIATION: 'association' },
  RuleState: { ENABLED: 'ENABLED', DISABLED: 'DISABLED', PENDING: 'PENDING' },
  OrderState: { REGISTERED: 'REGISTERED', TRANSFERRING: 'TRANSFERRING', DEPOSITED: 'DEPOSITED', EXECUTING: 'EXECUTING', FILLED: 'FILLED', DELIVERING: 'DELIVERING', DONE: 'DONE', PARKED: 'PARKED', FAILED: 'FAILED' },
  StakingMovementKind: { STAKE: 'STAKE', UNSTAKE: 'UNSTAKE', WITHDRAW: 'WITHDRAW', REWARD: 'REWARD' },
  StakingMovementState: { REQUESTED: 'REQUESTED', PENDING: 'PENDING', COMPLETED: 'COMPLETED', FAILED: 'FAILED', CANCELED: 'CANCELED' },
  StakingPositionState: { CREATED: 'CREATED', ENABLED: 'ENABLED', UNSTAKING: 'UNSTAKING', CLOSED: 'CLOSED', FAILED: 'FAILED' },
  StrategyState: { RUNNING: 'RUNNING', PAUSED: 'PAUSED', CLOSING: 'CLOSING', CLOSED: 'CLOSED' },
  StrategyRisk: { PRUDENT: 'PRUDENT', BALANCED: 'BALANCED', DYNAMIC: 'DYNAMIC', OFFENSIVE: 'OFFENSIVE', DCA: 'DCA' },
  StrategyFrequency: { AUTO: 'AUTO', DAILY: 'DAILY', WEEKLY: 'WEEKLY', MONTHLY: 'MONTHLY' },
  StrategyAllocation: { AUTO: 'AUTO', MANUAL: 'MANUAL' },
  StrategyClosing: { SELL_ALL: 'SELL_ALL', KEEP: 'KEEP' },
  StrategyNotifyMode: { EVERY_ORDER: 'EVERY_ORDER', THRESHOLDS: 'THRESHOLDS', DAILY: 'DAILY', NEVER: 'NEVER' },
  StrategyJournalEvent: {
    BUY: 'buy', SELL: 'sell', GUARD: 'guard', PAUSED: 'paused', CLOSING: 'closing', CLOSED: 'closed',
    IDLE: 'idle', RESUMED: 'resumed', DELIVERING: 'delivering', DELIVERED: 'delivered', DUST: 'dust', FAILED: 'failed',
  },
  StrategyExitReason: { STOP_LOSS: 'stop_loss', TAKE_PROFIT: 'take_profit', TRAILING_STOP: 'trailing_stop', CLOSED: 'closed' },
  StrategyIdleReason: { ORGANIZATION_DISABLED: 'organization_disabled', EXTENSION_UNAVAILABLE: 'extension_unavailable', BOT_UNAVAILABLE: 'bot_unavailable' },
  SubscriberState: { ENABLED: 'ENABLED', ARCHIVED: 'ARCHIVED' },
  TfaMode: { ENABLED: 'ENABLED', DISABLED: 'DISABLED' },
  TradingDirection: { BUY: 'buy', SELL: 'sell' },
  TransactionDirection: { IN: 'IN', OUT: 'OUT' },
  TransactionSource: { BANK: 'BANK', CUSTODY: 'CUSTODY' },
  TransactionState: { ANALYZING: 'ANALYZING', PENDING: 'PENDING', COMPLETED: 'COMPLETED', FROZEN: 'FROZEN', FAILED: 'FAILED', TRANSFERING: 'TRANSFERING', SEIZED: 'SEIZED' },
  WalletState: { CREATED: 'CREATED', FROZEN: 'FROZEN' },
  WalletType: { USER: 'USER', TREASURY: 'TREASURY' },
  WebhookEventName: {
    USER_CREATED: 'user.created', ORGANIZATION_CREATED: 'organization.created',
    USER_IDENTITY_STARTED: 'user.identity.started', USER_IDENTITY_PENDING: 'user.identity.pending', USER_IDENTITY_STEP_VALIDATED: 'user.identity.step.validated',
    USER_IDENTITY_STEP_REJECTED: 'user.identity.step.rejected', USER_IDENTITY_STEP_REQUESTED: 'user.identity.step.requested', USER_IDENTITY_VALIDATED: 'user.identity.validated',
    USER_IDENTITY_RENEW: 'user.identity.renew', USER_IDENTITY_REQUEST: 'user.identity.request',
    ORGANIZATION_IDENTITY_STARTED: 'organization.identity.started', ORGANIZATION_IDENTITY_PENDING: 'organization.identity.pending',
    ORGANIZATION_IDENTITY_STEP_VALIDATED: 'organization.identity.step.validated', ORGANIZATION_IDENTITY_STEP_REJECTED: 'organization.identity.step.rejected',
    ORGANIZATION_IDENTITY_STEP_REQUESTED: 'organization.identity.step.requested', ORGANIZATION_IDENTITY_VALIDATED: 'organization.identity.validated',
    ORGANIZATION_IDENTITY_RENEW: 'organization.identity.renew', ORGANIZATION_IDENTITY_REQUEST: 'organization.identity.request',
    BANK_CREDITED: 'bank.credited', BANK_DEBITED: 'bank.debited', BANK_TRANSACTION: 'bank.transaction',
    CUSTODY_TRANSACTION: 'custody.transaction', CUSTODY_WALLET_CREATED: 'custody.wallet.created', CUSTODY_SENT: 'custody.sent', CUSTODY_RECEIVED: 'custody.received',
    TRADING_BUY: 'trading.buy', TRADING_SELL: 'trading.sell',
    STAKING_REQUESTED: 'staking.requested', STAKING_STATUS: 'staking.status', STAKING_REWARDS: 'staking.rewards', STAKING_CLAIMED: 'staking.claimed',
    ALERT_OPENED: 'alert.opened', ALERT_STATUS: 'alert.status',
    AITRADING_SETUP: 'aitrading.setup', AITRADING_ACTION: 'aitrading.action',
  },
}

test('the 62 constant objects (Env, Asset + 60 enumerated sets): exact keys and values, declaration order, frozen', () => {
  assert.equal(Object.keys(EXPECTED).length, 62)
  for (const [name, expected] of Object.entries(EXPECTED)) {
    const actual = sdk[name]
    assert.ok(actual !== undefined, `${name} is exported`)
    assert.deepEqual(actual, expected, name)
    assert.deepEqual(Object.keys(actual), Object.keys(expected), `${name}: order of the keys`)
    assert.ok(Object.isFrozen(actual), `${name} is frozen`)
    assert.equal(new Set(Object.values(actual)).size, Object.values(actual).length, `${name}: no duplicate value`)
  }
  assert.equal(Object.keys(sdk.WebhookEventName).length, 35)
  // no constant object is exported without being listed here (and vice versa)
  const exported = Object.entries(sdk).filter(([, value]) => typeof value === 'object' && value !== null && Object.isFrozen(value)).map(([name]) => name)
  assert.deepEqual(exported.sort(), Object.keys(EXPECTED).sort())
  assert.throws(() => { sdk.CoreType.STAKING = 'x' }, TypeError)   // frozen: assigning throws in strict mode (ESM)
})
