// `client.invitation` against the mock API (contract § 11 septies): answering, resending, reactivating.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startMockApi, clientFor, error, rejectsWith } from './mock-server.js'

const SCOPE = 'org-uuid'
const COLLAB = 'af7b5ba0-bb2b-4961-acd3-198664868b2e'
const USER = 'eb566c54-96b2-4ef0-b972-f75749edb1ce'
const TOKEN = '2913a06af66070de5662167d532ed9c7'
const SESSION = { accessToken: TOKEN, sessionStartAt: 1796154520, sessionEndAt: 1796158120, rememberMe: false, data: [] }

const ROUTES = {
  '/account/login': [202, { uuid: USER, session: SESSION }],
  [`/invitation/${COLLAB}`]: [202, []],
  [`/invitation/${COLLAB}/resend`]: [201, []],
  '/invitation/nope': error(404, 'unknown_collaboration'),
  [`/customer/${USER}/resend-activation`]: [200, { uuid: USER }],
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

test('invitation.accept and decline → PATCH /invitation/{collaboration} with the action', async () => {
  await session.invitation.accept(COLLAB)
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/invitation/${COLLAB}`)
  assert.deepEqual(api.lastBody(), { action: 'accept' })

  await session.invitation.decline(COLLAB)
  assert.deepEqual(api.lastBody(), { action: 'decline' })

  // the link may be given as the model the account carries
  await session.invitation.accept({ uuid: COLLAB, state: 'WAIT', invitation: null, roles: [], mandate: 'NONE', mandatedAt: null })
  assert.equal(api.last().url, `/invitation/${COLLAB}`)
  await rejectsWith(() => session.invitation.accept('nope'), 404, 'unknown_collaboration')
  await assert.rejects(() => session.invitation.accept(''), { name: 'TypeError', message: 'collaboration must be a non-empty string, or a model with a non-empty uuid' })
})

test('answering an invitation needs a session: an API key is refused before any request', async () => {
  const before = api.seen.length
  for (const name of ['accept', 'decline']) {
    await assert.rejects(() => keyed.invitation[name](COLLAB), {
      name: 'TypeError',
      message: `client.invitation.${name}() needs a session: give login and password, or a token, in the configuration`,
    })
  }
  assert.equal(api.seen.length, before)
})

test('invitation.resend → POST /invitation/{collaboration}/resend, with a key too', async () => {
  await keyed.invitation.resend(COLLAB)
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().url, `/invitation/${COLLAB}/resend`)
  assert.equal(api.last().headers['api-key'], 'a-long-api-key-value')
})

test('invitation.resendActivation → PATCH /customer/{user}/resend-activation', async () => {
  assert.deepEqual(await keyed.invitation.resendActivation(USER), { uuid: USER })
  assert.equal(api.last().method, 'PATCH')
  assert.equal(api.last().url, `/customer/${USER}/resend-activation`)
  // a model carrying the uuid is accepted, like everywhere a user is expected
  await keyed.invitation.resendActivation({ uuid: USER })
  assert.equal(api.last().url, `/customer/${USER}/resend-activation`)
  await assert.rejects(() => keyed.invitation.resendActivation(''), { name: 'TypeError', message: 'user must be a non-empty uuid or email, or a model with a non-empty uuid' })
})

test('identifiers are encoded as path segments, never sent as is', async () => {
  const api2 = await startMockApi({
    '/invitation/collab%2F1': [202, []],
    '/invitation/collab%3Fx%3D1/resend': [201, []],
    '/customer/user%2F2/resend-activation': [200, { uuid: USER }],
    '/account/login': [202, { uuid: USER, session: { accessToken: 'tok', sessionStartAt: 1, sessionEndAt: 3601, rememberMe: false } }],
  })
  const signed = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client

  await signed.invitation.accept('collab/1')
  assert.equal(api2.last().url, '/invitation/collab%2F1')

  await signed.invitation.resend('collab?x=1')
  assert.equal(api2.last().url, '/invitation/collab%3Fx%3D1/resend')

  await signed.invitation.resendActivation('user/2')
  assert.equal(api2.last().url, '/customer/user%2F2/resend-activation')

  // `.` and `..` would be normalized away by the URL
  const seen = api2.seen.length
  for (const bad of ['.', '..']) {
    await assert.rejects(() => signed.invitation.accept(bad), { name: 'TypeError', message: 'collaboration must not be "." or ".."' })
  }
  assert.equal(api2.seen.length, seen, 'nothing was sent')
  api2.stop()
})

test('invitation errors → BitgenError { status, code }', async () => {
  const api2 = await startMockApi({
    '/account/login': [202, { uuid: USER, session: SESSION }],
    [`/invitation/${COLLAB}`]: error(412, 'invitation_not_waiting'),
    [`/invitation/${COLLAB}/resend`]: error(404, 'unknown_invitation'),
    [`/customer/${USER}/resend-activation`]: error(412, 'not_pending_activation'),
  })
  const signed = clientFor(api2.port, { scope: SCOPE, apiKey: undefined, login: 'jb@bitgen.com', password: 'secret-password' }).client
  await rejectsWith(() => signed.invitation.accept(COLLAB), 412, 'invitation_not_waiting')
  await rejectsWith(() => signed.invitation.resend(COLLAB), 404, 'unknown_invitation')
  await rejectsWith(() => signed.invitation.resendActivation(USER), 412, 'not_pending_activation')
  api2.stop()
})
