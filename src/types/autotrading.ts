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
} from '../constants.js'
import type {
  StrategyState,
  StrategyRisk,
  StrategyFrequency,
  StrategyAllocation,
  StrategyClosing,
  StrategyNotifyMode,
  StrategyJournalEvent,
  StrategyIdleReason,
} from '../constants.js'
import type { Amount, AssetInput, History, OrganizationSummary, UserSummary } from './index.js'

/** The guard rails of a strategy, switch by switch, with the value each one uses — percentages and EUR amounts as strings */
export interface StrategyGuards {
  stopLoss: boolean
  /** Fall from the cost that sells, as a percentage */
  stopLossPercent: string
  takeProfit: boolean
  /** Gain over the cost that sells, as a percentage */
  takeProfitPercent: string
  trailingStop: boolean
  /** Fall under the highest point that sells, as a percentage */
  trailingStopPercent: string
  /** Bounds the purchases — a sale is bounded by the sale minimum of the platform */
  orderLimits: boolean
  /** Largest purchase, as a percentage of `capital` */
  maxOrderPercent: string
  /** Floor of a purchase, in EUR */
  minOrderAmount: string
  autoPause: boolean
  /** Daily loss that pauses, as a percentage of `capital` */
  autoPauseLoss: string
  /** Losing sales in a row that pauses */
  autoPauseStreak: string
}

/**
 * A strategy: the frame the organization sets, the state it is in, and its figures of the moment.
 *
 * Every EUR amount of this resource is a **string** — `capital`, `installment`, the guard rail values,
 * `engaged`. The numbers are `trades` and `losingStreak`.
 */
export interface Strategy {
  uuid: string
  /** When the frame last changed (epoch seconds) — a change of `state` leaves it as it is */
  updatedAt: number
  createdAt: number
  state: StrategyState
  organization: OrganizationSummary
  /** The bot that holds the funds */
  bot: UserSummary
  name: string
  /** The universe, as ISO codes — empty when the engine picks in the whole catalogue */
  assets: string[]
  /** Ceiling of the strategy, in EUR: never gone past, whatever the balance of the bot */
  capital: string
  /** Amount of one due date, in EUR — `null` outside `DCA` */
  installment: string | null
  allocation: StrategyAllocation
  /** Weights of the universe — an empty list while the bot spreads the capital itself */
  allocations: Record<string, string> | []
  /** Whether the gains go back to work */
  reinvest: boolean
  risk: StrategyRisk
  frequency: StrategyFrequency
  /** Last day of the strategy (epoch seconds) — `null` when it has none */
  endDate: number | null
  closing: StrategyClosing
  guards: StrategyGuards
  notifyMode: StrategyNotifyMode
  /** When the strategy was closed (epoch seconds) — `null` while it is open */
  closedAt: number | null
  /** When its next pass is due (epoch seconds) */
  nextRunAt: number | null
  /** Why the strategy is resting — `null` when it runs normally */
  idleReason: StrategyIdleReason | null
  /** Losing sales in a row, reset by a winning sale and by a resume */
  losingStreak: number
  /** Gains of the sales already settled, in EUR, losses included: negative when the strategy is behind */
  realisedGains: string
  /** Orders settled since the strategy started */
  trades: number
  /** Cost of the positions it holds, in EUR: this is what compares to `capital` */
  engaged: string
}

/**
 * The frame of a strategy. `update` **replaces** it field for field: a call without `assets` puts the
 * strategy back on the whole catalogue, one without `stopLoss` switches the stop loss off — send the
 * whole frame every time. The booleans command and the values follow: `stopLossPercent` is read when
 * `stopLoss` is `true`.
 */
export interface StrategyInput {
  /** 120 characters at most */
  name: string
  /** Ceiling of the strategy, in EUR */
  capital: Amount
  risk: StrategyRisk
  /** A `DCA` takes a dated pace, so `AUTO` is refused for it */
  frequency: StrategyFrequency
  /** The universe, 15 at most, each asset by uuid or ISO code — absent or empty, the engine picks in the whole catalogue */
  assets?: AssetInput[]
  /** Amount of one due date, in EUR — required for `DCA`, ignored for the other profiles */
  installment?: Amount
  /** Last day of the strategy, `YYYY-MM-DD` — read for `DCA` only */
  endDate?: string
  /** Only `AUTO` is accepted: the bot alone spreads the capital over the universe */
  allocation?: Extract<StrategyAllocation, 'AUTO'>
  /** `true` by default: the gains go back to work */
  reinvest?: boolean
  /** `SELL_ALL` by default */
  closing?: StrategyClosing
  /** `THRESHOLDS` by default */
  notifyMode?: StrategyNotifyMode
  stopLoss?: boolean
  /** Percentage above zero and up to 100 */
  stopLossPercent?: Amount
  takeProfit?: boolean
  /** Percentage, same shape */
  takeProfitPercent?: Amount
  trailingStop?: boolean
  /** Percentage, same shape */
  trailingStopPercent?: Amount
  /** Bounds the purchases of the strategy */
  orderLimits?: boolean
  /** Largest purchase, as a percentage of `capital` */
  maxOrderPercent?: Amount
  /** Floor of a purchase, in EUR */
  minOrderAmount?: Amount
  autoPause?: boolean
  /** Daily loss that pauses, as a percentage of `capital` */
  autoPauseLoss?: Amount
  /** Losing sales in a row that pauses, a whole number from one */
  autoPauseStreak?: Amount
}

export interface StrategyListParams {
  offset?: number
  limit?: number
  /** Also returns the `CLOSED` strategies — default `false` */
  includeClosed?: boolean
}

/** One percentage per window, `null` when the window has no base to compute on */
export type StrategyRatios = Record<'d' | 'w' | 'm' | 'y' | 'all', number | null>

/** The curve of a strategy, its performance, the same window on BTC to compare against, and the figures of the moment */
export interface StrategyHistory {
  /** Value of the positions over time — each curve starts when the strategy was created */
  history: History
  /** Return over each window: it accounts for what went in and out, so a purchase does not read as a gain */
  performance: StrategyRatios
  /** Move of BTC over the same windows */
  benchmark: StrategyRatios
  /** What the positions are worth now, in EUR: an asset with no price of its own is left out */
  value: string
  /** Cost of the positions, in EUR */
  engaged: string
  /** `value` less the cost of the priced positions */
  unrealised: string
  realisedGains: string
  trades: number
  /** Weight of each asset of the universe, the largest first — an asset with nothing in it comes last at zero,
   * and the shares add up to 100 as soon as a position is worth something, and are all zero when the strategy holds nothing */
  distribution: { asset: string, amount: string, percent: number }[]
}

/**
 * One line of what a strategy did. Every line about an asset carries the position held **after** the
 * operation; the lines that only say what the strategy became carry no quantity.
 */
export interface StrategyJournalEntry {
  /** When the line was written (epoch seconds) */
  date: number | null
  event: StrategyJournalEvent | null
  /**
   * What the line is about, when it has one — `stop_loss`, `take_profit` or `trailing_stop` on a `guard`
   * (see `StrategyExitReason`); `daily_loss` or `losing_streak` on a `paused`; `end_date` or
   * `capital_consumed` on a `closing`; `SELL_ALL` or `KEEP` on a `closed`; an idle reason on an `idle`;
   * `order_refused`, `sale_not_executed`, `buy_not_converted`, `insufficient_funds` or `daily_buy_limit_exceeded` on a `failed`
   */
  reason: string | null
  /** ISO code of the asset of the line */
  asset: string | null
  /** EUR for a `buy`, asset units for a `sell`, as a string */
  amount: string | null
  /** Position held in that asset after the operation, as a string */
  quantity: string | null
  /** Money of the settlement, in EUR: what a purchase cost, what a sale brought in */
  cash: string | null
  /** The order behind the line — `null` on a line that has no order */
  order: string | null
}

/** Every strategy of the organization that is not `CLOSED`, as one position */
export interface AutotradingPortfolio {
  history: History
  performance: StrategyRatios
  benchmark: StrategyRatios
  /** How many strategies the totals cover */
  strategies: number
  /** Sum of the values of the strategies, in EUR */
  value: string
  engaged: string
  unrealised: string
  realisedGains: string
}
