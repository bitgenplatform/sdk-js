// `client.account` against the mock API (contract § 11 quater): one's own account, and the public calls around a session.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Locale, TfaMode } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const USER = 'eb566c54-96b2-4ef0-b972-f75749edb1ce'
const TOKEN = '2913a06af66070de5662167d532ed9c7'
const PASSWORD = 'secret-password'
const NEW_PASSWORD = 'another-password'

const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }

const ME = {
  uuid: USER,
  identity: { uuid: 'id-uuid', state: 'VALIDATED', mode: 'KYC', form: {}, data: { steps: {}, notifications: false }, validatedAt: null, expiresAt: null, renewalNotifiedAt: null },
  business: [],
  organizations: [{
    uuid: SCOPE, state: 'ENABLED', address: { uuid: 'addr', address: '470 Prom. des Anglais, 06200 Nice' },
    hub: { uuid: 'hub', updatedAt: 1777026027, createdAt: 1777026027, state: 'ENABLED', isAvailable: true, name: 'Ledgity', options: {} },
    name: 'Ledgity', registrationNumber: '834477747', vat: 'FR23834477747',
    options: { canMandate: false, openApi: true }, mode: 'enterprise',
    fees: { deposit: { percent: -1, fiat: -1 }, transaction: { percent: -1, fiat: -1 }, staking: { percent: -1, fiat: -1 }, custody: { percent: -1, fiat: -1 }, exit: { percent: -1, fiat: -1 } },
    owner: { uuid: USER, login: 'jb@bitgen.com', firstname: 'Jean-Baptiste', lastname: 'Sicard' },
    collaboration: { uuid: 'collab-uuid', state: 'WAIT', invitation: { state: 'SENT', email: 'jb@bitgen.com', firstname: 'Jean-Baptiste', lastname: 'Sicard' }, roles: ['ROLE_ADMIN'], mandate: 'NONE', mandatedAt: null },
  }],
  account: { email: 'jb@bitgen.com', firstname: 'Jean-Baptiste', lastname: 'Sicard', fin: null, birthdate: null, phoneNumber: null, phoneZone: null, address: null, referralCode: 'AB12CD34EF56' },
  notifications: { login: false, newsletter: true },
  client: { roles: ['ROLE_USER'], hasTfa: false, hasPhishing: false, isValid: true, tfa: { secret: 'CX23AO5GUQ7QRUJ67MVV', qrc: 'otpauth://totp/BITGEN:local' } },
  setup: { theme: 'light', currency: 'EUR', locale: 'FR', choosenOrganization: 'BUSINESS', needActivation: true, notify: true, onboarding: null },
  session: SESSION,
}

const COLLABORATION = {
  uuid: 'collab-uuid', createdAt: 1777027045, state: 'ENABLED',
  collaborator: { uuid: USER, state: 'ENABLED', login: 'jb@bitgen.com', bot: false },
  manager: null,
  organization: { uuid: SCOPE, createdAt: 1777026074, state: 'ENABLED', hub: { uuid: 'hub', state: 'ENABLED', name: 'Ledgity', options: {} }, name: 'Ledgity', mode: 'enterprise', owner: null },
  invitation: null, roles: ['ROLE_OWNER'], mandate: 'NONE', mandatedAt: null,
}

const ROUTES = {
  '/account/login': [202, { uuid: USER, session: SESSION }],
  '/account': (req, res) => {
    const payload = req.method === 'GET' ? ME : []
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  '/account/address': [200, []],
  '/account/password': (req, res, raw) => {
    // The API echoes the body it refused: the password must not reach the error
    const refused = raw.includes(NEW_PASSWORD)
    res.writeHead(refused ? 400 : 200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(refused ? { error: true, message: `bad body ${NEW_PASSWORD}`, code: 400 } : []))
  },
  '/account/tfa': [200, []],
  '/account/phishing': [200, []],
  '/account/collaborations': [200, { count: 1, items: [COLLABORATION] }],
  '/account/security/password': [202, []],
  '/account/register': (req, res, raw) => {
    const body = raw === '' ? {} : JSON.parse(raw)
    const answer = req.method === 'POST'
      ? { uuid: USER }
      : (ACTIVATIONS[body.code] ?? { uuid: USER, organizations: ME.organizations, session: SESSION })
    res.writeHead(req.method === 'POST' ? 201 : 202, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answer))
  },
}

// what an activation may answer, by the code it was given
const ACTIVATIONS = {
  'no-session': { uuid: USER },
  'null-session': { uuid: USER, session: null },
  'tfa': { token: TOKEN, checker: 'tfa', isAuth: false },
  'bad-token': { uuid: USER, organizations: ME.organizations, session: { ...SESSION, accessToken: 'tok\r\nInjected: yes' } },
  'tfa-without-token': { uuid: USER, checker: 'tfa', isAuth: false },
  'empty': [],
  'blank-uuid': { uuid: '' },
  'numeric-uuid': { uuid: 42 },
}

let api
let session
let keyed

before(async () => {
  api = await startMockApi(ROUTES)
  session = clientFor(api.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: PASSWORD }).client
  keyed = clientFor(api.port, { scope: SCOPE, apiKey: 'a-long-api-key-value' }).client
})

after(() => api.stop())

test('account.get → GET /account, the whole account with its organizations and the WAIT link', async () => {
  const me = await session.account.get()
  assert.deepEqual(me, ME)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, '/account')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  // the invitation awaiting an answer is in the account, with the uuid the invitation methods take
  assert.equal(me.organizations[0].collaboration.state, 'WAIT')
  assert.equal(me.organizations[0].collaboration.invitation.email, 'jb@bitgen.com')
  assert.equal(me.client.tfa.secret, 'CX23AO5GUQ7QRUJ67MVV')
})

test('account.update → PUT /account, the settings under action and the details under account', async () => {
  await session.account.update({ theme: 'dark', locale: Locale.EN, notifications: { newsletter: false }, email: 'new@bitgen.com', fin: 'FR123' })
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, '/account')
  assert.deepEqual(api.lastBody(), { action: { theme: 'dark', locale: 'EN' }, notifications: { newsletter: false }, account: { email: 'new@bitgen.com', fin: 'FR123' } })
  // nothing given, nothing sent
  await session.account.update({})
  assert.deepEqual(api.lastBody(), {})
  // a single field does not drag the others along
  await session.account.update({ locale: Locale.FR })
  assert.deepEqual(api.lastBody(), { action: { locale: 'FR' } })
})

test('account.address → PUT /account/address, the three forms as they are', async () => {
  await session.account.address({ address: '1 rue de la Paix, 75002 Paris' })
  assert.equal(api.last().url, '/account/address')
  assert.deepEqual(api.lastBody(), { address: '1 rue de la Paix, 75002 Paris' })
  await session.account.address({ uuid: 'addr-uuid', address: '2 rue Neuve', asDefault: true })
  assert.deepEqual(api.lastBody(), { uuid: 'addr-uuid', address: '2 rue Neuve', asDefault: true })
  await session.account.address({ main: 'addr-uuid' })
  assert.deepEqual(api.lastBody(), { main: 'addr-uuid' })
})

test('account.password → PUT /account/password, and the passwords stay out of the error', async () => {
  await rejectsWith(() => session.account.password({ oldPassword: PASSWORD, password: NEW_PASSWORD }), 400, 'bad body [redacted]')
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, '/account/password')
  assert.deepEqual(api.lastBody(), { oldPassword: PASSWORD, password: NEW_PASSWORD })
})

test('account.tfa and account.phishing → PUT, with the secret just read', async () => {
  await session.account.tfa({ mode: TfaMode.ENABLED, code: '123456', secret: 'CX23AO5GUQ7QRUJ67MVV' })
  assert.equal(api.last().url, '/account/tfa')
  assert.deepEqual(api.lastBody(), { mode: 'ENABLED', code: '123456', secret: 'CX23AO5GUQ7QRUJ67MVV' })
  await session.account.tfa({ mode: TfaMode.DISABLED, code: '654321' })
  assert.deepEqual(api.lastBody(), { mode: 'DISABLED', code: '654321' })
  await session.account.phishing({ phishing: 'blue horse' })
  assert.equal(api.last().url, '/account/phishing')
  assert.deepEqual(api.lastBody(), { phishing: 'blue horse' })
})

test('account.collaborations → GET /account/collaborations, with includeRevoked', async () => {
  assert.deepEqual(await session.account.collaborations(), { count: 1, items: [COLLABORATION] })
  assert.equal(api.last().url, '/account/collaborations')
  await session.account.collaborations({ includeRevoked: true })
  assert.equal(api.last().url, '/account/collaborations?includeRevoked=true')
})

test('account.close → DELETE /account, with rebalanceTo', async () => {
  await session.account.close({ rebalanceTo: 'other-uuid' })
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, '/account')
  assert.deepEqual(api.lastBody(), { rebalanceTo: 'other-uuid' })
  await session.account.close()
  assert.deepEqual(api.lastBody(), {})
})

test('the public calls send no credentials, and sign nobody in', async () => {
  const before = api.seen.length
  await keyed.account.requestPasswordReset({ login: 'jb@bitgen.com' })
  let sent = api.last()
  assert.equal(sent.method, 'POST')
  assert.equal(sent.url, '/account/security/password')
  assert.equal(sent.headers['api-key'], undefined)
  assert.equal(sent.headers.authorization, undefined)
  assert.deepEqual(JSON.parse(sent.body), { login: 'jb@bitgen.com' })

  await keyed.account.resetPassword({ code: 'reset-code', password: NEW_PASSWORD })
  sent = api.last()
  assert.equal(sent.method, 'PATCH')
  assert.equal(sent.headers['api-key'], undefined)

  assert.deepEqual(await keyed.account.register({ login: 'new@bitgen.com', password: NEW_PASSWORD, locale: Locale.FR }), { uuid: USER })
  sent = api.last()
  assert.equal(sent.method, 'POST')
  assert.equal(sent.url, '/account/register')
  assert.equal(sent.headers['api-key'], undefined)
  assert.deepEqual(JSON.parse(sent.body), { login: 'new@bitgen.com', password: NEW_PASSWORD, locale: 'FR' })
  // three calls, three requests: none of them opened a session
  assert.equal(api.seen.length, before + 3)
})

test('account.activate answers the session the API opened, or the uuid of the account', async () => {
  const opened = await keyed.account.activate({ uuid: USER, hash: 'a-hash', password: NEW_PASSWORD })
  assert.deepEqual(opened, { user: USER, token: TOKEN, startAt: 1796154520, endAt: 1796158120, rememberMe: false, isTfaRequired: false, organizations: ME.organizations })
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, '/account/register')
  assert.equal(api.last().headers.authorization, undefined)
  // an account an organization created opens no session with its code: the uuid sets its password next
  assert.deepEqual(await keyed.account.activate({ hash: 'a-hash', code: 'no-session' }), { uuid: USER })
  assert.deepEqual(JSON.parse(api.last().body), { hash: 'a-hash', code: 'no-session' })
  assert.deepEqual(await keyed.account.activate({ code: 'null-session' }), { uuid: USER })
  // a second factor still awaited is a session to complete, not a confirmation
  assert.deepEqual(await keyed.account.activate({ code: 'tfa' }), { user: null, token: TOKEN, startAt: null, endAt: null, rememberMe: false, isTfaRequired: true, organizations: null })
})

test('account.activate reports an answer that carries neither a session it can send nor a uuid', async () => {
  for (const code of ['bad-token', 'tfa-without-token', 'empty', 'blank-uuid', 'numeric-uuid']) {
    const before = api.seen.length
    await rejectsWith(() => keyed.account.activate({ code }), 0, 'session_not_opened')
    assert.equal(api.seen.length, before + 1, code)
  }
})

test('auth.use carries the session an activation answered', async () => {
  const other = clientFor(api.port, { scope: SCOPE, apiKey: undefined, token: 'first-token' }).client
  const used = other.auth.use(TOKEN)
  assert.deepEqual(used, { user: null, token: TOKEN, startAt: null, endAt: null, rememberMe: false, isTfaRequired: false, organizations: null })
  await other.account.get()
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('an API key is refused before any request on everything that needs a session', async () => {
  const calls = [
    ['get', () => keyed.account.get()],
    ['update', () => keyed.account.update({ theme: 'dark' })],
    ['address', () => keyed.account.address({ main: 'x' })],
    ['password', () => keyed.account.password({ oldPassword: 'a', password: 'b' })],
    ['tfa', () => keyed.account.tfa({ mode: TfaMode.DISABLED, code: '1' })],
    ['phishing', () => keyed.account.phishing({ phishing: 'x' })],
    ['collaborations', () => keyed.account.collaborations()],
    ['close', () => keyed.account.close()],
  ]
  const before = api.seen.length
  for (const [name, call] of calls) {
    await assert.rejects(call, {
      name: 'TypeError',
      message: `client.account.${name}() needs a session: give login and password, or a token, in the configuration`,
    }, name)
  }
  assert.equal(api.seen.length, before, 'nothing was sent')
})

test('account errors → BitgenError { status, code }', async () => {
  const api2 = await startMockApi({ '/account': error(404, 'unknown_user'), '/account/login': [202, { uuid: USER, session: SESSION }] })
  const client = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: PASSWORD }).client
  await rejectsWith(() => client.account.get(), 404, 'unknown_user')
  api2.stop()
})

test('without a scope: account.get reads the organizations to choose from, the public calls go through', async () => {
  const unscoped = clientFor(api.port, { scope: undefined, apiKey: undefined, token: TOKEN }).client
  const before = api.seen.length

  assert.deepEqual(await unscoped.account.get(), ME)
  await unscoped.account.requestPasswordReset({ login: 'jb@bitgen.com' })
  await unscoped.account.resetPassword({ code: 'reset-code', password: NEW_PASSWORD })
  await unscoped.account.register({ login: 'new@bitgen.com', password: NEW_PASSWORD, locale: Locale.FR })
  assert.equal((await unscoped.account.activate({ uuid: USER, hash: 'a-hash', password: NEW_PASSWORD })).token, TOKEN)

  const sent = api.seen.slice(before)
  assert.deepEqual(sent.map((request) => `${request.method} ${request.url}`), [
    'GET /account', 'POST /account/security/password', 'PATCH /account/security/password', 'POST /account/register', 'PATCH /account/register',
  ])
  assert.ok(sent.every((request) => request.headers['bitgen-scope'] === undefined))
  // with a scope it goes too, and carries it
  await session.account.get()
  assert.equal(api.last().headers['bitgen-scope'], SCOPE)
  // what needs an organization is refused before any request
  await assert.rejects(() => unscoped.account.collaborations(), { name: 'TypeError', message: /^This call needs a scope/ })
  assert.equal(api.seen.length, before + 6)
})

test('account.get: an API that answers null organizations — a user who works nowhere — reads as an empty list', async () => {
  const nowhere = await startMockApi({ '/account': [200, { ...ME, organizations: null }] })
  const client = clientFor(nowhere.port, { scope: undefined, apiKey: undefined, token: TOKEN }).client
  try {
    assert.deepEqual((await client.account.get()).organizations, [])
  } finally {
    nowhere.stop()
  }
})
