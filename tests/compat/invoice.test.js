// `client.invoice` against the mock API (contract § 11 duodecies): the invoices of the organization and their PDF.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { InvoiceState } from '../../dist/esm/index.js'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const INVOICE_UUID = '8b2f4c6d-1e3a-4b5c-9d7e-0f1a2b3c4d5e'
const TOKEN = '0f1e2d3c4b5a69788796a5b4c3d2e1f0'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }
const LINK = 'https://storage.example.com/invoices/invoice.pdf?signature=abc'
const INVOICE = {
  uuid: INVOICE_UUID,
  updatedAt: 1777910170,
  createdAt: 1777025970,
  state: 'PAID',
  data: {
    title: 'Customer invoice',
    emailTemplate: 'Billing/Invoice/Business/Activation',
    locale: 'EN',
    address: '1 rue de la Paix, 75002 Paris, France',
    items: [{ label: 'Subscription', amount: 4200, quantity: 1, amountWithoutVat: 3500, serviceCost: 0, vat: 700 }],
    invoice: { date: '24/04/2026', number: 'BTGN-EXAMPLE0001', payment: [{ mode: 'sepa' }] },
    customer: { firstname: 'Jane', lastname: 'Doe', email: 'jane@example.com' },
    organization: { name: 'ACME', number: '123456789', vat: 'FR00123456789' },
  },
  amount: 4200,
}

const ROUTES = {
  '/account/login': [202, { uuid: 'user-uuid', session: SESSION }],
  '/invoice': [200, { count: 1, items: [INVOICE] }],
  [`/invoice/${INVOICE_UUID}/download`]: [200, { url: LINK }],
  '/invoice/unknown/download': error(404, 'unknown_invoice'),
  '/invoice/a%2Fb/download': [200, { url: LINK }],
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

test('invoice.list → GET /invoice with the page, answered raw', async () => {
  const page = await client.invoice.list()
  assert.deepEqual(page, { count: 1, items: [INVOICE] })
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, '/invoice')
  assert.equal(page.items[0].state, InvoiceState.PAID)
  await client.invoice.list({ offset: 10, limit: 50 })
  assert.equal(api.last().url, '/invoice?offset=10&limit=50')
  await session.invoice.list({ limit: 5 })
  assert.equal(api.last().url, '/invoice?limit=5')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('invoice.download → GET /invoice/{uuid}/download, answers the link alone', async () => {
  assert.equal(await client.invoice.download(INVOICE_UUID), LINK)
  assert.equal(api.last().method, 'GET')
  assert.equal(api.last().url, `/invoice/${INVOICE_UUID}/download`)
  assert.equal(await session.invoice.download(INVOICE), LINK)
  assert.equal(api.last().url, `/invoice/${INVOICE_UUID}/download`)
  assert.equal(await client.invoice.download('a/b'), LINK)   // the uuid is encoded in the path
  assert.equal(api.last().url, '/invoice/a%2Fb/download')
  await rejectsWith(() => client.invoice.download('unknown'), 404, 'unknown_invoice')
})

test('invoice.download refuses an empty reference before any request', async () => {
  const before = api.seen.length
  for (const bad of ['', '  ', { uuid: '' }]) {
    await assert.rejects(() => client.invoice.download(bad), { name: 'TypeError', message: 'invoice must be a non-empty string, or a model with a non-empty uuid' })
  }
  await assert.rejects(() => client.invoice.download('..'), { name: 'TypeError', message: 'invoice must not be "." or ".."' })
  assert.equal(api.seen.length, before)
})

test('invoice errors → BitgenError { status, code }', async () => {
  const cases = [[403, 'invalid_api_key'], [403, 'invoice_download_forbidden'], [412, 'invoice_pdf_not_compiled'], [403, 'forbidden_permission']]
  for (const [status, code] of cases) {
    const failing = await startMockApi({ '/invoice': error(status, code), [`/invoice/${INVOICE_UUID}/download`]: error(status, code) })
    try {
      const { client: c } = clientFor(failing.port, { scope: SCOPE })
      await rejectsWith(() => c.invoice.download(INVOICE_UUID), status, code)
      await rejectsWith(() => c.invoice.list(), status, code)
    } finally {
      failing.stop()
    }
  }
})
