# Automated trading

Automated trading is a module your organization installs to invest **for its own account**. Your organization does not describe the orders to place: it sets a frame — a **strategy** — and the engine decides on its own when to buy and when to sell. The decision itself stays closed: no signal, no rationale and no memory of the engine is exposed.

The bot assigned to the module holds the funds: its EUR account pays for the purchases, and its custody wallets receive the assets whenever a strategy delivers them rather than holding them on the exchange. `client.autotrading` creates strategies, reads and reconfigures them, pauses, resumes or closes them, and reads the curve, the journal and the portfolio.

A strategy runs in one of two regimes, decided by `risk`: the four real-time profiles (`PRUDENT`, `BALANCED`, `DYNAMIC`, `OFFENSIVE`) buy and sell over and over and leave the assets on the exchange of the platform; `DCA` buys `installment` at every due date, holds, and has its assets delivered to the custody wallets of the bot. Whatever the regime, `capital` is a ceiling the strategy never goes past, gains included: what a sale brings stays on the EUR account of the bot, and raising `capital` is what puts it to work.

**The module must be ready before a strategy can be created**: installed in your organization ([Extensions](extension.md)), enabled, and served by a bot ([Bots](bot.md)) whose EUR account is funded ([Bank accounts](bank.md)). `create` and `update` answer `412` while it is not; the reads and `pause` / `resume` / `close` answer whatever the state of the module, so a strategy can always be read and closed.

**Every EUR amount of this resource is a string**, in and out — `capital`, `installment`, the guard rail values, `value`, `engaged`, `unrealised`, `realisedGains`, and the `amount` and `cash` of a journal line. The numbers are the points of a curve, `performance`, `benchmark`, the `percent` of a distribution, `trades`, `losingStreak` and `strategies`. On a write you may pass a number: the SDK converts it to a decimal string ([Amounts](../concepts.md#amounts)).

Examples use `client`, a configured `BitgenClient` ([Configuration](../configuration.md)). Wherever the API expects your organization, the SDK sends the `scope` of the client.

## Methods

| Method | What it does | Returns |
|---|---|---|
| `create(params)` | Creates a strategy | `Created` |
| `list(params?)` | Lists the strategies of your organization | `Page<Strategy>` |
| `get(strategy)` | Reads one strategy | `Strategy` |
| `update(strategy, params)` | Replaces the frame of a strategy | `void` |
| `pause(strategy)` | Stops the passes | `void` |
| `resume(strategy)` | Starts them again | `void` |
| `close(strategy)` | Closes the strategy | `void` |
| `history(strategy)` | Curve, performance, benchmark, figures | `StrategyHistory` |
| `journal(strategy, params?)` | What the strategy did | `Page<StrategyJournalEntry>` |
| `portfolio()` | Every live strategy, aggregated | `AutotradingPortfolio` |

TypeScript types of this resource, exported by the package: `Strategy`, `StrategyGuards`, `StrategyInput`, `StrategyListParams`, `StrategyHistory`, `StrategyRatios`, `StrategyJournalEntry`, `AutotradingPortfolio`, `StrategyRef` — the constants `StrategyState`, `StrategyRisk`, `StrategyFrequency`, `StrategyAllocation`, `StrategyClosing`, `StrategyNotifyMode`, `StrategyJournalEvent`, `StrategyExitReason`, `StrategyIdleReason` (each also a type) — plus the shared `Created`, `Page`, `PageParams`, `History`, `UserSummary` and `OrganizationSummary`.

## Create

```
client.autotrading.create(params: StrategyInput): Promise<Created>
```

Creates a `RUNNING` strategy, due for its first pass straight away. `name`, `capital`, `risk` and `frequency` are required — and `installment` for a `DCA`. Everything else has a default.

The booleans command and the values follow: `stopLossPercent` is read when `stopLoss` is `true`. A switch left off keeps the value you sent next to it when it is well formed, and the platform default otherwise.

```ts
import { StrategyClosing, StrategyFrequency, StrategyNotifyMode, StrategyRisk } from '@bitgen/sdk'

const created = await client.autotrading.create({
  name: 'Large cap momentum',
  capital: '250.00',
  risk: StrategyRisk.DYNAMIC,
  frequency: StrategyFrequency.AUTO,
  assets: ['BTC', 'ETH'],
  closing: StrategyClosing.SELL_ALL,
  notifyMode: StrategyNotifyMode.THRESHOLDS,
  stopLoss: true,
  stopLossPercent: '10',
  takeProfit: true,
  takeProfitPercent: '25',
  trailingStop: false,
  orderLimits: true,
  maxOrderPercent: '25',
  minOrderAmount: '10',
  autoPause: true,
  autoPauseLoss: '5',
  autoPauseStreak: '3',
})

console.log(created.uuid)   // '7b3d9c1e-2f4a-4b8c-9d1e-3f5a7b9c1d2e'
```

`assets` is the universe the engine picks in, fifteen at most, each asset by uuid or ISO code. It must be an **array**: a bare string is refused with a `TypeError` before any request — iterated, it would reach the API as one asset per letter. **Absent or empty, the universe is the whole catalogue** and the engine chooses inside it. A `DCA` takes a dated pace, so `frequency: 'AUTO'` is refused for it, and `endDate` is read for a `DCA` only — the other profiles run until someone closes them.

The guard rails are applied by the platform without ever asking the engine: `stopLoss`, `takeProfit` and `trailingStop` sell a position, `autoPause` pauses the strategy on a bad day or a losing run, and `orderLimits` bounds the **purchases** — a sale is bounded by the sale minimum of the platform, not by these two values.

Your organization is capped on the number of strategies that are not `CLOSED`: `412 strategies_limit_reached` past it.

## List

```
client.autotrading.list(params?: StrategyListParams): Promise<Page<Strategy>>
```

The strategies of your organization, the most recent first. `includeClosed` also returns the `CLOSED` ones ([Query booleans](../concepts.md#query-booleans)), and `count` follows.

```ts
const page = await client.autotrading.list({ limit: 10 })

console.log(page.count)                 // 1
console.log(page.items[0].name)         // 'Large cap momentum'
console.log(page.items[0].engaged)      // '150.00'
```

## Get

```
client.autotrading.get(strategy: StrategyRef): Promise<Strategy>
```

One strategy, by uuid or by any model that carries it — the `Created` of `create`, a `Strategy` of a list. The examples below use `'STRATEGY_UUID'` for that uuid.

```ts
import { StrategyState } from '@bitgen/sdk'

const strategy = await client.autotrading.get('STRATEGY_UUID')

console.log(strategy.state)                     // 'RUNNING'
console.log(strategy.capital)                   // '250.00'
console.log(strategy.guards.trailingStopPercent) // '8'
console.log(strategy.bot.login)                 // 'bot_xTsIUym8872s@…'

if (strategy.state === StrategyState.PAUSED) {
  console.log(strategy.idleReason)   // null when a person paused it
}
```

`assets` is `[]` when the engine picks in the whole catalogue, and `allocations` an empty list while the bot spreads the capital itself. `idleReason` says why a strategy is resting — its organization is disabled, the module is unavailable, or its bot cannot act — and is `null` when it runs normally. `updatedAt` follows the frame: a change of `state` leaves it as it is, so watch the `aitrading.setup` event rather than that field ([Webhooks](webhooks.md)).

## Update

```
client.autotrading.update(strategy: StrategyRef, params: StrategyInput): Promise<void>
```

**Replaces the frame**, field for field, exactly as `create` reads it: a call without `assets` puts the strategy back on the whole catalogue, one without `stopLoss` switches the stop loss off. Send the whole frame every time — `installment` and `endDate` are the two fields that only a `DCA` reads.

```ts
import { StrategyClosing, StrategyFrequency, StrategyNotifyMode, StrategyRisk } from '@bitgen/sdk'

await client.autotrading.update('STRATEGY_UUID', {
  name: 'Large cap momentum',
  capital: '400.00',
  risk: StrategyRisk.DYNAMIC,
  frequency: StrategyFrequency.AUTO,
  assets: ['BTC', 'ETH'],
  closing: StrategyClosing.SELL_ALL,
  notifyMode: StrategyNotifyMode.THRESHOLDS,
  stopLoss: true,
  stopLossPercent: '8',
  takeProfit: true,
  takeProfitPercent: '25',
  trailingStop: false,
  orderLimits: true,
  maxOrderPercent: '25',
  minOrderAmount: '10',
  autoPause: true,
  autoPauseLoss: '5',
  autoPauseStreak: '3',
})
```

Three refusals read the positions the strategy holds: a ceiling under what is already engaged (`412 capital_below_engaged`), an asset left out that still holds a position (`412 asset_holds_position`), and a switch between the real-time and the `DCA` regime while a position is open (`412 regime_change_forbidden`). A `CLOSING` or `CLOSED` strategy is not reconfigured. Changing `assets` clears `allocations`; changing `frequency` moves the next pass.

## Pause, resume and close

```
client.autotrading.pause(strategy: StrategyRef): Promise<void>
client.autotrading.resume(strategy: StrategyRef): Promise<void>
client.autotrading.close(strategy: StrategyRef): Promise<void>
```

`pause` stops the passes and leaves the positions as they are. `resume` starts them again and clears what had paused the strategy — its losing run and its mark of the day — so the resume holds. `close` moves the strategy to `CLOSING`: it settles position by position, following `closing`, then reaches `CLOSED` on its own.

```ts
await client.autotrading.pause('STRATEGY_UUID')
await client.autotrading.resume('STRATEGY_UUID')
await client.autotrading.close('STRATEGY_UUID')
```

Asking for the state the strategy already has does nothing. A `CLOSING` or `CLOSED` strategy answers `412 strategy_closed`, and `412 strategy_state_changed` when another transition won the race.

## History

```
client.autotrading.history(strategy: StrategyRef): Promise<StrategyHistory>
```

The curve of the strategy, its performance, the same window on BTC to compare against, and the figures of the moment. The curve is refreshed at most every five minutes; the previous one is served when it cannot be rebuilt.

```ts
const history = await client.autotrading.history('STRATEGY_UUID')

console.log(history.value)              // '162.81'
console.log(history.unrealised)         // '12.81'
console.log(history.performance.d)      // 1.16
console.log(history.benchmark.all)      // null when the window has no base to compute on
console.log(history.distribution[0])    // { asset: 'ETH', amount: '101.58', percent: 62.39 }
```

`performance` accounts for what went in and out, so a purchase does not read as a gain, and a window with no base to compute on answers `null`. `value` leaves out an asset with no price of its own, while `engaged` stays the full cost — it is `engaged` that compares to `capital`. `distribution` carries one line per asset of the universe, the largest first — an asset with nothing in it comes last at zero, and the shares add up to 100 as soon as a position is worth something, and are all zero when the strategy holds nothing.

## Journal

```
client.autotrading.journal(strategy: StrategyRef, params?: PageParams): Promise<Page<StrategyJournalEntry>>
```

What the strategy did, the most recent first: its orders, the guard rails that fired, its pauses, its closing, and what it could not do. Paginated **inside a window of ten thousand lines** — `count` stops there ([Pagination](../concepts.md#pagination)).

```ts
import { StrategyExitReason, StrategyJournalEvent } from '@bitgen/sdk'

const journal = await client.autotrading.journal('STRATEGY_UUID', { limit: 50 })

for (const line of journal.items) {
  if (line.event === StrategyJournalEvent.GUARD && line.reason === StrategyExitReason.TRAILING_STOP) {
    console.log(line.asset, line.order)   // 'BTC' 'c4e6a8b0-…'
  }
}
```

Every line about an asset carries the position held **after** the operation; the lines that only say what the strategy became — a pause, a rest, a closing — carry no quantity. A sale fired by a guard rail writes two lines for the same order: the `guard`, which carries the reason, and the `sell`, which carries the amounts — both carry the order. An order line is rewritten when the order settles, gaining its `quantity` and its `cash` instead of adding a second line. The orders themselves are read through [`client.trading`](trading.md).

`reason` depends on the event, so it stays a plain string: the exit reasons of an order are `StrategyExitReason`, a pause says `daily_loss` or `losing_streak`, a closing `end_date` or `capital_consumed`, a rest one of the `StrategyIdleReason` values, and a failure `order_refused`, `sale_not_executed`, `buy_not_converted`, `insufficient_funds` or `daily_buy_limit_exceeded`.

This is the one read of the resource that queries the search cluster live: when the cluster cannot answer, the call **throws** instead of answering an empty page — the curve and the portfolio serve their previous photo instead. A failure here means the journal could not be read, not that the strategy did nothing.

## Portfolio

```
client.autotrading.portfolio(): Promise<AutotradingPortfolio>
```

Every strategy of your organization that is not `CLOSED`, as one position: the same curves, and the totals. With no live strategy, `strategies` is `0`, the totals are `'0.00'`, the curves are flat at zero and `performance` is `null` on every window. One call here costs less than one history per strategy, for you and for the platform.

```ts
const portfolio = await client.autotrading.portfolio()

console.log(portfolio.strategies)       // 1
console.log(portfolio.value)            // '162.81' — the sum of the values of the strategies
console.log(portfolio.realisedGains)    // '0.00'
```

## Webhooks

Two events tell a third party what the bot did, rather than the plumbing underneath; they are subscribed to one by one, like every other event ([Webhooks](webhooks.md)). The trading events of the platform stay silent for the orders of a bot.

| Event | When |
|---|---|
| `aitrading.setup` | The frame or the state of a strategy changed: created, reconfigured, paused, resumed, closing, closed — by a person or by its own guard rails |
| `aitrading.action` | An order was placed, with the reason when a guard rail or a closing placed it |

An `aitrading.action` fires when the order **opens**, so its outcome is read through [`client.trading`](trading.md). Its `amount` carries two units: EUR for a `BUY`, asset units for a `SELL`.

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `400` | `required_index_missing::<field>` | A required field is missing or empty |
| `404` | `unknown_strategy` | Unknown strategy, or a strategy of another organization |
| `412` | `autotrading_not_installed` | Create or update: the module is not installed in your organization |
| `412` | `autotrading_not_enabled` | Create or update: the module is installed and not active |
| `412` | `autotrading_bot_not_assigned` | Create: no bot serves the module |
| `412` | `organization_not_enabled` | Your organization is not enabled |
| `412` | `strategies_limit_reached` | Create: your organization reached its number of strategies |
| `412` | `custody_not_enabled` | Create: a `DCA` needs the custody of your organization enabled |
| `412` | `capital_below_engaged` | Update: the new ceiling is under the cost of the positions held |
| `412` | `asset_holds_position` | Update: an asset left out still holds a position |
| `412` | `regime_change_forbidden` | Update: `DCA` ↔ real time while a position is open |
| `412` | `strategy_closed` | The strategy is `CLOSING` or `CLOSED` |
| `412` | `strategy_state_changed` | Pause, resume or close: another transition won the race |
| `416` | `invalid_capital` | `capital` is not a valid amount above zero |
| `416` | `invalid_installment` | `installment` is not valid, or below the purchase minimum of the platform |
| `416` | `installment_above_capital` | `installment` is above `capital` |
| `416` | `too_many_assets` | More than fifteen assets |
| `416` | `order_limits_contradictory` | `minOrderAmount` is above the largest purchase allowed, `capital × maxOrderPercent / 100` |
| `416` | `invalid_stop_loss_percent` | Not a percentage above zero and up to 100 |
| `416` | `invalid_take_profit_percent` | The same |
| `416` | `invalid_trailing_stop_percent` | The same |
| `416` | `invalid_max_order_percent` | The same |
| `416` | `invalid_min_order_amount` | Not valid, below the purchase minimum of the platform, or above `capital` |
| `416` | `invalid_auto_pause_loss` | Not a percentage above zero and up to 100 |
| `416` | `invalid_auto_pause_streak` | Not a whole number from one |
| `422` | `invalid_name` | `name` is empty or longer than 120 characters |
| `422` | `invalid_asset` | An asset is unknown or unavailable, or `assets` is not a list |
| `422` | `invalid_risk` | `risk` is not one of the five profiles |
| `422` | `invalid_frequency` | `frequency` is unknown, or `AUTO` on a `DCA` |
| `422` | `invalid_end_date` | `endDate` is not a day in the future |
| `422` | `invalid_allocation` | `allocation` is not `AUTO` |
| `422` | `invalid_closing` | `closing` is not `SELL_ALL` or `KEEP` |
| `422` | `invalid_notify_mode` | `notifyMode` is not one of the four modes |
| `422` | `invalid_include_closed` | `includeClosed` is not a boolean value |
| `422` | `invalid_action` | The transition is not `PAUSE`, `RESUME` or `CLOSE` |
| `422` | `invalid_stop_loss` | The switch is not a boolean value |
| `422` | `invalid_take_profit` | The same |
| `422` | `invalid_trailing_stop` | The same |
| `422` | `invalid_order_limits` | The same |
| `422` | `invalid_auto_pause` | The same |

An empty `strategy`, or a model without a uuid, throws a `TypeError` before any request is sent.

## Related

- [Bots](bot.md) — the bot that serves the module and holds the funds; a strategy that is not `CLOSED` keeps it from being detached or closed
- [Bank accounts](bank.md) — the EUR account of the bot, which funds the purchases and receives the sales
- [Trading](trading.md) — the orders a strategy places, and what they became
- [Custody wallets](custody.md) — where a `DCA`, and a `KEEP` closing, deliver the assets
- [Amounts](../concepts.md#amounts) — why this resource answers its EUR amounts as strings
- [Pagination](../concepts.md#pagination) — `offset`, `limit`, `{ count, items }`, and the window of the journal
- [Query booleans](../concepts.md#query-booleans) — `includeClosed`
- [Webhooks](webhooks.md) — `aitrading.setup`, `aitrading.action`
- [Errors](../errors.md#common-errors) — the error body and the common codes
