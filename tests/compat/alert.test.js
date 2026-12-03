// `client.alert` against the mock API (contract § 11 terdecies): the list with a key or a session, the inspection and
// the actions of the compliance with a session only.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { AlertSeverity, AlertState, AlertType } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const ALERT_UUID = '6c1e8a2b-4d3f-4e5a-9b7c-0d1e2f3a4b5c'
const USER = '3c9e7a51-2b4d-4f6a-8e1c-5d7b9a0f2e48'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const ALERT = {
  uuid: ALERT_UUID, updatedAt: 1795569874, createdAt: 1795569874, state: 'OPEN',
  organization: { uuid: SCOPE, state: 'ENABLED', hub: null, name: 'ACME' },
  user: { uuid: USER, account: { email: 'jane@example.com', firstname: 'Jane', lastname: 'Doe', fin: null }, bot: false },
  assignee: null, severity: 'WARNING', type: 'SUSPICIOUS_ACTIVITY', description: 'Two withdrawals in a minute', confidence: 72,
  recommendation: 'Ask the customer', factors: ['velocity'], sources: { observation: { source: 'custody' } }, history: [], incidentKey: 'incident-1',
  risk_profile: null,
}
const INSPECTION = {
  alert: { ...ALERT, risk_profile: undefined },
  user: { uuid: USER, account: { email: 'jane@example.com', firstname: 'Jane', lastname: 'Doe', fin: null }, bot: false, identity_state: 'VALIDATED', age: 120, risk_profile: null },
  context: { events_count: 67, related_alerts_count: 18, last_event_at: '2026-11-25T01:24:25+00:00' },
}
delete INSPECTION.alert.risk_profile

/** Answers `[status, payload]` by method on one path */
const byMethod = (answers) => (req, res) => {
  const [status, payload] = answers[req.method] ?? error(405, 'method_not_allowed')
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/alert': [200, { count: 1, items: [ALERT] }],
  [`/alert/${ALERT_UUID}`]: byMethod({ PATCH: [200, []] }),
  [`/alert/${ALERT_UUID}/inspect`]: [200, INSPECTION],
  [`/alert/${ALERT_UUID}/declaration`]: byMethod({ PATCH: [200, []] }),
  '/alert/a%2Fb/inspect': [200, INSPECTION],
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

test('alert.list → GET /alert with the filters, the customer by uuid or by model, answered raw', async () => {
  const page = await client.alert.list()
  assert.deepEqual(page, { count: 1, items: [ALERT] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, '/alert')
  assert.equal(page.items[0].state, AlertState.OPEN)
  await client.alert.list({ status: AlertState.OPEN, severity: AlertSeverity.WARNING, type: AlertType.SUSPICIOUS_ACTIVITY, user: USER, offset: 0, limit: 50 })
  assert.equal(api.last().url, `/alert?status=OPEN&severity=WARNING&type=SUSPICIOUS_ACTIVITY&user=${USER}&offset=0&limit=50`)
  await session.alert.list({ user: { uuid: USER } })
  assert.equal(api.last().url, `/alert?user=${USER}`)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await assert.rejects(() => client.alert.list({ user: '' }), { name: 'TypeError', message: 'user must be a non-empty uuid or email, or a model with a non-empty uuid' })
})

test('alert.inspect → GET /alert/{uuid}/inspect, with a session', async () => {
  assert.deepEqual(await session.alert.inspect(ALERT_UUID), INSPECTION)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/alert/${ALERT_UUID}/inspect`)
  await session.alert.inspect(ALERT)
  assert.equal(api.last().url, `/alert/${ALERT_UUID}/inspect`)
  await session.alert.inspect('a/b')
  assert.equal(api.last().url, '/alert/a%2Fb/inspect')
})

test('the five actions → PATCH /alert/{uuid} with the action, and the reason when given', async () => {
  for (const action of ['proceed', 'ignore', 'escalate', 'request', 'report']) {
    assert.equal(await session.alert[action](ALERT_UUID), undefined)
    assert.equal(api.last().method, 'PATCH')
    assert.equal(api.last().url, `/alert/${ALERT_UUID}`)
    assert.deepEqual(api.lastBody(), { action })
    await session.alert[action](ALERT, 'Checked with the customer')
    assert.deepEqual(api.lastBody(), { action, reason: 'Checked with the customer' })
    assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  }
  await session.alert.proceed(ALERT_UUID, '')
  assert.deepEqual(api.lastBody(), { action: 'proceed', reason: '' })
})

test('alert.confirmDeclaration → PATCH /alert/{uuid}/declaration with the reference', async () => {
  assert.equal(await session.alert.confirmDeclaration(ALERT_UUID, 'TRACFIN-2026-0042'), undefined)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/alert/${ALERT_UUID}/declaration`)
  assert.deepEqual(api.lastBody(), { tracfinRef: 'TRACFIN-2026-0042' })
  await session.alert.confirmDeclaration(ALERT, 'r'.repeat(99) + '😀')
  assert.deepEqual(api.lastBody(), { tracfinRef: 'r'.repeat(99) + '😀' })
})

test('inspecting and acting need a session: a key is refused before any request', async () => {
  const before = api.seen.length
  const calls = {
    inspect: () => client.alert.inspect(ALERT_UUID),
    proceed: () => client.alert.proceed(ALERT_UUID),
    ignore: () => client.alert.ignore(ALERT_UUID),
    escalate: () => client.alert.escalate(ALERT_UUID),
    request: () => client.alert.request(ALERT_UUID),
    report: () => client.alert.report(ALERT_UUID),
    confirmDeclaration: () => client.alert.confirmDeclaration(ALERT_UUID, 'REF'),
  }
  for (const [name, call] of Object.entries(calls)) {
    await assert.rejects(call, { name: 'TypeError', message: `client.alert.${name}() needs a session: give login and password, or a token, in the configuration` })
  }
  assert.equal(api.seen.length, before)
})

test('a bad reason, reference or alert is refused before any request', async () => {
  const before = api.seen.length
  for (const bad of [5, null, ['x'], { reason: 'x' }]) {
    await assert.rejects(() => session.alert.report(ALERT_UUID, bad), { name: 'TypeError', message: 'reason must be a string' })
  }
  const ref = { name: 'TypeError', message: 'tracfinRef must be a non-empty string of at most 100 characters' }
  for (const bad of ['', '  ', 'r'.repeat(101), 'r'.repeat(100) + '😀', 5, null, undefined]) {
    await assert.rejects(() => session.alert.confirmDeclaration(ALERT_UUID, bad), ref)
  }
  for (const bad of ['', ' ', { uuid: '' }]) {
    await assert.rejects(() => session.alert.proceed(bad), { name: 'TypeError', message: 'alert must be a non-empty string, or a model with a non-empty uuid' })
  }
  await assert.rejects(() => session.alert.inspect('..'), { name: 'TypeError', message: 'alert must not be "." or ".."' })
  assert.equal(api.seen.length, before)
})

test('alert errors → BitgenError { status, code }', async () => {
  const cases = [[403, 'not_compliance'], [404, 'unknown_alert'], [400, 'invalid_action'], [422, 'invalid_transition'], [409, 'alert_already_declared'],
    [409, 'alert_already_escalated'], [422, 'alert_no_compliance_admin_available'], [404, 'unknown_declaration'], [400, 'invalid_alert_state']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], '/alert': error(status, code), [`/alert/${ALERT_UUID}`]: error(status, code), [`/alert/${ALERT_UUID}/inspect`]: error(status, code), [`/alert/${ALERT_UUID}/declaration`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.alert.list(), status, code)
      await rejectsWith(() => c.alert.inspect(ALERT_UUID), status, code)
      await rejectsWith(() => c.alert.proceed(ALERT_UUID), status, code)
      await rejectsWith(() => c.alert.confirmDeclaration(ALERT_UUID, 'REF'), status, code)
    } finally {
      failing.stop()
    }
  }
})
