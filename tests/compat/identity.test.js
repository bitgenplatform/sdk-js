// `client.identity` against the mock API (contract § 11 decies): questionnaire, documents, renewal, review.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { IdentityDocument, IdentityDocumentType, IdentityMode, IdentityRenewal, IncomeSource, NetIncome, CryptoExperience, BusinessActivity } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const USER = '3c9e7a51-2b4d-4f6a-8e1c-5d7b9a0f2e48'
const KYB = '8f2a6c4e-1d3b-4e5f-9a7c-0b2d4f6a8c1e'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const PNG = { data: 'iVBORw0KGgo=', extension: 'png' }
const PDF = { data: 'JVBERi0xLjQ=', extension: 'pdf' }
const KYC_ANSWERS = { source_income: IncomeSource.SALARY, net_income: NetIncome.FROM_25000_TO_40000, experience: CryptoExperience.NEVER, ppe: false }

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  [`/identity/survey/${USER}`]: [201, { url: 'https://verify.example.com/session/1' }],
  [`/identity/survey/${KYB}`]: [201, { url: null }],
  '/identity/survey/blocked': error(423, 'identity_blocked'),
  [`/identity/documents/${USER}`]: [201, []],
  [`/identity/documents/${KYB}`]: [201, []],
  [`/identity/renew/${USER}/KYC`]: [200, { status: 'reset' }],
  [`/identity/renew/${USER}/KYB`]: [200, { status: 'requested' }],
  [`/identity/documents/${USER}/identity`]: (req, res) => {
    const answer = req.method === 'GET' ? { data: ['cmVjdG8=', 'dmVyc28='] } : []
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answer))
  },
  [`/identity/documents/${KYB}/kbis`]: (req, res) => {
    const answer = req.method === 'GET' ? { data: ['JVBERi0xLjQ='] } : []
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answer))
  },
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

test('survey → POST /identity/survey/{identity} with the answers as given, the page of the provider answered', async () => {
  assert.equal(await keyed.identity.survey(USER, KYC_ANSWERS), 'https://verify.example.com/session/1')
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/identity/survey/${USER}`)
  assert.deepEqual(api.lastBody(), KYC_ANSWERS)
  assert.equal(api.last().headers['api-key'], 'a-long-api-key-value')
  // a KYB file by the model of the file, no page: null
  assert.equal(await session.identity.survey({ uuid: KYB, mode: 'KYB' }, { activity: BusinessActivity.NONE }), null)
  assert.equal(api.last().url, `/identity/survey/${KYB}`)
  assert.deepEqual(api.lastBody(), { activity: 'none' })
  await rejectsWith(() => keyed.identity.survey('blocked', KYC_ANSWERS), 423, 'identity_blocked')
})

test('survey refuses answers that are not an object, and a yes-or-no answer that is not a boolean, before any request', async () => {
  const sent = api.seen.length
  for (const bad of [null, [], 'salary', 12]) {
    await assert.rejects(() => keyed.identity.survey(USER, bad), { name: 'TypeError', message: 'answers must be an object: the questionnaire' })
  }
  for (const flag of ['european_residency', 'ppe', 'ppp']) {
    // the API reads "false" as true: a person would be declared politically exposed
    for (const bad of ['false', 0, 1, null]) {
      await assert.rejects(() => keyed.identity.survey(USER, { ...KYC_ANSWERS, [flag]: bad }), { name: 'TypeError', message: `answers.${flag} must be true or false` }, `${flag} ${bad}`)
    }
  }
  assert.equal(api.seen.length, sent)
  // true and an absent answer go through
  await keyed.identity.survey(USER, { ...KYC_ANSWERS, european_residency: true, ppe: undefined, ppp: true })
  const { ppe, ...others } = KYC_ANSWERS
  assert.equal(ppe, false)
  assert.deepEqual(api.lastBody(), { ...others, european_residency: true, ppp: true })
})

test('upload → POST /identity/documents/{identity} with the document as given', async () => {
  const documents = [
    [USER, { mode: IdentityDocument.IDENTITY, documentType: IdentityDocumentType.PASSPORT, passport: PNG }],
    [USER, { mode: IdentityDocument.IDENTITY, documentType: IdentityDocumentType.ID, recto: PNG, verso: PNG }],
    [USER, { mode: IdentityDocument.RESIDENCY, residency: PDF }],
    [KYB, { mode: IdentityDocument.KBIS, kbis: PDF }],
    [KYB, { mode: IdentityDocument.STATUS, status: PDF }],
    [KYB, { mode: IdentityDocument.DOMICILIATION, domiciliation: PDF }],
    [KYB, { mode: IdentityDocument.RBE, rbe: PDF }],
  ]
  for (const [identity, document] of documents) {
    assert.equal(await keyed.identity.upload(identity, document), undefined)
    assert.equal(api.last().method, 'POST')
    assert.equal(api.last().url, `/identity/documents/${identity}`)
    assert.deepEqual(api.lastBody(), document, document.mode)
  }
})

test('upload refuses a file the API could not read before any request — it would answer an error 500', async () => {
  const sent = api.seen.length
  const cases = [
    [null, 'document must be an object: { mode, … } and its files'],
    [[], 'document must be an object: { mode, … } and its files'],
    [{ residency: PDF }, 'document.mode must be a non-empty string'],
    [{ mode: ' ', residency: PDF }, 'document.mode must be a non-empty string'],
    [{ mode: 'identity', passport: PNG }, 'document.documentType must be a non-empty string'],
    [{ mode: 'identity', documentType: 'passport' }, 'document.passport must be a file: { data, extension }, data in base64'],
    [{ mode: 'identity', documentType: 'passport', passport: 'iVBORw0KGgo=' }, 'document.passport must be a file: { data, extension }, data in base64'],
    [{ mode: 'identity', documentType: 'id', recto: PNG }, 'document.verso must be a file: { data, extension }, data in base64'],
    [{ mode: 'identity', documentType: 'id', verso: PNG }, 'document.recto must be a file: { data, extension }, data in base64'],
    [{ mode: 'residency', residency: true }, 'document.residency must be a file: { data, extension }, data in base64'],
    [{ mode: 'residency', residency: { data: '', extension: 'pdf' } }, 'document.residency must be a file: { data, extension }, data in base64'],
    [{ mode: 'residency', residency: { data: 'JVBERi0xLjQ=' } }, 'document.residency must be a file: { data, extension }, data in base64'],
    [{ mode: 'residency', residency: { data: 'JVBERi0xLjQ=', extension: 7 } }, 'document.residency must be a file: { data, extension }, data in base64'],
    [{ mode: 'residency' }, 'document.residency must be a file: { data, extension }, data in base64'],
    [{ mode: 'kbis' }, 'document.kbis must be a file: { data, extension }, data in base64'],
    [{ mode: 'status' }, 'document.status must be a file: { data, extension }, data in base64'],
    [{ mode: 'domiciliation' }, 'document.domiciliation must be a file: { data, extension }, data in base64'],
    [{ mode: 'rbe' }, 'document.rbe must be a file: { data, extension }, data in base64'],
    [{ mode: 'status', status: [PDF] }, 'document.status must be a file: { data, extension }, data in base64'],
    [{ mode: 'domiciliation', domiciliation: null }, 'document.domiciliation must be a file: { data, extension }, data in base64'],
    [{ mode: 'rbe', rbe: { data: ' ', extension: 'pdf' } }, 'document.rbe must be a file: { data, extension }, data in base64'],
    // a file sent beside the one of the document is checked too
    [{ mode: 'kbis', kbis: PDF, rbe: 'x' }, 'document.rbe must be a file: { data, extension }, data in base64'],
  ]
  for (const [document, message] of cases) {
    await assert.rejects(() => keyed.identity.upload(USER, document), { name: 'TypeError', message }, JSON.stringify(document))
  }
  assert.equal(api.seen.length, sent)
})

test('upload leaves to the API what it judges: an unknown document or type, the content and the extension of a file', async () => {
  for (const document of [
    { mode: 'selfie' },
    { mode: 'identity', documentType: 'driving_licence' },
    { mode: 'residency', residency: { data: 'not base64!', extension: 'exe' } },
  ]) {
    await keyed.identity.upload(USER, document)
    assert.deepEqual(api.lastBody(), document)
  }
})

test('renew → PATCH /identity/renew/{user}/{mode}, what was done answered', async () => {
  assert.equal(await keyed.identity.renew(USER, IdentityMode.KYC), IdentityRenewal.RESET)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/identity/renew/${USER}/KYC`)
  assert.equal(await session.identity.renew({ uuid: USER }, IdentityMode.KYB), IdentityRenewal.REQUESTED)
  assert.equal(api.last().url, `/identity/renew/${USER}/KYB`)
  const sent = api.seen.length
  for (const bad of ['kyc', 'KYX', '', undefined]) {
    await assert.rejects(() => keyed.identity.renew(USER, bad), { name: 'TypeError', message: 'mode must be KYC or KYB' }, String(bad))
  }
  await assert.rejects(() => keyed.identity.renew(' ', 'KYC'), { name: 'TypeError', message: 'user must be a non-empty string, or a model with a non-empty uuid' })
  assert.equal(api.seen.length, sent)
})

test('document → GET /identity/documents/{identity}/{document}, the files in base64', async () => {
  assert.deepEqual(await session.identity.document(USER, IdentityDocument.IDENTITY), ['cmVjdG8=', 'dmVyc28='])
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/identity/documents/${USER}/identity`)
  assert.deepEqual(await session.identity.document({ uuid: KYB }, IdentityDocument.KBIS), ['JVBERi0xLjQ='])
  assert.equal(api.last().url, `/identity/documents/${KYB}/kbis`)
})

test('validate, reject and request → PATCH /identity/documents/{identity}/{step} with the action and its reason', async () => {
  const calls = [
    ['validate', [USER, 'identity'], { action: 'validate' }],
    ['validate', [USER, 'identity', 'checked by hand'], { action: 'validate', reason: 'checked by hand' }],
    ['validate', [USER, 'identity', ''], { action: 'validate', reason: '' }],
    ['reject', [USER, 'identity', 'expired passport'], { action: 'reject', reason: 'expired passport' }],
    ['request', [KYB, 'kbis', 'older than three months'], { action: 'request', reason: 'older than three months' }],
  ]
  for (const [name, args, body] of calls) {
    assert.equal(await session.identity[name](...args), undefined)
    assert.equal(api.last().method, 'PATCH')
    assert.equal(api.last().url, `/identity/documents/${args[0]}/${args[1]}`)
    assert.deepEqual(api.lastBody(), body, name)
  }
})

test('reject and request need a reason, validate takes a string one — refused before any request', async () => {
  const sent = api.seen.length
  for (const name of ['reject', 'request']) {
    for (const bad of [undefined, '', '   ', 12]) {
      await assert.rejects(() => session.identity[name](USER, 'identity', bad), { name: 'TypeError', message: 'reason must be a non-empty string' }, `${name} ${bad}`)
    }
  }
  for (const bad of [null, 12, { text: 'x' }]) {
    await assert.rejects(() => session.identity.validate(USER, 'identity', bad), { name: 'TypeError', message: 'reason must be a string' })
  }
  assert.equal(api.seen.length, sent)
})

const SESSION_ONLY = ['document', 'validate', 'reject', 'request']
const WITH_A_KEY = ['survey', 'upload', 'renew']

test('reading and reviewing a document need a session: a key is refused before any request', async () => {
  const sent = api.seen.length
  for (const name of SESSION_ONLY) {
    await assert.rejects(() => keyed.identity[name](USER, 'identity', 'a reason'), {
      name: 'TypeError',
      message: `client.identity.${name}() needs a session: give login and password, or a token, in the configuration`,
    }, name)
  }
  assert.equal(api.seen.length, sent)
})

test('the questionnaire, the documents and the renewal take a session too', async () => {
  await session.identity.survey(USER, KYC_ANSWERS)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.identity.upload(USER, { mode: 'residency', residency: PDF })
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  await session.identity.renew(USER, 'KYC')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('every method is in one of the two lists', () => {
  const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(session.identity))
    .filter((name) => name !== 'constructor' && name !== 'review')
  assert.deepEqual([...methods].sort(), [...SESSION_ONLY, ...WITH_A_KEY].sort())
})

test('identifiers are encoded as path segments, and an empty one is refused before any request', async () => {
  const api2 = await startMockApi({
    '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
    '/identity/survey/a%2Fb': [201, { url: null }],
    '/identity/documents/a%3Fb': [201, []],
    '/identity/renew/a%2Fb/KYC': [200, { status: 'reset' }],
    '/identity/documents/a%2Fb/x%2Fy': [200, { data: [] }],
  })
  const signed = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
  try {
    await signed.identity.survey('a/b', { activity: 'none' })
    assert.equal(api2.last().url, '/identity/survey/a%2Fb')
    await signed.identity.upload('a?b', { mode: 'rbe', rbe: PDF })
    assert.equal(api2.last().url, '/identity/documents/a%3Fb')
    await signed.identity.renew('a/b', 'KYC')
    assert.equal(api2.last().url, '/identity/renew/a%2Fb/KYC')
    await signed.identity.document('a/b', 'x/y')
    assert.equal(api2.last().url, '/identity/documents/a%2Fb/x%2Fy')
    await signed.identity.validate('a/b', 'x/y')
    assert.equal(api2.last().url, '/identity/documents/a%2Fb/x%2Fy')
    const sent = api2.seen.length
    for (const bad of ['', '.', '..']) {
      await assert.rejects(() => signed.identity.survey(bad, { activity: 'none' }), { name: 'TypeError' }, `survey ${bad}`)
      await assert.rejects(() => signed.identity.upload(bad, { mode: 'rbe', rbe: PDF }), { name: 'TypeError' }, `upload ${bad}`)
      await assert.rejects(() => signed.identity.renew(bad, 'KYC'), { name: 'TypeError' }, `renew ${bad}`)
      await assert.rejects(() => signed.identity.document(USER, bad), { name: 'TypeError' }, `document ${bad}`)
      await assert.rejects(() => signed.identity.reject(USER, bad, 'a reason'), { name: 'TypeError' }, `step ${bad}`)
      await assert.rejects(() => signed.identity.document(bad, 'kbis'), { name: 'TypeError' }, `identity ${bad}`)
    }
    await assert.rejects(() => signed.identity.survey(' ', { activity: 'none' }), { message: 'identity must be a non-empty string, or a model with a non-empty uuid' })
    await assert.rejects(() => signed.identity.document(USER, '..'), { message: 'document must not be "." or ".."' })
    await assert.rejects(() => signed.identity.validate(USER, ''), { message: 'step must be a non-empty string' })
    assert.equal(api2.seen.length, sent)
  } finally {
    api2.stop()
  }
})
