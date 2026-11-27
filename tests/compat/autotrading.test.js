// `client.autotrading` smoke tests against the mock API (contract § 11 ter).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  StrategyAllocation, StrategyClosing, StrategyExitReason, StrategyFrequency, StrategyIdleReason,
  StrategyJournalEvent, StrategyNotifyMode, StrategyRisk, StrategyState, WebhookEventName,
} from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const STRATEGY = '7b3d9c1e-2f4a-4b8c-9d1e-3f5a7b9c1d2e'
const BOT = '9f8e7d6c-5b4a-4938-8271-605f4e3d2c1b'
const ORDER = 'c4e6a8b0-1d3f-4527-9e8a-6b4c2d0f8e1a'
const GUARDS = {
  stopLoss: true, stopLossPercent: '10',
  takeProfit: true, takeProfitPercent: '25',
  trailingStop: false, trailingStopPercent: '8',
  orderLimits: true, maxOrderPercent: '25', minOrderAmount: '10',
  autoPause: true, autoPauseLoss: '5', autoPauseStreak: '3',
}
const STRATEGY_BODY = {
  uuid: STRATEGY, updatedAt: 1701100800, createdAt: 1701100800, state: 'RUNNING',
  organization: { uuid: SCOPE, state: 'ENABLED', name: 'ACME' },
  bot: {
    uuid: BOT, state: 'ENABLED', login: `bot_xTsIUym8872s@${SCOPE}`,
    account: { firstname: 'Bot-xTsIUym8872s', lastname: null, fin: null },
  },
  name: 'Large cap momentum', assets: ['BTC', 'ETH'], capital: '250.00', installment: null,
  allocation: 'AUTO', allocations: [], reinvest: true, risk: 'DYNAMIC', frequency: 'AUTO',
  endDate: null, closing: 'SELL_ALL', guards: GUARDS, notifyMode: 'THRESHOLDS',
  closedAt: null, nextRunAt: 1701174600, idleReason: null, losingStreak: 0,
  realisedGains: '0.00', trades: 2, engaged: '150.00',
}
const CURVES = {
  history: {
    d: [[1701165600, 160.95], [1701169200, 162.12], [1701172800, 162.81]],
    w: [[1701100800, 0], [1701129600, 158.6], [1701172800, 162.81]],
    m: [[1701100800, 0], [1701129600, 158.6], [1701172800, 162.81]],
    y: [[1701100800, 0], [1701172800, 162.81]],
    all: [[1701100800, 0], [1701172800, 162.81]],
  },
  performance: { d: 1.16, w: 8.54, m: 8.54, y: 8.54, all: 8.54 },
  benchmark: { d: 0.04, w: 0.47, m: 0.47, y: null, all: null },
}
const HISTORY_BODY = {
  ...CURVES,
  value: '162.81', engaged: '150.00', unrealised: '12.81', realisedGains: '0.00', trades: 2,
  distribution: [
    { asset: 'ETH', amount: '101.58', percent: 62.39 },
    { asset: 'BTC', amount: '61.23', percent: 37.61 },
  ],
}
const PORTFOLIO_BODY = {
  ...CURVES, strategies: 1, value: '162.81', engaged: '150.00', unrealised: '12.81', realisedGains: '0.00',
}
const JOURNAL_BODY = {
  count: 2,
  items: [
    { date: 1701104400, event: 'buy', reason: null, asset: 'ETH', amount: '95.00', quantity: '0.05', cash: '95.00', order: ORDER },
    { date: 1701104400, event: 'guard', reason: 'trailing_stop', asset: 'BTC', amount: null, quantity: null, cash: null, order: ORDER },
  ],
}
const FRAME = {
  name: 'Large cap momentum', capital: '250.00', risk: StrategyRisk.DYNAMIC, frequency: StrategyFrequency.AUTO,
  assets: ['BTC', 'ETH'], allocation: StrategyAllocation.AUTO, reinvest: true,
  closing: StrategyClosing.SELL_ALL, notifyMode: StrategyNotifyMode.THRESHOLDS,
  stopLoss: true, stopLossPercent: '10', takeProfit: true, takeProfitPercent: '25',
  trailingStop: false, trailingStopPercent: '8',
  orderLimits: true, maxOrderPercent: '25', minOrderAmount: '10',
  autoPause: true, autoPauseLoss: '5', autoPauseStreak: '3',
}

const ROUTES = {
  '/extension/autotrading/strategy': [201, { uuid: STRATEGY }],
  '/extension/autotrading/strategies': [200, { count: 1, items: [STRATEGY_BODY] }],
  [`/extension/autotrading/strategy/${STRATEGY}`]: (req, res) => {
    const [status, payload] = req.method === 'GET' ? [200, STRATEGY_BODY] : [200, []]
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/extension/autotrading/strategy/${STRATEGY}/history`]: [200, HISTORY_BODY],
  [`/extension/autotrading/strategy/${STRATEGY}/journal`]: [200, JOURNAL_BODY],
  '/extension/autotrading/portfolio': [200, PORTFOLIO_BODY],
  '/extension/autotrading/strategy/nope': error(404, 'unknown_strategy'),
}

let api
let client

before(async () => {
  api = await startMockApi(ROUTES)
  client = clientFor(api.port, { scope: SCOPE }).client
})

after(() => api.stop())

test('autotrading.create → POST the whole frame, amounts and percentages as strings', async () => {
  assert.deepEqual(await client.autotrading.create(FRAME), { uuid: STRATEGY })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, '/extension/autotrading/strategy')
  assert.deepEqual(api.lastBody(), {
    name: 'Large cap momentum', capital: '250.00', risk: 'DYNAMIC', frequency: 'AUTO',
    assets: ['BTC', 'ETH'], allocation: 'AUTO', reinvest: true, closing: 'SELL_ALL', notifyMode: 'THRESHOLDS',
    stopLoss: true, takeProfit: true, trailingStop: false, orderLimits: true, autoPause: true,
    stopLossPercent: '10', takeProfitPercent: '25', trailingStopPercent: '8',
    maxOrderPercent: '25', minOrderAmount: '10', autoPauseLoss: '5', autoPauseStreak: '3',
  })
})

test('autotrading.create: a number is sent as a decimal string, an absent field stays absent', async () => {
  await client.autotrading.create({ name: 'Minimal', capital: 250, risk: StrategyRisk.DCA, frequency: StrategyFrequency.MONTHLY, installment: 50 })
  assert.deepEqual(api.lastBody(), { name: 'Minimal', capital: '250', risk: 'DCA', frequency: 'MONTHLY', installment: '50' })
  await assert.rejects(
    () => client.autotrading.create({ name: 'Bad', capital: '', risk: StrategyRisk.DCA, frequency: StrategyFrequency.DAILY }),
    { name: 'TypeError' },
  )
  await assert.rejects(
    () => client.autotrading.create({ name: 'Bad', capital: '250', risk: StrategyRisk.DYNAMIC, frequency: StrategyFrequency.AUTO, assets: [''] }),
    { name: 'TypeError', message: 'asset must be a uuid or an ISO code, or a model with a non-empty uuid' },
  )
  // a string is iterable: without the guard it would reach the API as one asset per letter
  await assert.rejects(
    () => client.autotrading.create({ name: 'Bad', capital: '250', risk: StrategyRisk.DYNAMIC, frequency: StrategyFrequency.AUTO, assets: 'BTC' }),
    { name: 'TypeError', message: 'assets must be an array of assets, each a uuid or an ISO code, or a model' },
  )
  assert.equal(api.lastBody().name, 'Minimal')
})

test('autotrading.list → GET the strategies with the query', async () => {
  const page = await client.autotrading.list()
  assert.deepEqual(page, { count: 1, items: [STRATEGY_BODY] })
  assert.equal(page.items[0].state, StrategyState.RUNNING)
  assert.equal(page.items[0].allocation, StrategyAllocation.AUTO)
  assert.deepEqual(page.items[0].allocations, [])
  assert.equal(page.items[0].idleReason, null)
  assert.equal(api.last().url, '/extension/autotrading/strategies')
  await client.autotrading.list({ offset: 0, limit: 50, includeClosed: true })
  assert.equal(api.last().url, '/extension/autotrading/strategies?offset=0&limit=50&includeClosed=true')
})

test('autotrading.get → GET one strategy, by uuid or by model', async () => {
  const strategy = await client.autotrading.get(STRATEGY)
  assert.deepEqual(strategy, STRATEGY_BODY)
  assert.equal(strategy.guards.trailingStopPercent, '8')
  assert.equal(strategy.bot.account.lastname, null)
  await client.autotrading.get(strategy)
  assert.equal(api.last().url, `/extension/autotrading/strategy/${STRATEGY}`)
  await assert.rejects(() => client.autotrading.get(''), { name: 'TypeError', message: 'strategy must be a non-empty string, or a model with a non-empty uuid' })
  await rejectsWith(() => client.autotrading.get('nope'), 404, 'unknown_strategy')
})

test('autotrading.update → PUT the whole frame', async () => {
  assert.equal(await client.autotrading.update(STRATEGY, { ...FRAME, capital: '400.00' }), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/extension/autotrading/strategy/${STRATEGY}`)
  assert.equal(api.lastBody().capital, '400.00')
})

test('autotrading.pause, resume and close → PATCH the action', async () => {
  for (const [call, action] of [['pause', 'PAUSE'], ['resume', 'RESUME'], ['close', 'CLOSE']]) {
    assert.equal(await client.autotrading[call](STRATEGY), undefined)
    assert.equal(api.last().method, 'PATCH')
    assert.equal(api.last().url, `/extension/autotrading/strategy/${STRATEGY}`)
    assert.deepEqual(api.lastBody(), { action })
  }
})

test('autotrading.history → the curves, the figures and the distribution', async () => {
  const history = await client.autotrading.history(STRATEGY)
  assert.deepEqual(history, HISTORY_BODY)
  assert.equal(history.benchmark.all, null)
  assert.equal(history.value, '162.81')
  assert.equal(history.distribution[0].percent + history.distribution[1].percent, 100)
  assert.equal(api.last().url, `/extension/autotrading/strategy/${STRATEGY}/history`)
})

test('autotrading.journal → the lines, the most recent first, paginated', async () => {
  const page = await client.autotrading.journal(STRATEGY)
  assert.deepEqual(page, JOURNAL_BODY)
  assert.equal(page.items[0].event, StrategyJournalEvent.BUY)
  assert.equal(page.items[1].reason, StrategyExitReason.TRAILING_STOP)
  assert.equal(page.items[1].quantity, null)
  await client.autotrading.journal(STRATEGY, { offset: 10, limit: 50 })
  assert.equal(api.last().url, `/extension/autotrading/strategy/${STRATEGY}/journal?offset=10&limit=50`)
})

test('autotrading.portfolio → the totals of the organization', async () => {
  const portfolio = await client.autotrading.portfolio()
  assert.deepEqual(portfolio, PORTFOLIO_BODY)
  assert.equal(portfolio.strategies, 1)
  assert.equal(api.last().url, '/extension/autotrading/portfolio')
})

test('the two events of the resource are in the catalogue of the SDK', () => {
  assert.equal(WebhookEventName.AITRADING_SETUP, 'aitrading.setup')
  assert.equal(WebhookEventName.AITRADING_ACTION, 'aitrading.action')
  assert.equal(StrategyIdleReason.BOT_UNAVAILABLE, 'bot_unavailable')
})
