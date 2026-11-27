import type { HttpClient } from '../http.js'
import type { Bot, BotApplication, BotListParams, BotModuleRef, BotRef, Created, Page } from '../types/index.js'
import { idOf, pathSegment } from '../utils.js'

/**
 * The technical customers the organization runs for its own account, and the modules they serve.
 * A bot is left out of the assets under management and of the customer count, it does not appear
 * among the customers or in the journal of transactions, and it cannot sign in.
 *
 * `list` and `get` answer the identity of a bot and its modules, and nothing more: the details of the
 * account behind it are read through `client.customer`.
 */
export class BotResource {
  constructor(private readonly http: HttpClient) {}

  /** Creates a bot in the organization — takes nothing: the platform writes the login, the name and a validated identity */
  async create(): Promise<Created> {
    return await this.http.post('/bot')
  }

  /** Bots of the organization, each with the modules it serves — closed ones with `includeClosed` */
  async list(params: BotListParams = {}): Promise<Page<Bot>> {
    return await this.http.get('/bot', { ...params })
  }

  /** One bot by uuid, or by model — a closed bot stays readable; the same fields as `list` */
  async get(bot: BotRef): Promise<Bot> {
    return await this.http.get(`/bot/${this.segment(bot)}`)
  }

  /** Attaches the bot to a module. A module is served by one bot at most; the same bot again is a no-op */
  async assign(bot: BotRef, module: BotModuleRef): Promise<void> {
    await this.http.patch(`/bot/${this.segment(bot)}/assign/${this.moduleSegment(module)}`)
  }

  /** Detaches the bot from a module — a module it does not serve is a no-op */
  async detach(bot: BotRef, module: BotModuleRef): Promise<void> {
    await this.http.delete(`/bot/${this.segment(bot)}/assign/${this.moduleSegment(module)}`)
  }

  /** The modules this bot serves — not paginated: `count` is the length of the list */
  async modules(bot: BotRef): Promise<Page<BotApplication>> {
    return await this.http.get(`/bot/${this.segment(bot)}/assign`)
  }

  /** Closes the bot. It must serve no module and hold no open position */
  async close(bot: BotRef): Promise<void> {
    await this.http.delete(`/bot/${this.segment(bot)}`)
  }

  private segment(bot: BotRef): string {
    return pathSegment(idOf(bot, 'bot'), 'bot')
  }

  private moduleSegment(module: BotModuleRef): string {
    return pathSegment(idOf(module, 'module'), 'module')
  }
}
