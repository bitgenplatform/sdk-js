// `client.organization` against the mock API (contract § 11 quinquies, the configuration included).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { CustomerNotification } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const OTHER = '5b350bb6-a07b-49be-9735-77d2ae42c6dc'
const FEES = { deposit: { percent: -1, fiat: -1 }, transaction: { percent: -1, fiat: -1 }, staking: { percent: -1, fiat: -1 }, custody: { percent: -1, fiat: -1 }, exit: { percent: -1, fiat: -1 } }

const ORGANIZATION = {
  uuid: SCOPE, createdAt: 1777026074, state: 'ENABLED',
  address: { uuid: 'addr-uuid', address: '470 Prom. des Anglais, 06200 Nice' },
  hub: { uuid: 'hub-uuid', updatedAt: 1777026027, createdAt: 1777026027, state: 'ENABLED', isAvailable: true, name: 'Ledgity', options: {} },
  name: 'Ledgity', registrationNumber: '834477747', vat: 'FR23834477747',
  options: { canMandate: false, openApi: true }, mode: 'enterprise', fees: FEES,
  owner: { uuid: 'owner-uuid', login: 'jb@bitgen.com', firstname: 'Jean-Baptiste', lastname: 'Sicard' },
}

// In the list the address is the text of the address, and the hub is the short form
const LISTED = {
  uuid: SCOPE, createdAt: 1777026074, state: 'ENABLED', address: '470 Prom. des Anglais, 06200 Nice',
  hub: { uuid: 'hub-uuid', state: 'ENABLED', name: 'Ledgity', options: {} },
  name: 'Ledgity', registrationNumber: '834477747', vat: 'FR23834477747',
  options: { canMandate: false, openApi: true }, mode: 'enterprise', fees: FEES, owner: ORGANIZATION.owner,
}

const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const CONFIG = {
  uuid: 'config-uuid', state: 'CREATED',
  data: {
    global: {
      domain: 'app.example.com', user_can_actions: true,
      users_notifications: { identity_validated: true, identity_step_rejected: true, identity_step_requested: true, identity_renewed: true, identity_expiring: true, bank_credited: false, custody_received: true, trading_sell_credited: false },
      apps_access: { bitgen_cgp: true },
    },
    interface: { logo: 'data:image/png;base64,iVBORw0=', color: '#1A1145', textColor: '#FFFFFF' },
  },
}
const configRoute = (req, res) => {
  const payload = req.method === 'GET' ? CONFIG : []
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  [`/config/${SCOPE}`]: configRoute,
  [`/config/${OTHER}`]: configRoute,
  '/organization': [200, { count: 1, items: [LISTED] }],
  [`/organization/${SCOPE}`]: (req, res) => {
    const payload = req.method === 'GET' ? ORGANIZATION : []
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/organization/${OTHER}`]: [200, { ...ORGANIZATION, uuid: OTHER, name: 'Iceblock' }],
  '/organization/nope': error(404, 'unknown_organization'),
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

test('organization.create is not offered — BITGEN opens the organizations', () => {
  assert.equal('create' in client.organization, false)
})

test('organization.list → GET /organization with the query', async () => {
  assert.deepEqual(await client.organization.list(), { count: 1, items: [LISTED] })
  assert.equal(api.last().url, '/organization')
  await client.organization.list({ offset: 0, limit: 50, includeClosed: true })
  assert.equal(api.last().url, '/organization?offset=0&limit=50&includeClosed=true')
})

test('organization.get → the scope by default, the organization given otherwise', async () => {
  const organization = await client.organization.get()
  assert.deepEqual(organization, ORGANIZATION)
  assert.equal(api.last().url, `/organization/${SCOPE}`)
  // by uuid, and by model
  await client.organization.get(OTHER)
  assert.equal(api.last().url, `/organization/${OTHER}`)
  await client.organization.get(organization)
  assert.equal(api.last().url, `/organization/${SCOPE}`)
  await rejectsWith(() => client.organization.get('nope'), 404, 'unknown_organization')
  await assert.rejects(() => client.organization.get(''), { name: 'TypeError', message: 'organization must be a non-empty string, or a model with a non-empty uuid' })
})

test('organization.update → PUT, and close → DELETE', async () => {
  await client.organization.update(SCOPE, { name: 'Ledgity SAS', owner: 'other-uuid', options: { canMandate: true } })
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/organization/${SCOPE}`)
  assert.deepEqual(api.lastBody(), { name: 'Ledgity SAS', owner: 'other-uuid', options: { canMandate: true } })
  await client.organization.close(SCOPE)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/organization/${SCOPE}`)
})

test('the organization is encoded as a path segment, never sent as is', async () => {
  const api2 = await startMockApi({
    '/organization/org%2F1': [200, {}],
    '/organization/org%3Fx%3D1': [200, []],
  })
  const other = clientFor(api2.port, { scope: SCOPE }).client

  await other.organization.get('org/1')
  assert.equal(api2.last().url, '/organization/org%2F1')

  await other.organization.update('org?x=1', { name: 'ACME' })
  assert.equal(api2.last().url, '/organization/org%3Fx%3D1')

  // `.` and `..` would be normalized away by the URL
  const seen = api2.seen.length
  for (const bad of ['.', '..']) {
    await assert.rejects(() => other.organization.get(bad), { name: 'TypeError', message: 'organization must not be "." or ".."' })
  }
  assert.equal(api2.seen.length, seen, 'nothing was sent')
  api2.stop()
})

test('organization errors → BitgenError { status, code }', async () => {
  const api2 = await startMockApi({
    [`/organization/${SCOPE}`]: error(424, 'organization_has_collaborations'),
  })
  const other = clientFor(api2.port, { scope: SCOPE }).client
  await rejectsWith(() => other.organization.close(SCOPE), 424, 'organization_has_collaborations')
  api2.stop()
})

test('organization.config → GET /config/{organization}, the scope by default, answered raw', async () => {
  const config = await session.organization.config()
  assert.deepEqual(config, CONFIG)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/config/${SCOPE}`)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  assert.equal(config.data.global.users_notifications[CustomerNotification.BANK_CREDITED], false)
  await session.organization.config(OTHER)
  assert.equal(api.last().url, `/config/${OTHER}`)
  await session.organization.config({ ...ORGANIZATION, uuid: OTHER })
  assert.equal(api.last().url, `/config/${OTHER}`)
})

test('organization.configure → PATCH /config/{organization}, the settings sent as given', async () => {
  const settings = { global: { user_can_actions: false, users_notifications: { [CustomerNotification.BANK_CREDITED]: true, custody_received: null } }, interface: { color: '#000000', logo: null } }
  assert.equal(await session.organization.configure(settings), undefined)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/config/${SCOPE}`)
  assert.deepEqual(api.lastBody(), settings)
  await session.organization.configure({}, OTHER)
  assert.equal(api.last().url, `/config/${OTHER}`)
  assert.deepEqual(api.lastBody(), {})
  await session.organization.configure({ global: { domain: 'app.example.com', apps_access: { bitgen_cgp: false } }, theme: 'kept as sent' })
  assert.deepEqual(api.lastBody(), { global: { domain: 'app.example.com', apps_access: { bitgen_cgp: false } }, theme: 'kept as sent' })
  // the API answers an empty object as `[]`: a configuration read is sent back as it is
  await session.organization.configure({ global: { apps_access: [], users_notifications: [] }, interface: [] })
  assert.deepEqual(api.lastBody(), { global: { apps_access: [], users_notifications: [] }, interface: [] })
  await session.organization.configure([])
  assert.deepEqual(api.lastBody(), [])
})

test('the configuration needs a session: a key is refused before any request', async () => {
  const before = api.seen.length
  await assert.rejects(() => client.organization.config(), { name: 'TypeError', message: 'client.organization.config() needs a session: give login and password, or a token, in the configuration' })
  await assert.rejects(() => client.organization.configure({}), { name: 'TypeError', message: 'client.organization.configure() needs a session: give login and password, or a token, in the configuration' })
  assert.equal(api.seen.length, before)
})

test('settings that would overwrite a branch of the configuration are refused before any request', async () => {
  const before = api.seen.length
  const cases = [
    [null, 'settings must be an object: { global?, interface? }'],
    [['global'], 'settings must be an object: { global?, interface? }'],
    ['x', 'settings must be an object: { global?, interface? }'],
    [{ global: 'x' }, 'settings.global must be an object'],
    [{ global: null }, 'settings.global must be an object'],
    [{ interface: ['logo'] }, 'settings.interface must be an object'],
    [{ global: { domain: 5 } }, 'settings.global.domain must be a string or null'],
    [{ interface: { logo: {} } }, 'settings.interface.logo must be a string or null'],
    [{ interface: { color: 0 } }, 'settings.interface.color must be a string or null'],
    [{ interface: { textColor: false } }, 'settings.interface.textColor must be a string or null'],
    [{ global: { user_can_actions: 'yes' } }, 'settings.global.user_can_actions must be true, false or null'],
    [{ global: { apps_access: true } }, 'settings.global.apps_access must be an object'],
    [{ global: { users_notifications: true } }, 'settings.global.users_notifications must be an object, by email'],
    [{ global: { users_notifications: [true] } }, 'settings.global.users_notifications must be an object, by email'],
    [{ global: { users_notifications: { bank_credited: 1 } } }, 'settings.global.users_notifications.bank_credited must be true, false or null'],
  ]
  for (const [settings, message] of cases) {
    await assert.rejects(() => session.organization.configure(settings), { name: 'TypeError', message })
  }
  await assert.rejects(() => session.organization.config(''), { name: 'TypeError', message: 'organization must be a non-empty string, or a model with a non-empty uuid' })
  assert.equal(api.seen.length, before)
})

test('the configuration → BitgenError { status, code }', async () => {
  const cases = [[403, 'config_not_addressable_by_api'], [403, 'forbidden_permission'], [403, 'identity_not_verified'], [404, 'unknown_organization'], [410, 'organization_closed']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], [`/config/${SCOPE}`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.organization.config(), status, code)
      await rejectsWith(() => c.organization.configure({ interface: { color: '#000000' } }), status, code)
    } finally {
      failing.stop()
    }
  }
})
