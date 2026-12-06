import { HttpClient } from './http.js'
import { AccountResource } from './resources/account.js'
import { ApikeysResource } from './resources/apikeys.js'
import { AuthResource } from './resources/auth.js'
import { AssetResource } from './resources/asset.js'
import { AutotradingResource } from './resources/autotrading.js'
import { BankResource } from './resources/bank.js'
import { BotResource } from './resources/bot.js'
import { CollaboratorResource } from './resources/collaborator.js'
import { CoreResource } from './resources/core.js'
import { CustodyResource } from './resources/custody.js'
import { CustomerResource } from './resources/customer.js'
import { DashboardResource } from './resources/dashboard.js'
import { InvoiceResource } from './resources/invoice.js'
import { AlertResource } from './resources/alert.js'
import { RuleResource } from './resources/rule.js'
import { HubResource } from './resources/hub.js'
import { ExtensionResource } from './resources/extension.js'
import { IdentityResource } from './resources/identity.js'
import { InvitationResource } from './resources/invitation.js'
import { OrganizationResource } from './resources/organization.js'
import { SearchResource } from './resources/search.js'
import { StakingResource } from './resources/staking.js'
import { TradingResource } from './resources/trading.js'
import { TransactionResource } from './resources/transaction.js'
import { WebhooksResource } from './resources/webhooks.js'
import type { BitgenConfig } from './types/index.js'

/**
 * Entry point of the SDK: one instance per set of credentials — an API key, or the login and password of a
 * user — and the resources hang off it (`client.asset`…). Invalid config throws a `TypeError` here, before
 * any request is sent.
 */
export class BitgenClient {
  protected readonly http: HttpClient

  readonly auth: AuthResource
  readonly asset: AssetResource
  readonly customer: CustomerResource
  readonly bank: BankResource
  readonly custody: CustodyResource
  readonly trading: TradingResource
  readonly transaction: TransactionResource
  readonly core: CoreResource
  readonly staking: StakingResource
  readonly webhooks: WebhooksResource
  readonly apikeys: ApikeysResource
  readonly bot: BotResource
  readonly autotrading: AutotradingResource
  readonly account: AccountResource
  readonly organization: OrganizationResource
  readonly collaborator: CollaboratorResource
  readonly invitation: InvitationResource
  readonly search: SearchResource
  readonly extension: ExtensionResource
  readonly identity: IdentityResource
  readonly dashboard: DashboardResource
  readonly invoice: InvoiceResource
  readonly alert: AlertResource
  readonly hub: HubResource
  readonly rule: RuleResource

  constructor(config: BitgenConfig) {
    this.http = new HttpClient(config)

    this.auth = new AuthResource(this.http)
    this.asset = new AssetResource(this.http)
    this.customer = new CustomerResource(this.http)
    this.bank = new BankResource(this.http)
    this.custody = new CustodyResource(this.http)
    this.trading = new TradingResource(this.http)
    this.transaction = new TransactionResource(this.http)
    this.core = new CoreResource(this.http)
    this.staking = new StakingResource(this.http, this.core)
    this.webhooks = new WebhooksResource(this.http)
    this.apikeys = new ApikeysResource(this.http)
    this.bot = new BotResource(this.http)
    this.autotrading = new AutotradingResource(this.http)
    this.account = new AccountResource(this.http)
    this.organization = new OrganizationResource(this.http)
    this.collaborator = new CollaboratorResource(this.http)
    this.invitation = new InvitationResource(this.http)
    this.search = new SearchResource(this.http)
    this.extension = new ExtensionResource(this.http)
    this.identity = new IdentityResource(this.http)
    this.dashboard = new DashboardResource(this.http)
    this.invoice = new InvoiceResource(this.http)
    this.alert = new AlertResource(this.http)
    this.hub = new HubResource(this.http)
    this.rule = new RuleResource(this.http)
  }

  /**
   * Work in this organization from now on — its uuid replaces the `scope` of the configuration, the credentials stay.
   * With a session, it is how the organization chosen among the `organizations` of the sign-in is given.
   */
  useScope(scope: string): void {
    this.http.useScope(scope)
  }
}
