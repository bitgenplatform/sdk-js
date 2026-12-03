// `client.collaborator` against the mock API (contract § 11 sexies): the people of an organization and their roles.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { CollaborationRole, CollaborationState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const COLLAB = 'af7b5ba0-bb2b-4961-acd3-198664868b2e'
const USER = '54fde38b-f121-4eb4-81cf-771001162fb2'

const PERSON = {
  uuid: USER, createdAt: 1777026180, state: 'ENABLED', isAvailable: true, login: 'employee@bitgen.com',
  account: { email: 'employee@bitgen.com', firstname: 'Ada', lastname: 'Lovelace', fin: null, birthdate: null, phoneNumber: null, phoneZone: null, address: null, referralCode: 'ZZ99YY88XX77' },
  client: { roles: ['ROLE_USER'], hasTfa: false, hasPhishing: false, isValid: true },
  action: { setup: { theme: 'light', currency: 'EUR', locale: 'FR', choosenOrganization: 'BUSINESS', needActivation: true, notify: true, onboarding: null } },
  identity: { uuid: 'id-uuid', state: 'VALIDATED', mode: 'KYC', form: {}, data: { steps: {}, notifications: false }, validatedAt: null, expiresAt: null, renewalNotifiedAt: null },
  canLogin: true, bot: false,
  collaborations: {
    collaborator: [{ uuid: COLLAB, state: 'WAIT', roles: ['ROLE_EMPLOYEE'], organization: 'Ledgity', organizationUuid: SCOPE, manager: USER }],
    manager: [{ uuid: COLLAB, state: 'WAIT', mandate: 'NONE', mandatedUntil: null, account: 'invited@bitgen.com', organizationUuid: SCOPE, roles: ['ROLE_EMPLOYEE'] }],
  },
}
// `GET /user` answers the same person without `isAvailable`
const COLLABORATOR = { ...PERSON }
delete COLLABORATOR.isAvailable

const COLLABORATION = {
  uuid: COLLAB, createdAt: 1777027045, state: 'ENABLED',
  collaborator: { uuid: USER, state: 'ENABLED', login: 'employee@bitgen.com', bot: false },
  manager: { uuid: 'manager-uuid', state: 'ENABLED', login: 'boss@bitgen.com', bot: false },
  organization: { uuid: SCOPE, createdAt: 1777026074, state: 'ENABLED', hub: { uuid: 'hub-uuid', state: 'ENABLED', name: 'Ledgity', options: {} }, name: 'Ledgity', mode: 'enterprise', owner: null },
  invitation: null, roles: ['ROLE_EMPLOYEE'], mandate: 'NONE', mandatedAt: null,
}

const ROUTES = {
  '/user': [200, { count: 1, items: [COLLABORATOR] }],
  '/accounts': [200, { count: 1, items: [PERSON] }],
  [`/organization/${SCOPE}/collaborations`]: (req, res) => {
    const [status, payload] = req.method === 'POST' ? [201, { uuid: COLLAB }] : [200, { count: 1, items: [COLLABORATION] }]
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/organization/${SCOPE}/collaborations/assign`]: [201, { uuid: COLLAB }],
  [`/organization/${SCOPE}/collaborations/${COLLAB}`]: (req, res) => {
    const payload = req.method === 'GET' ? COLLABORATION : []
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(payload))
  },
  [`/organization/${SCOPE}/collaborations/${COLLAB}/roles/ROLE_EMPLOYEE`]: [200, []],
  [`/organization/${SCOPE}/collaborations/nope`]: error(404, 'unknown_collaboration'),
}

let api
let client

before(async () => {
  api = await startMockApi(ROUTES)
  client = clientFor(api.port, { scope: SCOPE }).client
})

after(() => api.stop())

test('collaborator.list → GET /user, the collaborators with their links, WAIT included', async () => {
  const page = await client.collaborator.list()
  assert.deepEqual(page, { count: 1, items: [COLLABORATOR] })
  assert.equal(api.last().url, '/user')
  // a link awaiting an answer is there, on both ends
  assert.equal(page.items[0].collaborations.collaborator[0].state, CollaborationState.WAIT)
  assert.equal(page.items[0].collaborations.manager[0].account, 'invited@bitgen.com')
  await client.collaborator.list({ offset: 0, limit: 50, includeClosed: true, strict: true, manager: USER })
  assert.equal(api.last().url, `/user?offset=0&limit=50&includeClosed=true&strict=true&manager=${USER}`)
})

test('collaborator.accounts → GET /accounts, every person of the scope', async () => {
  assert.deepEqual(await client.collaborator.accounts(), { count: 1, items: [PERSON] })
  assert.equal(api.last().url, '/accounts')
  await client.collaborator.accounts({ strict: false })
  assert.equal(api.last().url, '/accounts?strict=false')
})

test('collaborator.collaborations → GET /organization/{org}/collaborations', async () => {
  assert.deepEqual(await client.collaborator.collaborations(SCOPE), { count: 1, items: [COLLABORATION] })
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations`)
  await client.collaborator.collaborations(SCOPE, { offset: 10, limit: 20 })
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations?offset=10&limit=20`)
})

test('collaborator.get → one link, by uuid or by model', async () => {
  const collaboration = await client.collaborator.get(SCOPE, COLLAB)
  assert.deepEqual(collaboration, COLLABORATION)
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations/${COLLAB}`)
  await client.collaborator.get(SCOPE, collaboration)
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations/${COLLAB}`)
  await rejectsWith(() => client.collaborator.get(SCOPE, 'nope'), 404, 'unknown_collaboration')
  await assert.rejects(() => client.collaborator.get(SCOPE, ''), { name: 'TypeError', message: 'collaboration must be a non-empty string, or a model with a non-empty uuid' })
  await assert.rejects(() => client.collaborator.get('', COLLAB), { name: 'TypeError', message: 'organization must be a non-empty string, or a model with a non-empty uuid' })
})

test('collaborator.add and assign → POST, with the roles as constants', async () => {
  assert.deepEqual(await client.collaborator.add(SCOPE, { collaborator: USER, roles: [CollaborationRole.EMPLOYEE] }), { uuid: COLLAB })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations`)
  assert.deepEqual(api.lastBody(), { collaborator: USER, roles: ['ROLE_EMPLOYEE'] })

  assert.deepEqual(await client.collaborator.assign(SCOPE, { collaborator: USER, role: CollaborationRole.COMPLIANCE, manager: 'manager-uuid' }), { uuid: COLLAB })
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations/assign`)
  assert.deepEqual(api.lastBody(), { collaborator: USER, role: 'ROLE_COMPLIANCE', manager: 'manager-uuid' })
})

test('collaborator.update, remove and removeRole', async () => {
  await client.collaborator.update(SCOPE, COLLAB, { roles: [CollaborationRole.ADMIN], manager: 'none' })
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations/${COLLAB}`)
  assert.deepEqual(api.lastBody(), { roles: ['ROLE_ADMIN'], manager: 'none' })

  await client.collaborator.remove(SCOPE, COLLAB, { rebalanceTo: 'other-uuid' })
  assert.equal(api.last().method, 'DELETE')
  assert.deepEqual(api.lastBody(), { rebalanceTo: 'other-uuid' })
  await client.collaborator.remove(SCOPE, COLLAB)
  assert.deepEqual(api.lastBody(), {})

  await client.collaborator.removeRole(SCOPE, COLLAB, CollaborationRole.EMPLOYEE)
  assert.equal(api.last().method, 'DELETE')
  assert.equal(api.last().url, `/organization/${SCOPE}/collaborations/${COLLAB}/roles/ROLE_EMPLOYEE`)
  await assert.rejects(() => client.collaborator.removeRole(SCOPE, COLLAB, ''), { name: 'TypeError', message: 'role must be a non-empty string' })
})

test('identifiers are encoded as path segments, never sent as is', async () => {
  const api2 = await startMockApi({
    '/organization/org%2F1/collaborations/collab%3Fx%3D1': [200, {}],
    '/organization/org%2F1/collaborations/collab%2F2/roles/ROLE_EMPLOYEE': [200, []],
  })
  const other = clientFor(api2.port, { scope: SCOPE }).client

  await other.collaborator.get('org/1', 'collab?x=1')
  assert.equal(api2.last().url, '/organization/org%2F1/collaborations/collab%3Fx%3D1')

  await other.collaborator.removeRole('org/1', 'collab/2', CollaborationRole.EMPLOYEE)
  assert.equal(api2.last().url, '/organization/org%2F1/collaborations/collab%2F2/roles/ROLE_EMPLOYEE')

  // `.` and `..` would be normalized away by the URL
  const seen = api2.seen.length
  for (const bad of ['.', '..']) {
    await assert.rejects(() => other.collaborator.get(bad, COLLAB), { name: 'TypeError', message: 'organization must not be "." or ".."' })
    await assert.rejects(() => other.collaborator.get(SCOPE, bad), { name: 'TypeError', message: 'collaboration must not be "." or ".."' })
  }
  assert.equal(api2.seen.length, seen, 'nothing was sent')
  api2.stop()
})

test('collaborator errors → BitgenError { status, code }', async () => {
  const api2 = await startMockApi({
    [`/organization/${SCOPE}/collaborations`]: error(426, 'users_quota_exceeded'),
    '/user': error(403, 'insufficient_role'),
    '/accounts': error(403, 'missing_scope'),
  })
  const other = clientFor(api2.port, { scope: SCOPE }).client
  await rejectsWith(() => other.collaborator.add(SCOPE, { collaborator: USER, roles: [CollaborationRole.ADMIN] }), 426, 'users_quota_exceeded')
  await rejectsWith(() => other.collaborator.list(), 403, 'insufficient_role')
  await rejectsWith(() => other.collaborator.accounts({ strict: true }), 403, 'missing_scope')
  api2.stop()
})
