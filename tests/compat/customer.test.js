// `client.customer` smoke tests against the mock API (contract § 4, its compliance calls included).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { CollaborationRole, Locale, OrganizationCategory } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const UUID = '0f8c3a1e-7b2d-4e5f-9a6b-1c2d3e4f5a6b'
const IDENTITY = {
  uuid: 'i', state: 'VALIDATED', mode: 'KYC',
  form: { european_residency: true, ppe: false, ppp: false, source_income: 'salary', net_income: '3000', experience: 'some', submittedAt: 1700000000, score: 10 },
  data: { steps: { info: { status: 'VALIDATED', submittedAt: 1700000000 } }, notifications: true, verificationUrl: null },
  validatedAt: 1700000000, expiresAt: 1800000000, renewalNotifiedAt: null,
}
const SETUP = { theme: 'light', currency: 'EUR', locale: 'FR', choosenOrganization: 'CUSTOMER', needActivation: true, notify: true }
const ACCOUNT_FIELDS = { email: 'jean@valjean.fr', firstname: 'Jean', lastname: 'Valjean', fin: null, birthdate: null, phoneNumber: null, phoneZone: null, referralCode: 'JV1' }
const CUSTOMER = {
  uuid: UUID, state: 'CREATED', isAvailable: true, createdAt: 1700000000, login: 'jean@valjean.fr', canLogin: false,
  account: { ...ACCOUNT_FIELDS, address: { uuid: 'a', state: 'ENABLED', address: '1 rue de Paris' } },
  client: { roles: ['ROLE_USER'], hasTfa: false, hasPhishing: false, isValid: true },
  action: { setup: SETUP },
  identity: IDENTITY, business: [],
  collaborations: { collaborator: [{ uuid: 'c', state: 'WAIT', roles: ['ROLE_USER'], organization: 'BITGEN', organizationUuid: 'org-uuid', manager: 'm' }], manager: [] },
  alert: [],
}
const ACCOUNT = {
  uuid: UUID, identity: IDENTITY, business: [],
  account: { ...ACCOUNT_FIELDS, address: { uuid: 'a', address: '1 rue de Paris' } },
  notifications: { login: true, newsletter: false },
  setup: SETUP,
}

const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const COLLABORATION = {
  uuid: 'collab-uuid', createdAt: 1777027045, state: 'ENABLED',
  collaborator: { uuid: UUID, state: 'ENABLED', login: 'jean@valjean.fr', bot: false },
  manager: { uuid: 'manager-uuid', state: 'ENABLED', login: 'marie@acme.fr', bot: false },
  organization: { uuid: 'org-uuid', createdAt: 1777026074, state: 'ENABLED', hub: null, name: 'ACME', mode: 'enterprise', owner: null },
  invitation: null, roles: ['ROLE_USER'], mandate: 'NONE', mandatedAt: null,
}
const PATCHED = (req, res) => {
  res.writeHead(req.method === 'PATCH' ? 200 : 405, { 'content-type': 'application/json' })
  res.end(JSON.stringify([]))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  [`/account/freeze/${UUID}`]: PATCHED,
  [`/account/unfreeze/${UUID}`]: PATCHED,
  [`/account/address/${UUID}`]: [200, []],
  [`/account/${UUID}/collaborations`]: [200, { count: 1, items: [COLLABORATION] }],
  '/account/john%2Btest%40doe.com/collaborations': [200, { count: 1, items: [COLLABORATION] }],
  '/customer': (req, res) => {
    const [status, payload] = req.method === 'POST' ? [201, { uuid: UUID }] : [200, { count: 1, items: [CUSTOMER] }]
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/account/${UUID}`]: (req, res) => {
    const [status, payload] = req.method === 'GET' ? [200, ACCOUNT] : [200, []]
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  '/account/john%2Btest%40doe.com': [200, ACCOUNT],
  '/account/nobody': error(404, 'unknown_user'),
}

let api
let client
let session

before(async () => {
  api = await startMockApi(ROUTES)
  client = clientFor(api.port).client
  session = clientFor(api.port, { apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
})

after(() => api.stop())

test('customer.create → POST /customer, exact body, organization defaults to the scope', async () => {
  const params = { account: { email: 'jean@valjean.fr', firstname: 'Jean' }, group: { manager: 'manager-uuid' }, locale: Locale.FR }
  assert.deepEqual(await client.customer.create(params), { uuid: UUID })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, '/customer')
  assert.deepEqual(api.lastBody(), { account: { email: 'jean@valjean.fr', firstname: 'Jean' }, group: { manager: 'manager-uuid', organization: 'org-uuid' }, locale: 'FR' })
  // a JS caller cannot pick another organization: the scope is always sent; no role given, none sent
  await client.customer.create({ account: { email: 'a@b.c' }, group: { organization: 'other-org', manager: 'm' }, organization: OrganizationCategory.B2B })
  assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c' }, group: { manager: 'm', organization: 'org-uuid' }, organization: 'B2B' })
  assert.ok(!('role' in api.lastBody().group))
  assert.deepEqual(params.group, { manager: 'manager-uuid' })
  // needActivation / notify travel in `account` as given (false is sent, not dropped)
  await client.customer.create({ account: { email: 'a@b.c', needActivation: false, notify: false }, group: { manager: 'm' } })
  assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c', needActivation: false, notify: false }, group: { manager: 'm', organization: 'org-uuid' } })
})

test('customer.create sends group.role as given, each role create may give', async () => {
  const roles = ['ROLE_USER', 'ROLE_EMPLOYEE', 'ROLE_DEV', 'ROLE_RESPONSIBLE', 'ROLE_COMPLIANCE', 'ROLE_COMPLIANCE_ADMIN', 'ROLE_ADMIN']
  for (const role of roles) {
    await client.customer.create({ account: { email: 'a@b.c' }, group: { manager: 'm', role } })
    assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c' }, group: { manager: 'm', role, organization: 'org-uuid' } })
  }
  await client.customer.create({ account: { email: 'a@b.c' }, group: { manager: 'm', role: CollaborationRole.EMPLOYEE } })
  assert.equal(api.lastBody().group.role, 'ROLE_EMPLOYEE')
})

test('customer.create refuses a role create does not give, before any request', async () => {
  const before = api.seen.length
  const refused = { name: 'TypeError', message: 'group.role must be ROLE_USER, ROLE_EMPLOYEE, ROLE_DEV, ROLE_RESPONSIBLE, ROLE_COMPLIANCE, ROLE_COMPLIANCE_ADMIN or ROLE_ADMIN' }
  for (const role of ['ROLE_APP', 'ROLE_OWNER', 'ROLE_SUPER_ADMIN', 'role_admin', 'ADMIN', '', 5, null]) {
    await assert.rejects(() => client.customer.create({ account: { email: 'a@b.c' }, group: { manager: 'm', role } }), refused)
    await assert.rejects(() => session.customer.create({ account: { email: 'a@b.c' }, group: { role } }), refused)
  }
  assert.equal(api.seen.length, before)
})

test('customer.create: the manager is required with a key, optional with a session', async () => {
  const before = api.seen.length
  const required = { name: 'TypeError', message: 'group.manager is required with an API key: the uuid of the collaborator who follows the person' }
  await assert.rejects(() => client.customer.create({ account: { email: 'a@b.c' } }), required)
  await assert.rejects(() => client.customer.create({ account: { email: 'a@b.c' }, group: {} }), required)
  await assert.rejects(() => client.customer.create({ account: { email: 'a@b.c' }, group: { role: CollaborationRole.ADMIN } }), required)
  const blank = { name: 'TypeError', message: 'group.manager must be a non-empty string' }
  for (const manager of ['', '   ', 5, null]) {
    await assert.rejects(() => client.customer.create({ account: { email: 'a@b.c' }, group: { manager } }), blank)
    await assert.rejects(() => session.customer.create({ account: { email: 'a@b.c' }, group: { manager } }), blank)
  }
  assert.equal(api.seen.length, before)
  // with a session, the person signed in follows the customer: no manager is sent
  await session.customer.create({ account: { email: 'a@b.c' } })
  assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c' }, group: { organization: 'org-uuid' } })
  await session.customer.create({ account: { email: 'a@b.c' }, group: { role: CollaborationRole.COMPLIANCE } })
  assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c' }, group: { role: 'ROLE_COMPLIANCE', organization: 'org-uuid' } })
  await session.customer.create({ account: { email: 'a@b.c' }, group: { manager: 'm' } })
  assert.deepEqual(api.lastBody(), { account: { email: 'a@b.c' }, group: { manager: 'm', organization: 'org-uuid' } })
})

test('customer.list → GET /customer with the query', async () => {
  assert.deepEqual(await client.customer.list(), { count: 1, items: [CUSTOMER] })
  assert.equal(api.last().url, '/customer')
  await client.customer.list({ offset: 20, limit: 50, includeClosed: true, manager: 'x' })
  assert.equal(api.last().url, '/customer?offset=20&limit=50&includeClosed=true&manager=x')
  await session.customer.list({ strict: true })
  assert.equal(api.last().url, '/customer?strict=true')
  await client.customer.list({ strict: false })
  assert.equal(api.last().url, '/customer?strict=false')
})

test('customer.get → GET /account/{uuid|email}, email encoded', async () => {
  assert.deepEqual(await client.customer.get('john+test@doe.com'), ACCOUNT)
  assert.equal(api.last().url, '/account/john%2Btest%40doe.com')
  assert.deepEqual(await client.customer.get({ uuid: UUID }), ACCOUNT)
  assert.equal(api.last().url, `/account/${UUID}`)
  assert.deepEqual(await client.customer.get(UUID), ACCOUNT)
  await assert.rejects(() => client.customer.get({ uuid: '' }), { name: 'TypeError', message: /user must be a non-empty/ })
  await assert.rejects(() => client.customer.get(''), TypeError)
})

test('customer.update → PUT /account/{uuid}, exact body, resolves to undefined', async () => {
  assert.equal(await client.customer.update(UUID, { theme: 'dark', locale: Locale.EN, notifications: { newsletter: false } }), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/account/${UUID}`)
  assert.deepEqual(api.lastBody(), { action: { theme: 'dark', locale: 'EN' }, notifications: { newsletter: false } })
  await client.customer.update({ uuid: UUID }, { locale: Locale.FR })
  assert.deepEqual(api.lastBody(), { action: { locale: 'FR' } })
})

test('customer.update → the details under account, with a session', async () => {
  const details = { firstname: 'Jean', lastname: 'Valjean', email: 'jean@valjean.fr', phoneZone: '+33', phoneNumber: 612345678, fin: 'FR123' }
  assert.equal(await session.customer.update(UUID, { ...details, theme: 'dark' }), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/account/${UUID}`)
  assert.deepEqual(api.lastBody(), { action: { theme: 'dark' }, account: details })
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.customer.update(UUID, { phoneNumber: '0612345678' })
  assert.deepEqual(api.lastBody(), { action: {}, account: { phoneNumber: '0612345678' } })
  await session.customer.update(UUID, { firstname: 'é'.repeat(255), phoneZone: '+12345', phoneNumber: 2147483647, fin: 'x'.repeat(100) })
  assert.deepEqual(api.lastBody().account, { firstname: 'é'.repeat(255), phoneZone: '+12345', fin: 'x'.repeat(100), phoneNumber: 2147483647 })
  // a column counts characters: an emoji is one, not two UTF-16 units
  await session.customer.update(UUID, { lastname: '😀'.repeat(255) })
  assert.deepEqual(api.lastBody().account, { lastname: '😀'.repeat(255) })
  await assert.rejects(() => session.customer.update(UUID, { lastname: '😀'.repeat(256) }), { name: 'TypeError', message: 'lastname must be a non-empty string of at most 255 characters' })
})

test('customer.update: a key giving a detail, or a bad detail, is refused before any request', async () => {
  const before = api.seen.length
  const session_ = { name: 'TypeError', message: 'client.customer.update() with firstname, lastname, email, phoneZone, phoneNumber or fin needs a session: give login and password, or a token, in the configuration' }
  for (const detail of [{ firstname: 'Jean' }, { lastname: 'V' }, { email: 'a@b.c' }, { phoneZone: '+33' }, { phoneNumber: 6 }, { fin: 'F' }]) {
    await assert.rejects(() => client.customer.update(UUID, { theme: 'dark', ...detail }), session_)
  }
  const text = (name, max) => ({ name: 'TypeError', message: `${name} must be a non-empty string of at most ${max} characters` })
  const cases = [
    [{ firstname: '' }, text('firstname', 255)], [{ firstname: '  ' }, text('firstname', 255)], [{ firstname: 'x'.repeat(256) }, text('firstname', 255)],
    [{ lastname: 5 }, text('lastname', 255)], [{ lastname: null }, text('lastname', 255)], [{ email: 'a'.repeat(513) }, text('email', 512)],
    [{ phoneZone: '+123456' }, text('phoneZone', 6)], [{ fin: 'x'.repeat(101) }, text('fin', 100)], [{ fin: 12 }, text('fin', 100)],
  ]
  const phone = { name: 'TypeError', message: 'phoneNumber must be a whole number from 0 to 2147483647, or the string of its digits' }
  for (const value of ['06 12 34', '+33612', '', '6.1', -1, 1.5, 2147483648, '2147483648', Number.NaN, null, true]) {
    cases.push([{ phoneNumber: value }, phone])
  }
  for (const [params, expected] of cases) {
    await assert.rejects(() => session.customer.update(UUID, params), expected)
    await assert.rejects(() => client.customer.update(UUID, params), expected)
  }
  assert.equal(api.seen.length, before)
})

test('customer.remove → DELETE /account/{user}, with a session', async () => {
  assert.equal(await session.customer.remove(UUID), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/account/${UUID}`)
  assert.deepEqual(api.lastBody(), {})
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.customer.remove({ uuid: UUID }, { rebalanceTo: 'manager-uuid' })
  assert.deepEqual(api.lastBody(), { rebalanceTo: 'manager-uuid' })
  const before = api.seen.length
  await assert.rejects(() => client.customer.remove(UUID), { name: 'TypeError', message: 'client.customer.remove() needs a session: give login and password, or a token, in the configuration' })
  for (const rebalanceTo of ['', ' ', 5, null]) {
    await assert.rejects(() => session.customer.remove(UUID, { rebalanceTo }), { name: 'TypeError', message: 'rebalanceTo must be a non-empty string' })
  }
  for (const bad of ['', { uuid: '' }]) {
    await assert.rejects(() => session.customer.remove(bad), { name: 'TypeError', message: 'user must be a non-empty uuid or email, or a model with a non-empty uuid' })
  }
  assert.equal(api.seen.length, before)
})

test('customer.update and remove → BitgenError { status, code }', async () => {
  const cases = [[409, 'email_already_used'], [400, 'invalid_fin'], [403, 'platform_admin_required'], [412, 'unable_to_delete_has_balance'],
    [412, 'unable_to_delete_has_managed_collaborations'], [412, 'rebalance_target_insufficient_role']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], [`/account/${UUID}`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      const call = code.startsWith('unable') || code.startsWith('rebalance') || code.startsWith('platform')
        ? () => c.customer.remove(UUID, { rebalanceTo: 'm' })
        : () => c.customer.update(UUID, { email: 'a@b.c', fin: 'F' })
      await rejectsWith(call, status, code)
    } finally {
      failing.stop()
    }
  }
})

test('customer errors → BitgenError { status, code }', async () => {
  await rejectsWith(() => client.customer.get('nobody'), 404, 'unknown_user')
  const failing = await startMockApi({
    '/customer': error(412, 'user_not_attachable'),
    '/account/x': error(403, 'missing_group_organization_or_manager'),
    '/account/y': error(409, 'user_already_assigned'),
  })
  try {
    const { client: c } = clientFor(failing.port)
    await rejectsWith(() => c.customer.create({ account: { email: 'a@b.c' }, group: { manager: 'm' } }), 412, 'user_not_attachable')
    await rejectsWith(() => c.customer.get('x'), 403, 'missing_group_organization_or_manager')
    await rejectsWith(() => c.customer.get('y'), 409, 'user_already_assigned')
  } finally {
    failing.stop()
  }
})

test('customer.list → query boolean rejected by the API → 422 invalid_include_closed / invalid_strict', async () => {
  for (const code of ['invalid_include_closed', 'invalid_strict']) {
    const failing = await startMockApi({ '/customer': error(422, code) })
    try {
      await rejectsWith(() => clientFor(failing.port).client.customer.list({ includeClosed: true }), 422, code)
    } finally {
      failing.stop()
    }
  }
})

test('customer.update → 403 forbidden_permission', async () => {
  // the key lacks the permission: the API answers 403 on any route (contract § 1)
  const forbidden = await startMockApi(new Proxy({}, { get: () => error(403, 'forbidden_permission') }))
  try {
    const { client: c } = clientFor(forbidden.port)
    await rejectsWith(() => c.customer.update(UUID, { theme: 'dark' }), 403, 'forbidden_permission')
  } finally {
    forbidden.stop()
  }
})

test('customer.freeze / unfreeze → PATCH /account/freeze|unfreeze/{uuid}, no body, with a session', async () => {
  for (const action of ['freeze', 'unfreeze']) {
    assert.equal(await session.customer[action](UUID), undefined)
    assert.equal(api.last().method, 'PATCH')
    assert.equal(api.last().url, `/account/${action}/${UUID}`)
    assert.equal(api.last().body, '')
    assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
    await session.customer[action]({ uuid: UUID })
    assert.equal(api.last().url, `/account/${action}/${UUID}`)
  }
})

test('customer.address → PUT /account/address/{user}, the body as given', async () => {
  assert.equal(await session.customer.address(UUID, { address: '35 rue du Bac, 75007 Paris' }), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/account/address/${UUID}`)
  assert.deepEqual(api.lastBody(), { address: '35 rue du Bac, 75007 Paris' })
  await session.customer.address({ uuid: UUID }, { uuid: 'address-uuid', address: '1 rue de Paris', asDefault: true })
  assert.deepEqual(api.lastBody(), { uuid: 'address-uuid', address: '1 rue de Paris', asDefault: true })
  await session.customer.address(UUID, { main: 'address-uuid' })
  assert.deepEqual(api.lastBody(), { main: 'address-uuid' })
})

test('customer.collaborations → GET /account/{user}/collaborations, with a key or a session', async () => {
  assert.deepEqual(await client.customer.collaborations(UUID), { count: 1, items: [COLLABORATION] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/account/${UUID}/collaborations`)
  assert.equal(api.last().headers['api-key'], 'secret')
  await client.customer.collaborations('john+test@doe.com', { includeRevoked: true })
  assert.equal(api.last().url, '/account/john%2Btest%40doe.com/collaborations?includeRevoked=true')
  await session.customer.collaborations({ uuid: UUID }, { includeRevoked: false })
  assert.equal(api.last().url, `/account/${UUID}/collaborations?includeRevoked=false`)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('freezing and writing an address need a session: a key is refused before any request', async () => {
  const before = api.seen.length
  const calls = {
    freeze: () => client.customer.freeze(UUID),
    unfreeze: () => client.customer.unfreeze(UUID),
    address: () => client.customer.address(UUID, { address: 'x' }),
  }
  for (const [name, call] of Object.entries(calls)) {
    await assert.rejects(call, { name: 'TypeError', message: `client.customer.${name}() needs a session: give login and password, or a token, in the configuration` })
  }
  for (const bad of ['', ' ', { uuid: '' }]) {
    await assert.rejects(() => session.customer.freeze(bad), { name: 'TypeError', message: 'user must be a non-empty uuid or email, or a model with a non-empty uuid' })
    await assert.rejects(() => client.customer.collaborations(bad), TypeError)
  }
  await assert.rejects(() => session.customer.unfreeze('..'), { name: 'TypeError', message: 'user must not be "." or ".."' })
  assert.equal(api.seen.length, before)
})

test('the compliance calls → BitgenError { status, code }', async () => {
  const cases = [[403, 'forbidden_account_freeze'], [403, 'cannot_target_self'], [404, 'unknown_user'], [403, 'not_compliance'],
    [417, 'missing_address_identifier'], [404, 'unknown_address'], [422, 'invalid_include_revoked']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({
      '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
      [`/account/freeze/${UUID}`]: error(status, code), [`/account/unfreeze/${UUID}`]: error(status, code),
      [`/account/address/${UUID}`]: error(status, code), [`/account/${UUID}/collaborations`]: error(status, code),
    })
    try {
      const { client: c } = clientFor(failing.port, { apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.customer.freeze(UUID), status, code)
      await rejectsWith(() => c.customer.unfreeze(UUID), status, code)
      await rejectsWith(() => c.customer.address(UUID, {}), status, code)
      await rejectsWith(() => c.customer.collaborations(UUID), status, code)
    } finally {
      failing.stop()
    }
  }
})
