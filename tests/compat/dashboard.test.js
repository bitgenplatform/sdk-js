// `client.dashboard` against the mock API (contract § 11 undecies): the dashboard of an organization and of a customer.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { DashboardAction } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const USER = '3c9e7a51-2b4d-4f6a-8e1c-5d7b9a0f2e48'
const OTHER = '5d1e3f7a-9b2c-4d6e-8f0a-1b3c5d7e9f2a'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const HISTORY = { d: [[1796150000, 3861.54]], w: [[1796150000, 3861.54]], m: [[1796150000, 3861.54]], y: [[1796150000, 3861.54]], all: [[1796150000, 3861.54]] }
const ORGANIZATION_BOARD = {
  at: 1796150000,
  aum: { total: 3861.54, month: 2.5 },
  clients: { active: 9, new: 1 },
  performance: { value: -4.51, market: 14.65 },
  staking: { revenues: 374.42, apy: 3.1 },
  capital: HISTORY,
  assets: [{ label: 'Ethereum', value: 62.5 }, { label: 'Euro', value: 37.5 }],
  alerts: { count: 2, items: [{ uuid: 'alert-uuid', state: 'OPEN', severity: 'WARNING', type: 'KYT' }] },
  transactions: [
    { name: 'Jane Doe', action: 'deposit', asset: 'EUR', amount: 500, value: 500, date: 1796140000 },
    { name: '', action: 'claim', asset: 'ETH', amount: 0.002, value: null, date: 1796130000 },
  ],
}
const CUSTOMER_BOARD = { accounts: { euro: 120.5, crypto: 980.12, staking: 0 }, capital: HISTORY, assets: [{ label: 'Euro', value: 100 }] }

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/crypto/overview': [200, ORGANIZATION_BOARD],
  [`/crypto/overview/${USER}`]: [200, CUSTOMER_BOARD],
  [`/crypto/overview/${OTHER}`]: error(404, 'unknown_overview'),
}

let api
let session
let keyed

before(async () => {
  api = await startMockApi(ROUTES)
  session = clientFor(api.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
  keyed = clientFor(api.port, { scope: SCOPE, apiKey: 'a-long-api-key-value' }).client
})

after(() => api.stop())

test('organization → GET /crypto/overview, answered as is, with a key or a session', async () => {
  const board = await keyed.dashboard.organization()
  assert.deepEqual(board, ORGANIZATION_BOARD)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, '/crypto/overview')
  assert.equal(api.last().headers['api-key'], 'a-long-api-key-value')
  assert.equal(api.last().headers['bitgen-scope'], SCOPE)
  assert.ok(!('accounts' in board))
  assert.equal(board.transactions[1].action, DashboardAction.CLAIM)

  await session.dashboard.organization()
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('organization answers the dashboard of the caller when the API does — told apart by `accounts`', async () => {
  const api2 = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], '/crypto/overview': [200, CUSTOMER_BOARD] })
  try {
    const signed = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jane@acme.com', password: 'secret-password' }).client
    const board = await signed.dashboard.organization()
    assert.deepEqual(board, CUSTOMER_BOARD)
    assert.ok('accounts' in board)
  } finally {
    api2.stop()
  }
})

test('customer → GET /crypto/overview/{user}, by uuid or by model', async () => {
  assert.deepEqual(await keyed.dashboard.customer(USER), CUSTOMER_BOARD)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/crypto/overview/${USER}`)
  await session.dashboard.customer({ uuid: USER })
  assert.equal(api.last().url, `/crypto/overview/${USER}`)
  await rejectsWith(() => keyed.dashboard.customer(OTHER), 404, 'unknown_overview')
})

test('the person is encoded as a path segment, and an empty one is refused before any request', async () => {
  const api2 = await startMockApi({ '/crypto/overview/a%2Fb': error(404, 'not_found') })
  try {
    const routes = clientFor(api2.port, { scope: SCOPE, apiKey: 'a-long-api-key-value' }).client
    await rejectsWith(() => routes.dashboard.customer('a/b'), 404, 'not_found')
    assert.equal(api2.last().url, '/crypto/overview/a%2Fb')
    const sent = api2.seen.length
    for (const bad of ['', ' ', '.', '..']) {
      await assert.rejects(() => routes.dashboard.customer(bad), { name: 'TypeError' }, `user ${bad}`)
    }
    await assert.rejects(() => routes.dashboard.customer({ uuid: '' }), { message: 'user must be a non-empty string, or a model with a non-empty uuid' })
    assert.equal(api2.seen.length, sent)
  } finally {
    api2.stop()
  }
})

test('every method takes a key: nothing is refused before the request', () => {
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(keyed.dashboard)).filter((name) => name !== 'constructor')
  assert.deepEqual(methods.sort(), ['customer', 'organization'])
})
