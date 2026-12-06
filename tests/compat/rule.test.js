// `client.rule` against the mock API (contract § 11 quindecies): the compliance rules of the organization, with a key
// or a session — list, read, create, change, import PDFs. Every value the API would refuse, or would let through to a
// 500, is refused before any request.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { RuleState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const RULE_UUID = '7a3c5e91-0b2d-4f68-9c1e-2d4f6a8b0c13'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const RULE = {
  uuid: RULE_UUID, updatedAt: 1796154520, createdAt: 1796154520, state: 'ENABLED',
  organization: { uuid: SCOPE, hub: null, name: 'ACME' }, hub: null,
  label: 'High-risk countries', content: 'Refuse a customer resident in a country of the FATF black list.', weight: 200, pinned: true, kindAffinity: ['KYC', 'KYB'],
}
const IMPORT = { status: 'queued', count: 2, jobs: ['job-1', 'job-2'] }
const PDF = 'JVBERi0xLjcK'

const byMethod = (answers) => (req, res) => {
  const [status, payload] = answers[req.method] ?? error(405, 'method_not_allowed')
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(payload))
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/intelligence/rule': byMethod({ GET: [200, { count: 1, items: [RULE] }], POST: [201, { uuid: RULE_UUID }] }),
  [`/intelligence/rule/${RULE_UUID}`]: byMethod({ GET: [200, RULE], PUT: [200, []] }),
  '/intelligence/rule/bulk': byMethod({ POST: [201, IMPORT] }),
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

/** Asserts that `call` is refused with this TypeError, and that nothing reached the API */
async function refused(call, message) {
  const before = api.seen.length
  await assert.rejects(call, { name: 'TypeError', message })
  assert.equal(api.seen.length, before, message)
}

test('rule.list → GET /intelligence/rule with the filters and the organization of the scope, answered raw', async () => {
  assert.deepEqual(await client.rule.list(), { count: 1, items: [RULE] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/intelligence/rule?organization=${SCOPE}`)
  await client.rule.list({ state: RuleState.DISABLED, pinned: false, offset: 0, limit: 50 })
  assert.equal(api.last().url, `/intelligence/rule?offset=0&limit=50&state=DISABLED&pinned=false&organization=${SCOPE}`)
  await session.rule.list({ pinned: true })
  assert.equal(api.last().url, `/intelligence/rule?pinned=true&organization=${SCOPE}`)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  client.useScope('other-org')
  await client.rule.list()
  assert.equal(api.last().url, '/intelligence/rule?organization=other-org')
  assert.equal(api.last().headers['bitgen-scope'], 'other-org')
  client.useScope(SCOPE)
})

test('rule.get → GET /intelligence/rule/{uuid}, the rule by uuid, by model or by the Created of create()', async () => {
  assert.deepEqual(await client.rule.get(RULE_UUID), RULE)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/intelligence/rule/${RULE_UUID}`)
  await client.rule.get(RULE)
  assert.equal(api.last().url, `/intelligence/rule/${RULE_UUID}`)
  await client.rule.get({ uuid: RULE_UUID })
  assert.equal(api.last().url, `/intelligence/rule/${RULE_UUID}`)
})

test('rule.create → POST /intelligence/rule with the fields given and the organization of the scope', async () => {
  assert.deepEqual(await client.rule.create({ label: 'L', content: 'C' }), { uuid: RULE_UUID })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, '/intelligence/rule')
  assert.deepEqual(api.lastBody(), { label: 'L', content: 'C', organization: SCOPE })
  await session.rule.create({ label: 'l'.repeat(149) + '😀', content: 'C', weight: -5, kindAffinity: [], state: RuleState.DISABLED, pinned: false })
  assert.deepEqual(api.lastBody(), { label: 'l'.repeat(149) + '😀', content: 'C', weight: -5, kindAffinity: [], state: 'DISABLED', pinned: false, organization: SCOPE })
  await client.rule.create({ label: 'L', content: 'C', weight: 2147483647, kindAffinity: ['KYC', 'tx'], state: 'ENABLED', pinned: true })
  assert.deepEqual(api.lastBody(), { label: 'L', content: 'C', weight: 2147483647, kindAffinity: ['KYC', 'tx'], state: 'ENABLED', pinned: true, organization: SCOPE })
  await client.rule.create({ label: 'L', content: 'C', weight: -2147483648 })
  assert.equal(api.lastBody().weight, -2147483648)
})

test('the analysis reads 20 000 characters of rules, 16 per rule besides its label and content: a longer rule is refused', async () => {
  await client.rule.create({ label: 'L', content: 'c'.repeat(19983) })
  await client.rule.create({ label: '😀'.repeat(150), content: '😀'.repeat(19834) })
  await client.rule.update(RULE_UUID, { content: 'c'.repeat(19984) })
  await client.rule.update(RULE_UUID, { label: 'l'.repeat(150), content: 'c'.repeat(19834) })
  const message = 'label and content must not exceed 19984 characters together: the analysis reads at most 20000 characters of rules'
  await refused(() => client.rule.create({ label: 'L', content: 'c'.repeat(19984) }), message)
  await refused(() => client.rule.create({ label: '😀'.repeat(150), content: '😀'.repeat(19835) }), message)
  await refused(() => client.rule.update(RULE_UUID, { content: 'c'.repeat(19985) }), message)
  await refused(() => client.rule.update(RULE_UUID, { label: 'l'.repeat(150), content: 'c'.repeat(19835) }), message)
})

test('rule.update → PUT /intelligence/rule/{uuid} with only the fields given', async () => {
  assert.equal(await client.rule.update(RULE_UUID, { pinned: false }), undefined)
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().url, `/intelligence/rule/${RULE_UUID}`)
  assert.deepEqual(api.lastBody(), { pinned: false })
  await session.rule.update(RULE, { state: RuleState.DISABLED })
  assert.deepEqual(api.lastBody(), { state: 'DISABLED' })
  await client.rule.update(RULE_UUID, { label: 'L', content: 'C', weight: 0, kindAffinity: ['AML'], state: 'ENABLED', pinned: true })
  assert.deepEqual(api.lastBody(), { label: 'L', content: 'C', weight: 0, kindAffinity: ['AML'], state: 'ENABLED', pinned: true })
  await client.rule.update(RULE_UUID, { kindAffinity: [] })
  assert.deepEqual(api.lastBody(), { kindAffinity: [] })
})

test('a bad rule, field or change is refused before any request', async () => {
  for (const bad of [{}, { label: 'L' }, { content: 'C' }, null, 'L']) {
    await refused(() => client.rule.create(bad), bad === null || bad === 'L' ? 'params must be an object with label and content' : 'label and content are required')
  }
  const label = 'label must be a non-empty string of at most 150 characters'
  for (const bad of ['', '  ', 'l'.repeat(151), 'l'.repeat(150) + '😀', 5, null]) {
    await refused(() => client.rule.create({ label: bad, content: 'C' }), label)
    await refused(() => client.rule.update(RULE_UUID, { label: bad }), label)
  }
  for (const bad of ['', ' \n', 5, null]) {
    await refused(() => client.rule.create({ label: 'L', content: bad }), 'content must be a non-empty string')
  }
  for (const bad of [1.5, '100', NaN, Infinity, 2147483648, -2147483649, null, true]) {
    await refused(() => client.rule.update(RULE_UUID, { weight: bad }), 'weight must be a whole number from -2147483648 to 2147483647')
  }
  // eslint-disable-next-line no-sparse-arrays
  for (const bad of ['KYC', 'KYC,KYB', [''], [' '], ['KYC', 5], [null], null, {}, [, 'KYC']]) {
    await refused(() => client.rule.update(RULE_UUID, { kindAffinity: bad }), 'kindAffinity must be an array of non-empty strings')
  }
  for (const bad of ['PENDING', 'enabled', '', 'OPEN', 5, null]) {
    await refused(() => client.rule.update(RULE_UUID, { state: bad }), 'state must be ENABLED or DISABLED')
    await refused(() => client.rule.list({ state: bad }), 'state must be ENABLED or DISABLED')
  }
  for (const bad of ['true', 1, 0, null]) {
    await refused(() => client.rule.update(RULE_UUID, { pinned: bad }), 'pinned must be a boolean')
    await refused(() => client.rule.list({ pinned: bad }), 'pinned must be a boolean')
  }
  for (const bad of [{}, null, 'x', { other: 1 }]) {
    await refused(() => client.rule.update(RULE_UUID, bad), 'update needs at least one of label, content, weight, kindAffinity, state and pinned')
  }
  for (const bad of ['', ' ', { uuid: '' }]) {
    await refused(() => client.rule.get(bad), 'rule must be a non-empty string, or a model with a non-empty uuid')
    await refused(() => client.rule.update(bad, { pinned: true }), 'rule must be a non-empty string, or a model with a non-empty uuid')
  }
  await refused(() => client.rule.get('..'), 'rule must not be "." or ".."')
})

test('rule.import → POST /intelligence/rule/bulk with the PDFs, their data: prefix taken off, and the organization of the scope', async () => {
  assert.deepEqual(await client.rule.import([PDF]), IMPORT)
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, '/intelligence/rule/bulk')
  assert.deepEqual(api.lastBody(), { files: [PDF], organization: SCOPE })
  await session.rule.import([`data:application/pdf;base64,${PDF}`, { name: 'policy.pdf', content: `data:application/pdf;name=p.pdf;base64,${PDF}` }, ` ${PDF}\n`])
  assert.deepEqual(api.lastBody(), { files: [PDF, { name: 'policy.pdf', content: PDF }, ` ${PDF}\n`], organization: SCOPE })
  await client.rule.import(Array.from({ length: 10 }, (_, i) => ({ name: `p${i}.pdf`, content: PDF })))
  assert.equal(api.lastBody().files.length, 10)
  await client.rule.import([{ name: 'n'.repeat(149) + '😀', content: PDF }, { name: 'bulk-0.pdf ', content: PDF }])
  assert.equal(api.lastBody().files[0].name, 'n'.repeat(149) + '😀')
})

test('import: the count, an empty file, a name, a data: URI not in base64 are refused before any request', async () => {
  for (const bad of [[], null, PDF, Array.from({ length: 11 }, () => PDF)]) {
    await refused(() => client.rule.import(bad), 'files must be an array of 1 to 10 PDF')
  }
  for (const bad of ['', ' \n ', 'data:application/pdf;base64,', 'data:;base64, ']) {
    await refused(() => client.rule.import([PDF, bad]), 'files[1] is empty')
  }
  await refused(() => client.rule.import([{ name: 'a.pdf', content: '' }]), 'files[0] is empty')
  for (const bad of [5, null, ['x'], { name: 'a.pdf' }, { name: 'a.pdf', content: 5 }]) {
    await refused(() => client.rule.import([bad]), 'files[0] must be a PDF in base64, a data: URI, or { name, content }')
  }
  // eslint-disable-next-line no-sparse-arrays
  await refused(() => client.rule.import([, PDF]), 'files[0] must be a PDF in base64, a data: URI, or { name, content }')
  await refused(() => client.rule.import(['data:application/pdf,%25PDF']), 'files[0] is a data: URI that is not in base64')
  for (const bad of ['', '  ', 'n'.repeat(151), 'n'.repeat(150) + '😀', 5]) {
    await refused(() => client.rule.import([{ name: bad, content: PDF }]), 'files[0].name must be a non-empty string of at most 150 characters')
  }
  await refused(() => client.rule.import([{ name: 'a.pdf', content: PDF }, { name: 'a.pdf', content: PDF }]),
    'files[1]: two files are named a.pdf — a file without a name is named bulk-<its rank>.pdf')
  await refused(() => client.rule.import([PDF, { name: 'bulk-0.pdf', content: PDF }]),
    'files[1]: two files are named bulk-0.pdf — a file without a name is named bulk-<its rank>.pdf')
})

test('import: a PDF of 5 MiB passes, one byte more is refused — whitespace and a data: prefix do not count', async () => {
  const largest = 'A'.repeat(6990507) + '='
  await client.rule.import([largest])
  await client.rule.import([`data:application/pdf;base64,${largest.slice(0, 1000)}\n${largest.slice(1000)}`])
  await client.rule.import(['A'.repeat(6990506) + '=='])
  await client.rule.import(['A'.repeat(6990508) + '=='])   // two padding characters weigh two bytes, not one
  await refused(() => client.rule.import(['A'.repeat(6990508)]), 'files[0] is larger than 5 MiB')
  await refused(() => client.rule.import([PDF, { name: 'big.pdf', content: 'A'.repeat(6990509) + '==' }]), 'files[1] is larger than 5 MiB')
})

test('import: a request is at most 20 MiB — the body is measured as it is sent', async () => {
  const body = (third) => JSON.stringify({ files: ['A'.repeat(6990504), 'A'.repeat(6990504), third], organization: SCOPE })
  const overhead = body('').length
  const fits = 'A'.repeat(20 * 1024 * 1024 - overhead)
  await client.rule.import(['A'.repeat(6990504), 'A'.repeat(6990504), fits])
  assert.equal(Buffer.byteLength(api.last().body), 20 * 1024 * 1024)
  await refused(() => client.rule.import(['A'.repeat(6990504), 'A'.repeat(6990504), fits + 'A']),
    'the import is larger than the 20 MiB a request may carry: split it into several imports')
  // 122 characters of wrapper and name for 150 taken off: under the limit in characters, 72 bytes over it in UTF-8
  await refused(() => client.rule.import(['A'.repeat(6990504), 'A'.repeat(6990504), { name: 'é'.repeat(100), content: fits.slice(150) }]),
    'the import is larger than the 20 MiB a request may carry: split it into several imports')
})

test('rule errors → BitgenError { status, code }', async () => {
  const cases = [[404, 'unknown_rule'], [404, 'rule_not_found'], [422, 'rule_extraction_in_progress'], [400, 'invalid_rule_state'], [422, 'invalid_rule_pinned'],
    [400, 'required_index_missing::label'], [422, 'invalid_base64'], [422, 'invalid_file_type'], [422, 'file_too_large'], [403, 'forbidden_permission']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/intelligence/rule': error(status, code), [`/intelligence/rule/${RULE_UUID}`]: error(status, code), '/intelligence/rule/bulk': error(status, code) })
    const broken = clientFor(failing.port, { scope: SCOPE }).client
    await rejectsWith(() => broken.rule.list(), status, code)
    await rejectsWith(() => broken.rule.get(RULE_UUID), status, code)
    await rejectsWith(() => broken.rule.create({ label: 'L', content: 'C' }), status, code)
    await rejectsWith(() => broken.rule.update(RULE_UUID, { pinned: true }), status, code)
    await rejectsWith(() => broken.rule.import([PDF]), status, code)
    failing.stop()
  }
})
