import type { HttpClient } from '../http.js'
import type {
  AutotradingPortfolio,
  Created,
  Page,
  PageParams,
  Strategy,
  StrategyHistory,
  StrategyInput,
  StrategyJournalEntry,
  StrategyListParams,
  StrategyRef,
} from '../types/index.js'
import { amount, assetId, idOf, pathSegment } from '../utils.js'

/**
 * The automated-trading module: the organization sets a frame — a strategy — and the engine decides on
 * its own when to buy and when to sell. The decision itself stays closed: no signal and no rationale is
 * exposed. The bot assigned to the module holds the funds, its EUR account pays for the purchases
 * (`client.bot`, `client.bank`).
 *
 * `create` and `update` need the module installed, enabled and served by a bot; the reads and
 * `pause` / `resume` / `close` answer whatever the state of the module, so a strategy can always be read
 * and closed.
 *
 * **Every EUR amount of this resource is a string**, in and out — `capital`, `installment`, the guard
 * rail values, `value`, `engaged`, `unrealised`, `realisedGains`, the `amount` and `cash` of a journal
 * line. The numbers are the points of a curve, `performance`, `benchmark`, `percent`, `trades`,
 * `losingStreak` and `strategies`.
 */
export class AutotradingResource {
  constructor(private readonly http: HttpClient) {}

  /** Creates a `RUNNING` strategy, due for its first pass straight away */
  async create(params: StrategyInput): Promise<Created> {
    return await this.http.post('/extension/autotrading/strategy', strategyBody(params))
  }

  /** Strategies of the organization, the most recent first — closed ones with `includeClosed` */
  async list(params: StrategyListParams = {}): Promise<Page<Strategy>> {
    return await this.http.get('/extension/autotrading/strategies', { ...params })
  }

  /** One strategy by uuid, or by model */
  async get(strategy: StrategyRef): Promise<Strategy> {
    return await this.http.get(`/extension/autotrading/strategy/${this.segment(strategy)}`)
  }

  /** Replaces the frame of the strategy, field for field: send the whole frame every time */
  async update(strategy: StrategyRef, params: StrategyInput): Promise<void> {
    await this.http.put(`/extension/autotrading/strategy/${this.segment(strategy)}`, strategyBody(params))
  }

  /** Stops the passes and leaves the positions as they are — the state it already has is a no-op */
  async pause(strategy: StrategyRef): Promise<void> {
    await this.transition(strategy, 'PAUSE')
  }

  /** Starts the passes again and clears what had paused the strategy: its losing run and its mark of the day */
  async resume(strategy: StrategyRef): Promise<void> {
    await this.transition(strategy, 'RESUME')
  }

  /** Closes the strategy: it settles position by position, following `closing`, then reaches `CLOSED` on its own */
  async close(strategy: StrategyRef): Promise<void> {
    await this.transition(strategy, 'CLOSE')
  }

  /** Curve of the strategy, its performance, the same window on BTC, and the figures of the moment */
  async history(strategy: StrategyRef): Promise<StrategyHistory> {
    return await this.http.get(`/extension/autotrading/strategy/${this.segment(strategy)}/history`)
  }

  /** What the strategy did, the most recent first — paginated inside a window of ten thousand lines */
  async journal(strategy: StrategyRef, params: PageParams = {}): Promise<Page<StrategyJournalEntry>> {
    return await this.http.get(`/extension/autotrading/strategy/${this.segment(strategy)}/journal`, { ...params })
  }

  /** Every strategy of the organization that is not `CLOSED`, as one position: the same curves, and the totals */
  async portfolio(): Promise<AutotradingPortfolio> {
    return await this.http.get('/extension/autotrading/portfolio')
  }

  private async transition(strategy: StrategyRef, action: 'PAUSE' | 'RESUME' | 'CLOSE'): Promise<void> {
    await this.http.patch(`/extension/autotrading/strategy/${this.segment(strategy)}`, { action })
  }

  private segment(strategy: StrategyRef): string {
    return pathSegment(idOf(strategy, 'strategy'), 'strategy')
  }
}

/** The frame as the API reads it: amounts and percentages as strings, assets as uuid or ISO code */
function strategyBody(params: StrategyInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: params.name,
    capital: amount(params.capital),
    risk: params.risk,
    frequency: params.frequency,
  }

  if (params.assets !== undefined) {
    // A string is iterable too: without this guard `assets: 'BTC'` would reach the API as one asset per letter
    if (!Array.isArray(params.assets)) {
      throw new TypeError('assets must be an array of assets, each a uuid or an ISO code, or a model')
    }
    body.assets = params.assets.map((asset) => assetId(asset))
  }
  if (params.endDate !== undefined) body.endDate = params.endDate
  if (params.allocation !== undefined) body.allocation = params.allocation
  if (params.reinvest !== undefined) body.reinvest = params.reinvest
  if (params.closing !== undefined) body.closing = params.closing
  if (params.notifyMode !== undefined) body.notifyMode = params.notifyMode

  for (const [key, value] of [
    ['stopLoss', params.stopLoss], ['takeProfit', params.takeProfit], ['trailingStop', params.trailingStop],
    ['orderLimits', params.orderLimits], ['autoPause', params.autoPause],
  ] as const) {
    if (value !== undefined) body[key] = value
  }

  for (const [key, value] of [
    ['installment', params.installment], ['stopLossPercent', params.stopLossPercent],
    ['takeProfitPercent', params.takeProfitPercent], ['trailingStopPercent', params.trailingStopPercent],
    ['maxOrderPercent', params.maxOrderPercent], ['minOrderAmount', params.minOrderAmount],
    ['autoPauseLoss', params.autoPauseLoss], ['autoPauseStreak', params.autoPauseStreak],
  ] as const) {
    if (value !== undefined) body[key] = amount(value)
  }

  return body
}
