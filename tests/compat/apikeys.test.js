// `client.apikeys` smoke tests against the mock API (contract § 11).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { ApikeyDuration, ApikeyState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const KEY = '7081a2b3-c4d5-4e6f-9081-a2b3c4d5e6f7'
const APIKEY = {
  uuid: KEY, state: 'ENABLED', name: 'backend', permissions: ['asset.read', 'customer.write'], expireAt: 1800000000, createdAt: 1700000000,
  organization: { uuid: SCOPE, state: 'ENABLED', name: 'BITGEN', hub: null, owner: { uuid: 'o', login: 'admin@bitgen.com', firstname: 'Ada', lastname: null } },
}
const UNKNOWN = '00000000-0000-4000-8000-000000000000'
const SECRET = 'a3f1'.repeat(16)
const TOKEN = 'session-access-token'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const LOG = { date: 1700000000, path: 'GET /custody/…', payload: '{"user":"***"}', status: 200, error: null }

/** Answers `[status, payload]` by method on one path */
const byMethod = (answers) => (req, res) => {
  const [status, payload] = answers[req.method] ?? error(405, 'method_not_allowed')
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  [`/organization/${SCOPE}/apikeys`]: byMethod({ GET: [200, { count: 1, items: [APIKEY] }], POST: [201, { apiKey: SECRET, name: 'backend' }] }),
  [`/organization/${SCOPE}/apikeys/${KEY}`]: byMethod({ GET: [200, APIKEY], DELETE: [200, []] }),
  [`/organization/${SCOPE}/apikeys/${KEY}/logs`]: [200, { count: 1, items: [LOG] }],
  [`/organization/${SCOPE}/apikeys/${UNKNOWN}`]: error(404, 'unknown_apikey'),
  [`/organization/${SCOPE}/apikeys/${KEY.toUpperCase()}`]: [200, APIKEY],
}

let api
let client
let session

before(async () => {
  api = await startMockApi(ROUTES)
  client = clientFor(api.port, { scope: SCOPE }).client
  session = clientFor(api.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
})

after(() => api.stop())

test('apikeys.list → GET /organization/<scope>/apikeys with the query', async () => {
  assert.deepEqual(await client.apikeys.list(), { count: 1, items: [APIKEY] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys`)
  await client.apikeys.list({ offset: 0, limit: 50, includeRevoked: true })
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys?offset=0&limit=50&includeRevoked=true`)
  await client.apikeys.list({ includeRevoked: false })
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys?includeRevoked=false`)
})

test('apikeys.get → GET /organization/<scope>/apikeys/{uuid}', async () => {
  const key = await client.apikeys.get(KEY)
  assert.deepEqual(key, APIKEY)
  assert.equal(key.state, ApikeyState.ENABLED)   // the state compares with the constant
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}`)
  await assert.rejects(() => client.apikeys.get(''), { name: 'TypeError', message: 'apikey must be a non-empty string, or a model with a non-empty uuid' })
  await rejectsWith(() => client.apikeys.get(UNKNOWN), 404, 'unknown_apikey')
})

test('apikeys.logs → GET …/apikeys/{uuid}/logs with the page', async () => {
  assert.deepEqual(await client.apikeys.logs(KEY, { offset: 0, limit: 50 }), { count: 1, items: [LOG] })
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}/logs?offset=0&limit=50`)
  await client.apikeys.logs(KEY)
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}/logs`)
})

test('apikeys errors → BitgenError { status, code }', async () => {
  const cases = [['list', [422, 'invalid_include_revoked']], ['list', [403, 'forbidden_permission']], ['logs', [403, 'forbidden_permission']]]
  for (const [method, [status, code]] of cases) {
    const failing = await startMockApi({ [`/organization/${SCOPE}/apikeys`]: error(status, code), [`/organization/${SCOPE}/apikeys/${KEY}/logs`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE })
      await rejectsWith(method === 'list' ? () => c.apikeys.list({ includeRevoked: true }) : () => c.apikeys.logs(KEY, { offset: 0, limit: 50 }), status, code)
    } finally {
      failing.stop()
    }
  }
})

test('apikeys: the key is accepted as a model', async () => {
  assert.deepEqual(await client.apikeys.get(APIKEY), APIKEY)
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}`)
  await client.apikeys.logs(APIKEY, { limit: 10 })
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}/logs?limit=10`)
})

test('apikeys.create → POST /organization/<scope>/apikeys with name, permissions and duration — the secret answered once', async () => {
  const created = await session.apikeys.create('backend', ['asset.read', 'customer.write'], ApikeyDuration.THREE_MONTHS)
  assert.deepEqual(created, { apiKey: SECRET, name: 'backend' })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys`)
  assert.deepEqual(api.lastBody(), { name: 'backend', permissions: ['asset.read', 'customer.write'], duration: '3month' })
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.apikeys.create('n'.repeat(254) + '😀', ['asset.read'], ApikeyDuration.ONE_YEAR)
  assert.deepEqual(api.lastBody(), { name: 'n'.repeat(254) + '😀', permissions: ['asset.read'], duration: '1year' })
  await session.apikeys.create('x', ['asset.read'], ApikeyDuration.ONE_MONTH)
  assert.equal(api.lastBody().duration, '1month')
})

test('apikeys.create needs a session: a key is refused before any request', async () => {
  const before = api.seen.length
  await assert.rejects(() => client.apikeys.create('backend', ['asset.read'], ApikeyDuration.ONE_MONTH), {
    name: 'TypeError',
    message: 'client.apikeys.create() needs a session: give login and password, or a token, in the configuration',
  })
  assert.equal(api.seen.length, before)
})

test('apikeys.create refuses a bad name, bad permissions or an unknown duration before any request', async () => {
  const before = api.seen.length
  const name = { name: 'TypeError', message: 'name must be a non-empty string of at most 255 characters' }
  for (const bad of ['', '   ', 'n'.repeat(256), 'n'.repeat(255) + '😀', 5, null, undefined, ['backend']]) {
    await assert.rejects(() => session.apikeys.create(bad, ['asset.read'], ApikeyDuration.ONE_MONTH), name)
  }
  const permissions = { name: 'TypeError', message: 'permissions must be a non-empty list of non-empty strings' }
  for (const bad of [[], ['asset.read', ''], ['  '], [['asset.read']], [5], 'asset.read', null, undefined, { 0: 'asset.read' }]) {
    await assert.rejects(() => session.apikeys.create('backend', bad, ApikeyDuration.ONE_MONTH), permissions)
  }
  const duration = { name: 'TypeError', message: 'duration must be 1month, 3month or 1year' }
  for (const bad of ['2month', '1MONTH', 'ONE_MONTH', '', 1, null, undefined]) {
    await assert.rejects(() => session.apikeys.create('backend', ['asset.read'], bad), duration)
  }
  assert.equal(api.seen.length, before)
})

test('apikeys.create errors → BitgenError { status, code }', async () => {
  const cases = [[400, 'wildcard_permission_forbidden'], [400, 'unknown_permission_nope.read'], [403, 'cannot_delegate_permission'], [412, 'api_disabled']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], [`/organization/${SCOPE}/apikeys`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.apikeys.create('backend', ['asset.read'], ApikeyDuration.ONE_MONTH), status, code)
    } finally {
      failing.stop()
    }
  }
})

test('apikeys.revoke → DELETE /organization/<scope>/apikeys/{uuid}, with a key or a session', async () => {
  assert.equal(await client.apikeys.revoke(KEY), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}`)
  assert.equal(api.last().headers['api-key'], 'secret')
  await session.apikeys.revoke(APIKEY)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY}`)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await rejectsWith(() => client.apikeys.revoke(UNKNOWN), 404, 'unknown_apikey')
})

test('apikeys: the key is named by its uuid only — its secret, its hash or any other text is refused before any request', async () => {
  const before = api.seen.length
  const refused = { name: 'TypeError', message: 'apikey must be the uuid of the key, never its secret' }
  for (const bad of [SECRET, 'nope', `${KEY} `, `x${KEY}`, KEY.replaceAll('-', ''), '$2y$10$abcdefghijklmnopqrstuv', { uuid: SECRET }]) {
    await assert.rejects(() => client.apikeys.get(bad), (err) => {
      assert.equal(err.name, refused.name)
      assert.equal(err.message, refused.message)
      assert.ok(!err.message.includes(SECRET))
      return true
    })
    await assert.rejects(() => client.apikeys.logs(bad), refused)
    await assert.rejects(() => client.apikeys.revoke(bad), refused)
  }
  await assert.rejects(() => client.apikeys.revoke(''), { name: 'TypeError', message: 'apikey must be a non-empty string, or a model with a non-empty uuid' })
  assert.equal(api.seen.length, before)
  await client.apikeys.get(KEY.toUpperCase())
  assert.equal(api.last().url, `/organization/${SCOPE}/apikeys/${KEY.toUpperCase()}`)
})
