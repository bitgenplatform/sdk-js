// `client.core.config/configure` and `client.extension` against the mock API (contract §§ 9 bis and 11 nonies).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { ApplicationEnding, ApplicationState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const OTHER = 'other-org-uuid'
const EXTENSION = '4e6f2a1c-8b3d-4f5e-9a7b-1c2d3e4f5a6b'
const APPLICATION = '9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const PRIVATE_KEY = 'a-private-key-of-the-custodian'
const API_KEY = 'an-api-key-of-the-custodian'

const SETTINGS = {
  CUSTODY: {
    enabled: true,
    provider: 'fireblocks',
    config: [
      { name: 'apiKey', data: { type: 'password', value: '***' } },
      { name: 'privateKey', data: { type: 'password', value: '***' } },
      { name: 'webhook_receiver', data: { type: 'webhook', value: 'https://api.bitgen.com/custody/webhooks/token' } },
    ],
  },
  STAKING: { enabled: true, provider: null, config: [] },
}
const EXTENSION_ITEM = {
  uuid: EXTENSION, state: 'ENABLED', name: 'auto-trading', category: 'AI',
  label: { fr: 'Trading automatique', en: 'Automated trading' }, description: { fr: 'Un robot', en: 'A bot' },
  config: { version: '1.0.0', url: 'www.bitgen.com', access: '/autotrading', logo: 'data:image/svg+xml;base64,PHN2Zy8+', banner: 'data:image/png;base64,iVBORw0=' },
  price: { setup: 0, amount: 350, cycle: 'monthly', by: 'organization' },
}
const APPLICATION_ITEM = {
  uuid: APPLICATION, createdAt: 1794233124, state: 'ENABLED',
  extension: { uuid: EXTENSION, state: 'ENABLED' },
  bot: { uuid: 'bot-uuid', state: 'ENABLED', login: 'bot_x@org-uuid', bot: true },
  nextPaymentAt: 1796825402, ending: null, endingAt: null,
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  [`/applications/${SCOPE}/core`]: (req, res, raw) => {
    if (req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(SETTINGS))
      return
    }
    // the API echoes a body it refused: the secrets must not reach the error
    const refused = raw.includes(PRIVATE_KEY)
    res.writeHead(refused ? 400 : 200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(refused ? { error: true, message: `bad config ${API_KEY} ${PRIVATE_KEY}`, code: 400 } : []))
  },
  [`/applications/${OTHER}/core`]: [200, []],
  '/applications/extensions': [200, { count: 1, items: [EXTENSION_ITEM] }],
  [`/applications/extensions/${EXTENSION}`]: [200, EXTENSION_ITEM],
  [`/applications/${SCOPE}/apps`]: [200, { count: 1, items: [APPLICATION_ITEM] }],
  [`/applications/${OTHER}/apps`]: [200, { count: 0, items: [] }],
  [`/applications/${SCOPE}/extension`]: [201, { uuid: APPLICATION }],
  [`/applications/extensions/${APPLICATION}/activate`]: [200, { state: 'PENDING' }],
  '/applications/extensions/withdrawn/activate': [200, []],
  [`/applications/extensions/${APPLICATION}/suspend`]: [200, { ending: 'SUSPEND', endingAt: 1796825402 }],
  [`/applications/extensions/${APPLICATION}/cancel`]: [200, []],
  '/applications/extensions/locked/activate': error(403, 'application_locked'),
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

test('core.config → GET /applications/{organization}/core, the scope by default', async () => {
  assert.deepEqual(await keyed.core.config(), SETTINGS)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/applications/${SCOPE}/core`)
  // another organization, by uuid or by model
  await keyed.core.config(OTHER)
  assert.equal(api.last().url, `/applications/${OTHER}/core`)
  await keyed.core.config({ uuid: OTHER })
  assert.equal(api.last().url, `/applications/${OTHER}/core`)
})

test('core.config answers an empty object for an organization that never configured anything — the API answers a list', async () => {
  assert.deepEqual(await keyed.core.config(OTHER), {})
})

test('core.configure → PUT /applications/{organization}/core with the settings as given', async () => {
  await session.core.configure(SETTINGS)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/applications/${SCOPE}/core`)
  assert.deepEqual(api.lastBody(), SETTINGS)
})

test('core.configure keeps the secrets sent out of the error, the mask apart', async () => {
  const settings = {
    CUSTODY: {
      enabled: true,
      provider: 'fireblocks',
      config: [
        { name: 'apiKey', data: { type: 'password', value: API_KEY } },
        { name: 'privateKey', data: { type: 'password', value: PRIVATE_KEY } },
      ],
    },
  }
  await rejectsWith(() => session.core.configure(settings), 400, 'bad config [redacted] [redacted]')
  assert.deepEqual(api.lastBody(), settings)
  // the fields by name, as an object — the API reads that too: the secrets are kept out the same way
  const byName = { CUSTODY: { ...settings.CUSTODY, config: { apiKey: settings.CUSTODY.config[0], privateKey: settings.CUSTODY.config[1] } } }
  await rejectsWith(() => session.core.configure(byName), 400, 'bad config [redacted] [redacted]')
})

test('core.configure sends a config that is not a list as given — the API refuses it, the SDK does not break on it', async () => {
  const before = api.seen.length
  await session.core.configure({ AML: { enabled: true, provider: 'scorechain', config: { name: 'api_key' } } }, OTHER)
  assert.equal(api.seen.length, before + 1)
})

test('core.configure needs a session, and an object of settings — both refused before any request', async () => {
  const sent = api.seen.length
  await assert.rejects(() => keyed.core.configure(SETTINGS), {
    name: 'TypeError',
    message: 'client.core.configure() needs a session: give login and password, or a token, in the configuration',
  })
  for (const bad of [null, [], 'CUSTODY', 12]) {
    await assert.rejects(() => session.core.configure(bad), { name: 'TypeError', message: 'settings must be an object, by connector type' })
  }
  assert.equal(api.seen.length, sent)
})

test('extension.list and extension.get → the catalogue, with a key', async () => {
  assert.deepEqual(await keyed.extension.list(), { count: 1, items: [EXTENSION_ITEM] })
  assert.equal(api.last().url, '/applications/extensions')
  assert.deepEqual(await keyed.extension.get(EXTENSION), EXTENSION_ITEM)
  assert.equal(api.last().url, `/applications/extensions/${EXTENSION}`)
  await keyed.extension.get(EXTENSION_ITEM)
  assert.equal(api.last().url, `/applications/extensions/${EXTENSION}`)
})

test('extension.installed → GET /applications/{organization}/apps, the scope by default', async () => {
  assert.deepEqual(await keyed.extension.installed(), { count: 1, items: [APPLICATION_ITEM] })
  assert.equal(api.last().url, `/applications/${SCOPE}/apps`)
  await keyed.extension.installed(OTHER)
  assert.equal(api.last().url, `/applications/${OTHER}/apps`)
})

test('extension.request → POST /applications/{organization}/extension, the uuid of the extension in the body', async () => {
  assert.deepEqual(await session.extension.request(EXTENSION), { uuid: APPLICATION })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/applications/${SCOPE}/extension`)
  assert.deepEqual(api.lastBody(), { extension: EXTENSION })
  // the extension given as the model of the catalogue
  await session.extension.request(EXTENSION_ITEM)
  assert.deepEqual(api.lastBody(), { extension: EXTENSION })
  // an empty extension is refused before any request, as everywhere an identifier is expected
  const sent = api.seen.length
  await assert.rejects(() => session.extension.request('  '), { name: 'TypeError', message: 'extension must be a non-empty string, or a model with a non-empty uuid' })
  assert.equal(api.seen.length, sent)
})

test('extension.activate answers the state after taking up, or null when a scheduled end was withdrawn', async () => {
  assert.equal(await session.extension.activate(APPLICATION), ApplicationState.PENDING)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/applications/extensions/${APPLICATION}/activate`)
  assert.equal(await session.extension.activate('withdrawn'), null)
  await session.extension.activate(APPLICATION_ITEM)
  assert.equal(api.last().url, `/applications/extensions/${APPLICATION}/activate`)
  await rejectsWith(() => session.extension.activate('locked'), 403, 'application_locked')
})

test('extension.suspend and cancel answer the end scheduled, or null when it applied at once', async () => {
  assert.deepEqual(await session.extension.suspend(APPLICATION), { ending: ApplicationEnding.SUSPEND, endingAt: 1796825402 })
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/applications/extensions/${APPLICATION}/suspend`)
  assert.equal(await session.extension.cancel(APPLICATION), null)
  assert.equal(api.last().url, `/applications/extensions/${APPLICATION}/cancel`)
})

test('asking for an extension and changing its course need a session: a key is refused before any request', async () => {
  const sent = api.seen.length
  for (const [name, arg] of [['request', EXTENSION], ['activate', APPLICATION], ['suspend', APPLICATION], ['cancel', APPLICATION]]) {
    await assert.rejects(() => keyed.extension[name](arg), {
      name: 'TypeError',
      message: `client.extension.${name}() needs a session: give login and password, or a token, in the configuration`,
    }, name)
  }
  assert.equal(api.seen.length, sent)
})

test('identifiers are encoded as path segments, and an empty one is refused before any request', async () => {
  const api2 = await startMockApi({
    '/applications/org%2F1/core': [200, []],
    '/applications/extensions/ext%3F1': [200, EXTENSION_ITEM],
    '/applications/extensions/app%2F1/cancel': [200, []],
    '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  })
  const signed = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
  const routes = clientFor(api2.port, { scope: SCOPE, apiKey: 'a-long-api-key-value' }).client
  try {
    await routes.core.config('org/1')
    assert.equal(api2.last().url, '/applications/org%2F1/core')
    await routes.extension.get('ext?1')
    assert.equal(api2.last().url, '/applications/extensions/ext%3F1')
    await signed.extension.cancel('app/1')
    assert.equal(api2.last().url, '/applications/extensions/app%2F1/cancel')
    const sent = api2.seen.length
    for (const bad of ['', '.', '..']) {
      await assert.rejects(() => routes.core.config(bad), { name: 'TypeError' }, `organization ${bad}`)
      await assert.rejects(() => routes.extension.get(bad), { name: 'TypeError' }, `extension ${bad}`)
      await assert.rejects(() => routes.extension.installed(bad), { name: 'TypeError' }, `installed ${bad}`)
      await assert.rejects(() => signed.extension.activate(bad), { name: 'TypeError' }, `application ${bad}`)
    }
    assert.equal(api2.seen.length, sent)
  } finally {
    api2.stop()
  }
})
