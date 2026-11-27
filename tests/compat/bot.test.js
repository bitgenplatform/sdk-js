// `client.bot` smoke tests against the mock API (contract § 11 bis).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { BotApplicationState, BotState, ExtensionCategory, ExtensionState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const BOT = '9f8e7d6c-5b4a-4938-8271-605f4e3d2c1b'
const MODULE = '1a2b3c4d-5e6f-4071-8293-a4b5c6d7e8f9'
const EXTENSION = {
  uuid: 'ext-uuid', state: 'ENABLED', name: 'auto-trading', category: 'AI',
  label: { fr: 'IA trading bot', en: 'AI trading bot' },
}
const APPLICATION = { uuid: MODULE, createdAt: 1701100000, state: 'ENABLED', extension: EXTENSION }
const BOT_BODY = {
  uuid: BOT, createdAt: 1701100000, state: 'ENABLED', isAvailable: true,
  login: `bot_xTsIUym8872s@${SCOPE}`, applications: [APPLICATION],
}

const ROUTES = {
  '/bot': (req, res) => {
    const [status, payload] = req.method === 'POST' ? [201, { uuid: BOT }] : [200, { count: 1, items: [BOT_BODY] }]
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/bot/${BOT}`]: [200, BOT_BODY],
  [`/bot/${BOT}/assign`]: [200, { count: 1, items: [APPLICATION] }],
  [`/bot/${BOT}/assign/${MODULE}`]: [200, { uuid: BOT }],
  '/bot/nope': error(404, 'unknown_bot'),
}

let api
let client

before(async () => {
  api = await startMockApi(ROUTES)
  client = clientFor(api.port, { scope: SCOPE }).client
})

after(() => api.stop())

test('bot.create → POST /bot with no body', async () => {
  assert.deepEqual(await client.bot.create(), { uuid: BOT })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, '/bot')
  assert.equal(api.last().body, '')
})

test('bot.list → GET /bot with the query', async () => {
  const page = await client.bot.list()
  assert.deepEqual(page, { count: 1, items: [BOT_BODY] })
  assert.equal(page.items[0].state, BotState.ENABLED)
  assert.equal(page.items[0].applications[0].state, BotApplicationState.ENABLED)
  assert.equal(page.items[0].applications[0].extension.state, ExtensionState.ENABLED)
  assert.equal(page.items[0].applications[0].extension.category, ExtensionCategory.AI)
  assert.equal(api.last().url, '/bot')
  await client.bot.list({ offset: 0, limit: 50, includeClosed: true })
  assert.equal(api.last().url, '/bot?offset=0&limit=50&includeClosed=true')
  await client.bot.list({ includeClosed: false })
  assert.equal(api.last().url, '/bot?includeClosed=false')
})

test('bot.get → GET /bot/{uuid}, the same fields as the list', async () => {
  const bot = await client.bot.get(BOT)
  assert.deepEqual(bot, BOT_BODY)
  for (const hidden of ['account', 'client', 'action', 'identity', 'canLogin', 'bot']) {
    assert.equal(bot[hidden], undefined, `${hidden} is not answered by this route`)
  }
  assert.equal(api.last().url, `/bot/${BOT}`)
  await assert.rejects(() => client.bot.get(''), { name: 'TypeError', message: 'bot must be a non-empty string, or a model with a non-empty uuid' })
  await rejectsWith(() => client.bot.get('nope'), 404, 'unknown_bot')
})

test('bot.assign and bot.detach → PATCH and DELETE /bot/{uuid}/assign/{module}', async () => {
  assert.equal(await client.bot.assign(BOT, MODULE), undefined)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/bot/${BOT}/assign/${MODULE}`)
  assert.equal(await client.bot.detach(BOT, MODULE), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/bot/${BOT}/assign/${MODULE}`)
  await assert.rejects(() => client.bot.assign(BOT, ''), { name: 'TypeError', message: 'module must be a non-empty string, or a model with a non-empty uuid' })
})

test('bot.modules → GET /bot/{uuid}/assign, not paginated', async () => {
  assert.deepEqual(await client.bot.modules(BOT), { count: 1, items: [APPLICATION] })
  assert.equal(api.last().url, `/bot/${BOT}/assign`)
})

test('bot.close → DELETE /bot/{uuid}', async () => {
  assert.equal(await client.bot.close(BOT), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/bot/${BOT}`)
})

test('bot: the bot and the module are accepted as models', async () => {
  await client.bot.get(BOT_BODY)
  assert.equal(api.last().url, `/bot/${BOT}`)
  await client.bot.assign({ uuid: BOT }, APPLICATION)
  assert.equal(api.last().url, `/bot/${BOT}/assign/${MODULE}`)
  await client.bot.modules(BOT_BODY)
  assert.equal(api.last().url, `/bot/${BOT}/assign`)
})

test('bot errors → BitgenError { status, code }', async () => {
  const cases = [
    [422, 'invalid_include_closed'],
    [426, 'bots_quota_exceeded'],
    [412, 'application_already_assigned'],
    [412, 'unable_to_delete_assigned_bot'],
    [403, 'forbidden_permission'],
  ]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/bot': error(status, code), [`/bot/${BOT}`]: error(status, code), [`/bot/${BOT}/assign/${MODULE}`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE })
      await rejectsWith(() => c.bot.list({ includeClosed: true }), status, code)
      await rejectsWith(() => c.bot.close(BOT), status, code)
      await rejectsWith(() => c.bot.assign(BOT, MODULE), status, code)
    } finally {
      failing.stop()
    }
  }
})
