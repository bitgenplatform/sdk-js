// `client.transaction` smoke tests against the mock API (contract § 8, its decisions included).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { Asset, TransactionDirection, TransactionSource, TransactionState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const UUID = '0f8c3a1e-7b2d-4e5f-9a6b-1c2d3e4f5a6b'
const TX_UUID = '2b3c4d5e-6f70-4a8b-9c0d-1e2f3a4b5c6d'
const TX = {
  uuid: TX_UUID, state: 'PENDING', source: 'CUSTODY', direction: 'IN', asset: 'ETH', amount: 0.5, eurValue: 1250, reference: 'BTGN-REF',
  credited: false, silent: false, data: {}, createdAt: 1700000000, updatedAt: 1700000001,
  owner: { uuid: UUID, state: 'ENABLED', login: 'jean@valjean.fr', account: { firstname: 'Jean', lastname: 'Valjean', fin: null } },
  assignee: null, organization: { uuid: 'org-uuid', state: 'ENABLED', name: 'BITGEN', hub: null }, alert: null,
}

const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/transaction': [200, { count: 1, items: [TX] }],
  [`/transaction/${TX_UUID}`]: [200, TX],
  '/transaction/BTGN-REF': [200, TX],
  '/transaction/nope': error(404, 'unknown_transaction'),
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

test('transaction.list → GET /transaction, exact query, user resolved', async () => {
  assert.deepEqual(await client.transaction.list(), { count: 1, items: [TX] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, '/transaction')
  await client.transaction.list({ user: { uuid: UUID }, status: TransactionState.PENDING, source: TransactionSource.CUSTODY, direction: TransactionDirection.IN, asset: Asset.ETH, offset: 0, limit: 100 })
  assert.equal(api.last().url, `/transaction?user=${UUID}&status=PENDING&source=CUSTODY&direction=IN&asset=eth&offset=0&limit=100`)
  await client.transaction.list({ user: null, source: TransactionSource.BANK })
  assert.equal(api.last().url, '/transaction?source=BANK')
  await client.transaction.list({ asset: null, source: TransactionSource.BANK })   // null = no filter, like `user`
  assert.equal(api.last().url, '/transaction?source=BANK')
  await assert.rejects(() => client.transaction.list({ asset: { uuid: '' } }), { name: 'TypeError', message: /asset must be/ })
})

test('transaction.get → GET /transaction/{uuid|reference}', async () => {
  assert.deepEqual(await client.transaction.get(TX_UUID), TX)
  assert.equal(api.last().url, `/transaction/${TX_UUID}`)
  assert.deepEqual(await client.transaction.get('BTGN-REF'), TX)
  assert.equal(api.last().url, '/transaction/BTGN-REF')
  await assert.rejects(() => client.transaction.get(''), { name: 'TypeError', message: 'transaction must be a non-empty string, or a model with a non-empty uuid' })
  await rejectsWith(() => client.transaction.get('nope'), 404, 'unknown_transaction')
})

test('transaction errors → BitgenError { status, code }', async () => {
  for (const [status, code] of [[400, 'invalid_transaction_state'], [404, 'unknown_user']]) {
    const failing = await startMockApi({ '/transaction': error(status, code) })
    try {
      await rejectsWith(() => clientFor(failing.port).client.transaction.list({ status: 'NOPE' }), status, code)
    } finally {
      failing.stop()
    }
  }
})

test('transaction: the transaction, its owner and an AssetRef are accepted as models', async () => {
  assert.deepEqual(await client.transaction.get(TX), TX)
  assert.equal(api.last().url, `/transaction/${TX_UUID}`)
  await client.transaction.list({ user: TX.owner, asset: { uuid: 'asset-eth', iso: 'ETH', label: 'Ethereum' } })
  assert.equal(api.last().url, `/transaction?user=${UUID}&asset=asset-eth`)
})

test('the decisions → PATCH /transaction/{uuid} with the action, by uuid or by model, with a session', async () => {
  for (const action of ['validate', 'complete', 'freeze', 'escalate', 'request']) {
    assert.equal(await session.transaction[action](TX_UUID), undefined)
    assert.equal(api.last().method, 'PATCH')
    assert.equal(api.last().url, `/transaction/${TX_UUID}`)
    assert.deepEqual(api.lastBody(), { action })
    assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
    await session.transaction[action](TX)
    assert.equal(api.last().url, `/transaction/${TX_UUID}`)
  }
})

test('transaction.fail → the refund account sent only when given', async () => {
  await session.transaction.fail(TX_UUID)
  assert.deepEqual(api.lastBody(), { action: 'fail' })
  await session.transaction.fail(TX, { iban: 'FR7630006000011234567890189', bic: 'AGRIFRPP', bank: 'Crédit Agricole' })
  assert.deepEqual(api.lastBody(), { action: 'fail', iban: 'FR7630006000011234567890189', bic: 'AGRIFRPP', bank: 'Crédit Agricole' })
  await session.transaction.fail(TX_UUID, {})
  assert.deepEqual(api.lastBody(), { action: 'fail' })
  await session.transaction.fail(TX_UUID, { iban: 'FR7630006000011234567890189', bic: undefined })
  assert.deepEqual(api.lastBody(), { action: 'fail', iban: 'FR7630006000011234567890189' })
  // null is absent, as None and null are in the Python and PHP SDKs
  await session.transaction.fail(TX_UUID, { iban: 'FR7630006000011234567890189', bic: null })
  assert.deepEqual(api.lastBody(), { action: 'fail', iban: 'FR7630006000011234567890189' })
  await session.transaction.fail(TX_UUID, null)
  assert.deepEqual(api.lastBody(), { action: 'fail' })
  await session.transaction.seize(TX_UUID, { iban: 'I', beneficiary: 'B', reference: 'R', address: null, tag: null })
  assert.deepEqual(api.lastBody(), { action: 'seize', iban: 'I', beneficiary: 'B', reference: 'R' })
})

test('transaction.seize → a bank account or an address, sent as given', async () => {
  await session.transaction.seize(TX_UUID, { iban: 'FR7630006000011234567890189', beneficiary: 'Trésor public', reference: 'SAISIE-2026-12' })
  assert.deepEqual(api.lastBody(), { action: 'seize', iban: 'FR7630006000011234567890189', beneficiary: 'Trésor public', reference: 'SAISIE-2026-12' })
  await session.transaction.seize(TX, { iban: 'FR7630006000011234567890189', beneficiary: 'B', reference: 'R', bic: 'AGRIFRPP', bank: 'CA' })
  assert.deepEqual(api.lastBody(), { action: 'seize', iban: 'FR7630006000011234567890189', beneficiary: 'B', reference: 'R', bic: 'AGRIFRPP', bank: 'CA' })
  await session.transaction.seize(TX_UUID, { address: '0x9f8e7d6c5b4a39281706f5e4d3c2b1a0f9e8d7c6' })
  assert.deepEqual(api.lastBody(), { action: 'seize', address: '0x9f8e7d6c5b4a39281706f5e4d3c2b1a0f9e8d7c6' })
  await session.transaction.seize(TX_UUID, { address: 'rAddress', tag: '42' })
  assert.deepEqual(api.lastBody(), { action: 'seize', address: 'rAddress', tag: '42' })
})

test('the decisions need a session, and a bad destination or refund is refused before any request', async () => {
  const before = api.seen.length
  for (const action of ['validate', 'complete', 'freeze', 'fail', 'seize', 'escalate', 'request']) {
    await assert.rejects(() => client.transaction[action](TX_UUID, action === 'seize' ? { address: 'a' } : undefined), { name: 'TypeError', message: `client.transaction.${action}() needs a session: give login and password, or a token, in the configuration` })
  }
  for (const bad of [null, [], 'x']) {
    await assert.rejects(() => session.transaction.seize(TX_UUID, bad), { name: 'TypeError', message: 'destination must be { iban, beneficiary, reference } or { address }' })
  }
  const destination = { name: 'TypeError', message: 'a seizure goes to a bank account (iban, beneficiary, reference) or to an address, never both' }
  for (const bad of [{}, { iban: 'I', beneficiary: 'B', reference: 'R', address: 'A' }, { address: null, tag: undefined }]) {
    await assert.rejects(() => session.transaction.seize(TX_UUID, bad), destination)
  }
  const cases = [
    [{ iban: 'I', beneficiary: 'B' }, 'destination.reference must be a non-empty string'],
    [{ iban: ' ', beneficiary: 'B', reference: 'R' }, 'destination.iban must be a non-empty string'],
    [{ iban: 'I', beneficiary: 5, reference: 'R' }, 'destination.beneficiary must be a non-empty string'],
    [{ iban: 'I', beneficiary: 'B', reference: 'R', bic: 5 }, 'destination.bic must be a string'],
    [{ address: '' }, 'destination.address must be a non-empty string'],
    [{ address: 'A', tag: 42 }, 'destination.tag must be a string'],
  ]
  for (const [bad, message] of cases) {
    await assert.rejects(() => session.transaction.seize(TX_UUID, bad), { name: 'TypeError', message })
  }
  await assert.rejects(() => session.transaction.fail(TX_UUID, 'FR76'), { name: 'TypeError', message: 'refund must be an object' })
  await assert.rejects(() => session.transaction.fail(TX_UUID, { iban: 5 }), { name: 'TypeError', message: 'refund.iban must be a string' })
  for (const bad of [{ bic: 'X', address: 'A' }, { iban: 'I', beneficiary: 'B', reference: 'R', tag: 'T' }]) {
    await assert.rejects(() => session.transaction.seize(TX_UUID, bad), destination)
  }
  const other = 'destination takes iban, beneficiary, reference, bic, bank, address, tag: not action'
  await assert.rejects(() => session.transaction.seize(TX_UUID, { address: 'A', action: 'validate' }), { name: 'TypeError', message: other })
  await assert.rejects(() => session.transaction.fail(TX_UUID, JSON.parse('{"action":"validate"}')), { name: 'TypeError', message: 'refund takes iban, bic, bank: not action' })
  await assert.rejects(() => session.transaction.fail(TX_UUID, { iban: 'I', beneficiary: 'B' }), { name: 'TypeError', message: 'refund takes iban, bic, bank: not beneficiary' })
  for (const bad of ['', ' ', { uuid: '' }]) {
    await assert.rejects(() => session.transaction.validate(bad), { name: 'TypeError', message: 'transaction must be a non-empty string, or a model with a non-empty uuid' })
  }
  assert.equal(api.seen.length, before)
})

test('the decisions → BitgenError { status, code }', async () => {
  const cases = [[400, 'invalid_transaction_action'], [403, 'not_compliance'], [404, 'unknown_transaction'], [409, 'transaction_already_decided'],
    [409, 'transaction_already_escalated'], [422, 'invalid_transition'], [422, 'transaction_no_compliance_admin_available'], [422, 'invalid_iban']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/account/login': [202, { uuid: 'user-uuid', session: SESSION }], [`/transaction/${TX_UUID}`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' })
      await rejectsWith(() => c.transaction.validate(TX_UUID), status, code)
      await rejectsWith(() => c.transaction.seize(TX_UUID, { address: 'a' }), status, code)
    } finally {
      failing.stop()
    }
  }
})

