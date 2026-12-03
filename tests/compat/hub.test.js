// `client.hub` against the mock API (contract § 11 quattuordecies): every call with a session, a key refused before any
// request; the subscription decoded.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { HubRole, HubState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const HUB = '7c2d9e41-5a3b-4f6c-8d1e-2b3a4c5d6e7f'
const MEMBERSHIP = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const ORGANIZATION = '9e8d7c6b-5a4f-4e3d-2c1b-0a9f8e7d6c5b'
const USER = '3c9e7a51-2b4d-4f6a-8e1c-5d7b9a0f2e48'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const HUB_BRIEF = { uuid: HUB, state: 'ENABLED', name: 'ACME Group', options: [] }
const MEMBER = {
  uuid: MEMBERSHIP, createdAt: 1777041410, state: 'ENABLED',
  member: {
    uuid: USER, state: 'ENABLED', login: 'marie@acme.fr',
    account: { email: 'marie@acme.fr', firstname: 'Marie', lastname: 'Dupont', fin: null, phoneNumber: 612345678, phoneZone: '+33', address: { id: 27, uuid: 'address-uuid', state: 'CREATED', address: '1 rue de Paris, 75001 Paris' } },
    bot: false,
  },
  hub: HUB_BRIEF, roles: ['ROLE_HUB_OWNER'],
}
const HUB_ORGANIZATION = { uuid: ORGANIZATION, createdAt: 1777026074, state: 'ENABLED', name: 'ACME', owner: { uuid: USER, login: 'marie@acme.fr', firstname: 'Marie', lastname: 'Dupont' } }
const SUBSCRIPTION = {
  label: '{"fr":"Offre growth","en":"Growth offer"}', description: '{"fr":"En croissance","en":"Growing"}',
  price: 7500, setupFee: 10000, cycle: 'monthly',
  features: [
    { label: '{"fr":"Utilisateurs CRM","en":"CRM users"}', description: '{"fr":"Nombre","en":"Number"}', data: 20, isHidden: false },
    { label: 'Plain text', description: { fr: 'Déjà décodé', en: 'Already decoded' }, data: '30+', isHidden: true },
    // an empty object, as the API writes it: `"[]"` or `"{}"`
    { label: '[]', description: '{}', data: true, isHidden: false },
    // a feature the plan does not override: answered as stored, `{ type, value }` as text; only texts kept in a label
    { label: '{"fr":"Portefeuilles","en":null,"de":5}', description: '["a"]', data: '{"type":"int","value":0}', isHidden: false },
    { label: 'Note', description: 'Note', data: '{"note":"no value"}', isHidden: false },
  ],
  enrollment: { state: 'ENABLED', startedAt: 1776981600, nextAt: 1787522400 },
}

/** Answers `[status, payload]` by method on one path */
const byMethod = (answers) => (req, res) => {
  const [status, payload] = answers[req.method] ?? error(405, 'method_not_allowed')
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/hub': [200, { count: 1, items: [HUB_BRIEF] }],
  [`/hub/${HUB}`]: byMethod({ GET: [200, HUB_BRIEF], PUT: [200, []] }),
  [`/hub/${HUB}/memberships`]: byMethod({ GET: [200, { count: 1, items: [MEMBER] }], POST: [201, { uuid: MEMBERSHIP }] }),
  [`/hub/${HUB}/memberships/${MEMBERSHIP}`]: byMethod({ GET: [200, MEMBER], PUT: [200, []], DELETE: [200, []] }),
  [`/hub/${HUB}/organizations`]: [200, { count: 1, items: [HUB_ORGANIZATION] }],
  [`/hub/${HUB}/organizations/${ORGANIZATION}`]: byMethod({ DELETE: [200, []] }),
  [`/subscription/hub/${HUB}`]: [200, SUBSCRIPTION],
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

test('hub.list / get → GET /hub and /hub/{hub}, the hub by uuid or by model, answered raw', async () => {
  assert.deepEqual(await session.hub.list(), { count: 1, items: [HUB_BRIEF] })
  assert.equal(api.last().url, '/hub')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.hub.list({ includeClosed: true, offset: 0, limit: 50 })
  assert.equal(api.last().url, '/hub?includeClosed=true&offset=0&limit=50')
  assert.deepEqual(await session.hub.get(HUB), HUB_BRIEF)
  assert.equal(api.last().url, `/hub/${HUB}`)
  await session.hub.get(HUB_BRIEF)
  assert.equal(api.last().url, `/hub/${HUB}`)
  assert.equal(HUB_BRIEF.state, HubState.ENABLED)
})

test('hub.update → PUT /hub/{hub} with the name only', async () => {
  assert.equal(await session.hub.update(HUB, 'ACME Holding'), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/hub/${HUB}`)
  assert.deepEqual(api.lastBody(), { name: 'ACME Holding' })
  await session.hub.update(HUB_BRIEF, 'n'.repeat(254) + '😀')
  assert.deepEqual(api.lastBody(), { name: 'n'.repeat(254) + '😀' })
})

test('the members → /hub/{hub}/memberships, the roles checked and sent once', async () => {
  assert.deepEqual(await session.hub.members(HUB, { limit: 50 }), { count: 1, items: [MEMBER] })
  assert.equal(api.last().url, `/hub/${HUB}/memberships?limit=50`)
  assert.deepEqual(await session.hub.member(HUB, MEMBERSHIP), MEMBER)
  assert.equal(api.last().url, `/hub/${HUB}/memberships/${MEMBERSHIP}`)
  await session.hub.member(HUB_BRIEF, MEMBER)
  assert.equal(api.last().url, `/hub/${HUB}/memberships/${MEMBERSHIP}`)
  assert.deepEqual(await session.hub.addMember(HUB, 'marie@acme.fr', [HubRole.ADMIN]), { uuid: MEMBERSHIP })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/hub/${HUB}/memberships`)
  assert.deepEqual(api.lastBody(), { member: 'marie@acme.fr', roles: ['ROLE_HUB_ADMIN'] })
  await session.hub.addMember(HUB, { uuid: USER }, [HubRole.ADMIN, HubRole.OWNER, HubRole.ADMIN])
  assert.deepEqual(api.lastBody(), { member: USER, roles: ['ROLE_HUB_ADMIN', 'ROLE_HUB_OWNER'] })
  assert.equal(await session.hub.updateMember(HUB, MEMBER, [HubRole.OWNER]), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/hub/${HUB}/memberships/${MEMBERSHIP}`)
  assert.deepEqual(api.lastBody(), { roles: ['ROLE_HUB_OWNER'] })
  assert.equal(await session.hub.removeMember(HUB, MEMBERSHIP), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/hub/${HUB}/memberships/${MEMBERSHIP}`)
})

test('the organizations → GET /hub/{hub}/organizations, DELETE …/{organization}', async () => {
  assert.deepEqual(await session.hub.organizations(HUB, { includeClosed: false }), { count: 1, items: [HUB_ORGANIZATION] })
  assert.equal(api.last().url, `/hub/${HUB}/organizations?includeClosed=false`)
  assert.equal(await session.hub.detach(HUB, ORGANIZATION), undefined)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/hub/${HUB}/organizations/${ORGANIZATION}`)
  await session.hub.detach(HUB_BRIEF, HUB_ORGANIZATION)
  assert.equal(api.last().url, `/hub/${HUB}/organizations/${ORGANIZATION}`)
  assert.equal(typeof session.hub.attach, 'undefined')
})

test('hub.subscription → GET /subscription/hub/{hub}, the texts decoded into { fr, en }', async () => {
  const subscription = await session.hub.subscription(HUB_BRIEF)
  assert.equal(api.last().url, `/subscription/hub/${HUB}`)
  assert.deepEqual(subscription, {
    ...SUBSCRIPTION,
    label: { fr: 'Offre growth', en: 'Growth offer' },
    description: { fr: 'En croissance', en: 'Growing' },
    features: [
      { label: { fr: 'Utilisateurs CRM', en: 'CRM users' }, description: { fr: 'Nombre', en: 'Number' }, data: 20, isHidden: false },
      { label: { fr: 'Plain text', en: 'Plain text' }, description: { fr: 'Déjà décodé', en: 'Already decoded' }, data: '30+', isHidden: true },
      { label: {}, description: {}, data: true, isHidden: false },
      { label: { fr: 'Portefeuilles' }, description: { fr: '["a"]', en: '["a"]' }, data: 0, isHidden: false },
      { label: { fr: 'Note', en: 'Note' }, description: { fr: 'Note', en: 'Note' }, data: '{"note":"no value"}', isHidden: false },
    ],
  })
})

test('every call needs a session: a key is refused before any request', async () => {
  const before = api.seen.length
  const calls = {
    list: () => client.hub.list(),
    get: () => client.hub.get(HUB),
    update: () => client.hub.update(HUB, 'x'),
    members: () => client.hub.members(HUB),
    member: () => client.hub.member(HUB, MEMBERSHIP),
    addMember: () => client.hub.addMember(HUB, USER, [HubRole.ADMIN]),
    updateMember: () => client.hub.updateMember(HUB, MEMBERSHIP, [HubRole.ADMIN]),
    removeMember: () => client.hub.removeMember(HUB, MEMBERSHIP),
    organizations: () => client.hub.organizations(HUB),
    detach: () => client.hub.detach(HUB, ORGANIZATION),
    subscription: () => client.hub.subscription(HUB),
  }
  for (const [name, call] of Object.entries(calls)) {
    await assert.rejects(call, { name: 'TypeError', message: `client.hub.${name}() needs a session: give login and password, or a token, in the configuration` })
  }
  assert.equal(api.seen.length, before)
})

test('a bad name, roles, hub or membership is refused before any request', async () => {
  const before = api.seen.length
  const name = { name: 'TypeError', message: 'name must be a non-empty string of at most 255 characters' }
  for (const bad of ['', '   ', 'n'.repeat(256), 'n'.repeat(255) + '😀', 5, null, undefined]) {
    await assert.rejects(() => session.hub.update(HUB, bad), name)
  }
  const roles = { name: 'TypeError', message: 'roles must be a non-empty list of ROLE_HUB_ADMIN or ROLE_HUB_OWNER' }
  for (const bad of [[], ['ROLE_ADMIN'], [HubRole.ADMIN, 'ROLE_OWNER'], 'ROLE_HUB_ADMIN', null, undefined]) {
    await assert.rejects(() => session.hub.addMember(HUB, USER, bad), roles)
    await assert.rejects(() => session.hub.updateMember(HUB, MEMBERSHIP, bad), roles)
  }
  await assert.rejects(() => session.hub.addMember(HUB, '', [HubRole.ADMIN]), { name: 'TypeError', message: 'user must be a non-empty uuid or email, or a model with a non-empty uuid' })
  for (const bad of ['', ' ', { uuid: '' }]) {
    await assert.rejects(() => session.hub.get(bad), { name: 'TypeError', message: 'hub must be a non-empty string, or a model with a non-empty uuid' })
    await assert.rejects(() => session.hub.member(HUB, bad), { name: 'TypeError', message: 'membership must be a non-empty string, or a model with a non-empty uuid' })
    await assert.rejects(() => session.hub.detach(HUB, bad), { name: 'TypeError', message: 'organization must be a non-empty string, or a model with a non-empty uuid' })
  }
  await assert.rejects(() => session.hub.subscription('..'), { name: 'TypeError', message: 'hub must not be "." or ".."' })
  assert.equal(api.seen.length, before)
})

test('hub errors → BitgenError { status, code }', async () => {
  const cases = [[403, 'forbidden_role'], [404, 'unknown_hub'], [410, 'hub_closed'], [400, 'invalid_hub_role'], [403, 'hub_owner_requires_super'],
    [409, 'membership_exists'], [409, 'cannot_remove_last_hub_owner'], [404, 'unknown_membership'], [404, 'organization_not_in_hub'], [404, 'unknown_enrollment'],
    [412, 'member_not_enabled'], [426, 'users_quota_exceeded'], [422, 'invalid_include_closed']]
  for (const [status, code] of cases) {
    const failing = await startMockApi(new Proxy({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }] }, { get: (routes, path) => routes[path] ?? error(status, code) }))
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.hub.list(), status, code)
      await rejectsWith(() => c.hub.update(HUB, 'x'), status, code)
      await rejectsWith(() => c.hub.addMember(HUB, USER, [HubRole.ADMIN]), status, code)
      await rejectsWith(() => c.hub.removeMember(HUB, MEMBERSHIP), status, code)
      await rejectsWith(() => c.hub.detach(HUB, ORGANIZATION), status, code)
      await rejectsWith(() => c.hub.subscription(HUB), status, code)
    } finally {
      failing.stop()
    }
  }
})
