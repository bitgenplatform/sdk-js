// `client.search` against the mock API (contract § 11 octies): suggestions, detailed searches, lookups.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const USER = '7d3f1c2a-5b6e-4a8d-9c0f-1e2d3c4b5a69'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const MATCH = { id: USER, label: 'jane@acme.com' }
const ORGANIZATION = { uuid: SCOPE, createdAt: 1698796800, state: 'ENABLED', name: 'ACME' }
const HUB = { uuid: 'hub-uuid', state: 'ENABLED', name: 'ACME Group', options: [] }

const SUGGESTIONS = {
  customers: '/bff/search/customer',
  collaborators: '/bff/search/collaborator',
  accounts: '/bff/search/accounts',
  hubs: '/bff/search/hub',
  organizations: '/bff/search/organization',
}
const DETAILED = {
  customersDetailed: ['/bff/search/customer/grid', { uuid: USER, login: 'jane@acme.com' }],
  collaboratorsDetailed: ['/bff/search/collaborator/grid', { uuid: 'collab-uuid', isAvailable: true }],
  accountsDetailed: ['/bff/search/accounts/grid', { uuid: USER, isAvailable: true }],
  hubsDetailed: ['/bff/search/hub/grid', HUB],
  organizationsDetailed: ['/bff/search/organization/grid', ORGANIZATION],
}
// a session is needed everywhere except on these: the API answers them with an API key too
const SESSION_ONLY = [
  'customers', 'customersDetailed', 'collaborators', 'accounts', 'accountsDetailed', 'hubs', 'hubsDetailed',
  'findCustomer', 'findCollaborator', 'findHub',
]
const WITH_A_KEY = ['collaboratorsDetailed', 'organizations', 'organizationsDetailed', 'findOrganization']

const ROUTES = {
  '/account/login': [202, { uuid: USER, session: SESSION }],
  ...Object.fromEntries(Object.values(SUGGESTIONS).map((path) => [path, [200, [MATCH]]])),
  ...Object.fromEntries(Object.values(DETAILED).map(([path, item]) => [path, [200, [item]]])),
  [`/bff/loadby/customer/${USER}/uuid`]: [200, MATCH],
  '/bff/loadby/customer/jane%2Bacme%40acme.com/login': [200, MATCH],
  '/bff/loadby/collaborator/nobody%40acme.com/login': [200, []],
  '/bff/loadby/hub/ACME%20Group/name': [200, { id: 'hub-uuid', label: 'ACME Group' }],
  '/bff/loadby/organization/A%2FB/name': error(404, 'not_found'),
  [`/bff/loadby/organization/${SCOPE}/uuid`]: [200, { id: SCOPE, label: 'ACME' }],
  '/bff/loadby/organization/ACME/nickname': error(400, 'invalid_index'),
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

test('the suggestions → GET /bff/search/{domain}?search=, answered as is', async () => {
  for (const [name, path] of Object.entries(SUGGESTIONS)) {
    assert.deepEqual(await session.search[name]('jane'), [MATCH], name)
    assert.equal(api.last().method, 'GET')
    assert.equal(api.last().url, `${path}?search=jane`, name)
  }
})

test('the detailed searches → GET /bff/search/{domain}/grid?search=, answered as is', async () => {
  for (const [name, [path, item]] of Object.entries(DETAILED)) {
    assert.deepEqual(await session.search[name]('acme'), [item], name)
    assert.equal(api.last().method, 'GET')
    assert.equal(api.last().url, `${path}?search=acme`, name)
  }
})

test('the text searched is encoded: a + of an email would reach the API as a space', async () => {
  await session.search.accounts('jane+test@acme.com')
  assert.equal(api.last().url, '/bff/search/accounts?search=jane%2Btest%40acme.com')
  await session.search.organizations('Acme & Co')
  assert.equal(api.last().url, '/bff/search/organization?search=Acme+%26+Co')
})

test('a short or empty text is sent as is: the API decides, and answers an empty list', async () => {
  await session.search.customers('')
  assert.equal(api.last().url, '/bff/search/customer?search=')
  await session.search.customers('j')
  assert.equal(api.last().url, '/bff/search/customer?search=j')
})

test('a text that is not a string is refused before any request', async () => {
  const sent = api.seen.length
  for (const name of [...Object.keys(SUGGESTIONS), ...Object.keys(DETAILED)]) {
    for (const bad of [undefined, null, 12, ['jane']]) {
      await assert.rejects(() => session.search[name](bad), { name: 'TypeError', message: 'query must be a string' }, name)
    }
  }
  assert.equal(api.seen.length, sent)
})

test('find* → GET /bff/loadby/{domain}/{value}/{by}, by uuid when nothing is said', async () => {
  assert.deepEqual(await session.search.findCustomer(USER), MATCH)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/bff/loadby/customer/${USER}/uuid`)

  assert.deepEqual(await session.search.findCustomer('jane+acme@acme.com', 'login'), MATCH)
  assert.equal(api.last().url, '/bff/loadby/customer/jane%2Bacme%40acme.com/login')

  assert.deepEqual(await session.search.findHub('ACME Group', 'name'), { id: 'hub-uuid', label: 'ACME Group' })
  assert.equal(api.last().url, '/bff/loadby/hub/ACME%20Group/name')

  assert.deepEqual(await keyed.search.findOrganization(SCOPE), { id: SCOPE, label: 'ACME' })
  assert.equal(api.last().url, `/bff/loadby/organization/${SCOPE}/uuid`)
})

test('find* answers null when the API finds nothing — it answers an empty list, not an object', async () => {
  assert.equal(await session.search.findCollaborator('nobody@acme.com', 'login'), null)
  assert.equal(api.last().url, '/bff/loadby/collaborator/nobody%40acme.com/login')
})

test('find* encodes the value and the index as path segments, and lets the API judge the index', async () => {
  // a / is encoded, never sent as a separator: the API answers that the route does not exist
  await rejectsWith(() => keyed.search.findOrganization('A/B', 'name'), 404, 'not_found')
  assert.equal(api.last().url, '/bff/loadby/organization/A%2FB/name')
  // an index outside the list goes to the API, which refuses it
  await rejectsWith(() => keyed.search.findOrganization('ACME', 'nickname'), 400, 'invalid_index')
  assert.equal(api.last().url, '/bff/loadby/organization/ACME/nickname')

  const sent = api.seen.length
  for (const bad of ['', '.', '..']) {
    await assert.rejects(() => keyed.search.findOrganization(bad), { name: 'TypeError' }, `value ${bad}`)
    await assert.rejects(() => keyed.search.findOrganization('ACME', bad), { name: 'TypeError' }, `by ${bad}`)
  }
  await assert.rejects(() => keyed.search.findOrganization('.'), { message: 'value must not be "." or ".."' })
  await assert.rejects(() => keyed.search.findOrganization('ACME', ''), { message: 'by must be a non-empty string' })
  assert.equal(api.seen.length, sent)
})

test('the searches only a session may make refuse an API key before any request', async () => {
  const sent = api.seen.length
  for (const name of SESSION_ONLY) {
    await assert.rejects(() => keyed.search[name]('jane'), {
      name: 'TypeError',
      message: `client.search.${name}() needs a session: give login and password, or a token, in the configuration`,
    }, name)
  }
  assert.equal(api.seen.length, sent)
})

test('the organization searches and the detailed collaborator search take an API key', async () => {
  for (const name of WITH_A_KEY) {
    await keyed.search[name](name === 'findOrganization' ? SCOPE : 'acme')
    assert.equal(api.last().headers['api-key'], 'a-long-api-key-value', name)
    assert.equal(api.last().headers['bitgen-scope'], SCOPE, name)
  }
})

test('every method is in one of the two lists', async () => {
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(session.search))
    .filter((name) => name !== 'constructor' && name !== 'find' && name !== 'query')
  assert.deepEqual([...methods].sort(), [...SESSION_ONLY, ...WITH_A_KEY].sort())
})
