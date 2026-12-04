// Sign-in of a user against a mock API: the three ways to authenticate, the lazy sign-in, the token carried as a
// bearer, the renewal on an expired or refused session, the second factor, and the sign-out. Runs on the built
// ESM output — built by `pretest`.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { BitgenError } from '../../dist/esm/index.js'
import { startMockApi, Probe, error, rejectsWith } from './mock-server.js'

const TOKEN = 'session-token-1'
const NEXT_TOKEN = 'session-token-2'
const TFA_TOKEN = 'tfa-token'

/** Epoch seconds, as the API sends them */
const now = () => Math.floor(Date.now() / 1000)

/**
 * An account as the API answers it to a sign-in: the user, and the session to carry. `length` is how long the API
 * gives it, in seconds — what the SDK counts from, rather than the epoch of its end.
 */
const account = (token, length = 3600, rememberMe = false, organizations = ORGANIZATIONS) => ({
  uuid: 'user-uuid',
  organizations,
  session: { accessToken: token, sessionStartAt: now(), sessionEndAt: now() + length, rememberMe },
})

/** The organizations of the user, as a sign-in answers them: one they work in, and an invitation awaiting an answer */
const ORGANIZATIONS = [
  { uuid: 'org-a', state: 'ENABLED', name: 'ACME', collaboration: { uuid: 'collab-a', state: 'ENABLED', roles: ['ROLE_ADMIN'] } },
  { uuid: 'org-b', state: 'ENABLED', name: 'Globex', collaboration: { uuid: 'collab-b', state: 'WAIT', roles: ['ROLE_EMPLOYEE'] } },
]

/** What a call that needs an organization answers, before any request, while a session client has none */
const NO_SCOPE = { name: 'TypeError', message: 'This call needs a scope: call client.useScope() with one of the organizations of the session, or give scope in the configuration' }

let api
/** Tokens the mock API accepts, newest last — a request carrying another one is refused like the API does */
let accepted
/** What the next sign-in answers */
let answer
/** `true` to refuse every call whatever the token it carries — a session the API never accepts */
let refuseCalls
/** `true` to drop the connection on a sign-out, as a network failure does */
let dropLogout
/** How many refusals are answered late, so another call renews the session in the meantime */
let lateRefusals
/** `true` when the API no longer holds the sign-in the second factor belongs to */
let tfaGone

before(async () => {
  api = await startMockApi({
    '/account/login': (req, res, raw) => {
      const body = JSON.parse(raw || '{}')
      const payload = req.method === 'PATCH'
        ? (tfaGone
            ? { error: true, message: 'unknown_session', code: 404 }
            : (body.code === '123456' ? account(NEXT_TOKEN) : { error: true, message: 'unvalid_tfa', code: 417 }))
        : answer
      if (payload === null) {
        res.writeHead(204)
        res.end()
        return
      }
      const status = payload.error === true ? payload.code : 202
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(payload))
      if (status === 202) {
        accepted.push(payload.session?.accessToken ?? payload.token)
      }
    },
    '/account/login/logout': (req, res) => {
      if (dropLogout) {
        res.destroy()                   // the connection fails: no HTTP answer at all
        return
      }
      const known = accepted.some((token) => `Bearer ${token}` === req.headers.authorization)
      accepted = accepted.filter((token) => `Bearer ${token}` !== req.headers.authorization)
      const [status, payload] = known ? [202, []] : error(404, 'unknown_session')
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(payload))
    },
    '/echo': (req, res, raw) => {
      // A debugging proxy that echoes the request back, headers and body alike
      res.writeHead(502, { 'content-type': 'text/plain' })
      res.end(`proxy error while sending ${req.headers.authorization} ${raw}`)
    },
    '/applications/core': (req, res) => {
      const authorized = !refuseCalls && accepted.some((token) => `Bearer ${token}` === req.headers.authorization)
      const [status, payload] = authorized ? [200, { count: 0, items: [] }] : error(401, 'token_missmatch')
      const answerIt = () => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(payload))
      }
      if (!authorized && lateRefusals > 0) {
        lateRefusals -= 1
        setTimeout(answerIt, 60)
        return
      }
      answerIt()
    },
  })
})

after(() => api.stop())

beforeEach(() => {
  accepted = []
  refuseCalls = false
  dropLogout = false
  lateRefusals = 0
  tfaGone = false
  answer = account(TOKEN)
  api.seen.length = 0
})

/** A client signing in with a login and a password, on the mock API */
const signingIn = (config = {}) => new Probe({
  scope: 'org-uuid',
  login: 'user@example.com',
  password: 'secret-password',
  host: '127.0.0.1',
  port: api.port,
  isSsl: false,
  ...config,
})

/** The paths the mock API was called on, in order */
const paths = () => api.seen.map((request) => `${request.method} ${request.url}`)

// ─── Configuration ────────────────────────────────────────────────────────────

test('exactly one way to authenticate: a key, a login with its password, or a token', () => {
  const config = { scope: 's' }
  const refused = [
    {},
    { apiKey: 'k', login: 'user@example.com', password: 'p' },
    { apiKey: 'k', token: 't' },
    { token: 't', login: 'user@example.com', password: 'p' },
  ]
  for (const credentials of refused) {
    assert.throws(() => new Probe({ ...config, ...credentials }), {
      name: 'TypeError',
      message: 'BitgenConfig needs exactly one of apiKey, login with password, and token',
    })
  }
  // a login without its password, or the other way round, is that way started and refused on the missing one
  assert.throws(() => new Probe({ ...config, login: 'user@example.com' }), { message: 'BitgenConfig.password must be a non-empty string' })
  assert.throws(() => new Probe({ ...config, password: 'p' }), { message: 'BitgenConfig.login must be a non-empty string' })
  assert.throws(() => new Probe({ ...config, login: '  ', password: 'p' }), { message: 'BitgenConfig.login must be a non-empty string' })
  assert.throws(() => new Probe({ ...config, token: ' ' }), { message: 'BitgenConfig.token must be a non-empty string' })
  // a token travels in a header: the non-ASCII of a session that was mangled is refused, without echoing it
  assert.throws(() => new Probe({ ...config, token: 'tok\nInjected: yes' }), (err) => {
    assert.match(err.message, /token contains invalid characters/)
    assert.ok(!err.message.includes('Injected'))
    return true
  })
  // a password is sent in a body, not in a header: anything non-empty goes, accents included
  assert.doesNotThrow(() => new Probe({ ...config, login: 'user@example.com', password: 'clé-àé' }))
})

test('client.auth needs a session: on a key, every method of it throws', async () => {
  const client = new Probe({ scope: 's', apiKey: 'k' })
  const expected = { name: 'TypeError', message: 'client.auth needs login and password, or token, in the configuration' }
  assert.throws(() => client.auth.session(), expected)
  await assert.rejects(() => client.auth.login(), expected)
  await assert.rejects(() => client.auth.tfa('123456'), expected)
  await assert.rejects(() => client.auth.logout(), expected)
})

test('an empty code of an authenticator is refused before any request', async () => {
  const client = signingIn()
  await assert.rejects(() => client.auth.tfa('  '), { name: 'TypeError', message: 'code must be a non-empty string' })
  assert.deepEqual(paths(), [])
})

// ─── Lazy sign-in ─────────────────────────────────────────────────────────────

test('the first call signs in, the next ones carry the token', async () => {
  const client = signingIn()
  assert.equal(client.auth.session(), null)

  await client.core.list()
  assert.deepEqual(paths(), ['POST /account/login', 'GET /applications/core'])
  const [login, call] = api.seen
  assert.deepEqual(JSON.parse(login.body), { login: 'user@example.com', password: 'secret-password', remember: false })
  assert.equal(login.headers.authorization, undefined)
  assert.equal(login.headers['api-key'], undefined)
  assert.equal(login.headers['bitgen-scope'], 'org-uuid')
  assert.equal(call.headers.authorization, `Bearer ${TOKEN}`)
  assert.equal(call.headers['api-key'], undefined)

  await client.core.list()
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), ['POST /account/login'])

  const session = client.auth.session()
  assert.equal(session.user, 'user-uuid')
  assert.equal(session.token, TOKEN)
  assert.equal(session.endAt, session.startAt + 3600)
  assert.equal(session.rememberMe, false)
  assert.equal(session.isTfaRequired, false)
})

test('login() signs in early and answers the session; remember asks for a week', async () => {
  const week = 7 * 24 * 3600
  answer = account(TOKEN, week, true)
  const client = signingIn({ remember: true })

  const session = await client.auth.login()
  assert.equal(session.token, TOKEN)
  assert.equal(session.endAt, session.startAt + week)
  assert.equal(session.rememberMe, true)
  assert.equal(JSON.parse(api.seen[0].body).remember, true)
})

test('login() does not open a second session while the one held is live', async () => {
  const client = signingIn()
  const first = await client.auth.login()
  const again = await client.auth.login()

  assert.deepEqual(again, first)
  assert.deepEqual(paths(), ['POST /account/login'])
})

test('concurrent first calls sign in once', async () => {
  const client = signingIn()
  await Promise.all([client.core.list(), client.core.list(), client.auth.login()])
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), ['POST /account/login'])
})

test('a sign-in refused rejects with the code of the API, and nothing is retried', async () => {
  answer = { error: true, message: 'login_failed', code: 401 }
  const client = signingIn()
  await rejectsWith(() => client.core.list(), 401, 'login_failed')
  await rejectsWith(() => client.auth.login(), 401, 'login_failed')
  assert.deepEqual(paths(), ['POST /account/login', 'POST /account/login'])
  assert.equal(client.auth.session(), null)
})

// ─── Renewal ──────────────────────────────────────────────────────────────────

test('a session the API refuses is opened again and the call is sent once more', async () => {
  const client = signingIn()
  await client.core.list()
  accepted = []                       // the session is gone, as after a sign-out elsewhere
  answer = account(NEXT_TOKEN)

  await client.core.list()
  assert.deepEqual(paths(), [
    'POST /account/login',
    'GET /applications/core',
    'GET /applications/core',
    'POST /account/login',
    'GET /applications/core',
  ])
  assert.equal(client.auth.session().token, NEXT_TOKEN)
})

test('a 401 is answered with one retry, not a second one', async () => {
  const client = signingIn()
  refuseCalls = true                  // every sign-in answers a token the API then refuses
  await rejectsWith(() => client.core.list(), 401, 'token_missmatch')
  assert.deepEqual(paths(), [
    'POST /account/login',
    'GET /applications/core',
    'POST /account/login',
    'GET /applications/core',
  ])
})

test('a session known to be over is renewed before the call, not after a refusal', async () => {
  answer = account(TOKEN, 3)   // shorter than the margin the SDK renews within
  const client = signingIn()
  await client.auth.login()
  answer = account(NEXT_TOKEN)

  await client.core.list()
  assert.deepEqual(paths(), ['POST /account/login', 'POST /account/login', 'GET /applications/core'])
  assert.equal(api.last().headers.authorization, `Bearer ${NEXT_TOKEN}`)
})

// The API says when a session ends on its own clock; the SDK counts the length it was given. A clock an hour behind
// would otherwise answer a session already over, and every call would sign in again.
test('a clock far off does not renew on every call', async () => {
  const anHourBehind = now() - 3600
  answer = {
    uuid: 'user-uuid',
    session: { accessToken: TOKEN, sessionStartAt: anHourBehind, sessionEndAt: anHourBehind + 3600, rememberMe: false },
  }
  const client = signingIn()

  await client.core.list()
  await client.core.list()
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), ['POST /account/login'])
})

test('a token given in the configuration is sent as is and never renewed', async () => {
  const client = new Probe({ scope: 'org-uuid', token: TOKEN, host: '127.0.0.1', port: api.port, isSsl: false })
  assert.deepEqual(client.auth.session(), { user: null, token: TOKEN, startAt: null, endAt: null, rememberMe: false, isTfaRequired: false, organizations: null })

  accepted = [TOKEN]
  await client.core.list()
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)

  accepted = []
  await rejectsWith(() => client.core.list(), 401, 'token_missmatch')
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), [])
})

// ─── Second factor ────────────────────────────────────────────────────────────

test('an account with a second factor authenticates nothing until the code is given', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()

  const pending = await client.auth.login()
  assert.deepEqual(pending, { user: null, token: TFA_TOKEN, startAt: null, endAt: null, rememberMe: false, isTfaRequired: true, organizations: null })
  await rejectsWith(() => client.core.list(), 0, 'tfa_required')
  assert.deepEqual(paths(), ['POST /account/login'])

  await rejectsWith(() => client.auth.tfa('000000'), 417, 'unvalid_tfa')
  const session = await client.auth.tfa('123456')
  assert.equal(session.isTfaRequired, false)
  assert.equal(session.token, NEXT_TOKEN)
  assert.equal(session.user, 'user-uuid')
  assert.deepEqual(JSON.parse(api.seen[2].body), { token: TFA_TOKEN, code: '123456' })

  await client.core.list()
  assert.equal(api.last().headers.authorization, `Bearer ${NEXT_TOKEN}`)
})

test('the second factor is awaited even when the sign-in happens on the first call', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()

  // No `login()` first: the call signs in, finds a second factor awaited, and nothing is sent with that token
  await rejectsWith(() => client.core.list(), 0, 'tfa_required')
  assert.deepEqual(paths(), ['POST /account/login'])
  assert.equal(client.auth.session().isTfaRequired, true)

  await rejectsWith(() => client.core.list(), 0, 'tfa_required')
  assert.deepEqual(paths(), ['POST /account/login'])
})

test('logout() of a sign-in awaiting its second factor sends nothing and drops the token', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()
  await client.auth.login()

  await client.auth.logout()
  assert.equal(client.auth.session(), null)
  assert.deepEqual(paths(), ['POST /account/login'])
})

test('a sign-in that answers neither a session nor a second factor is reported, not carried', async () => {
  answer = { uuid: 'user-uuid' }
  const client = signingIn()

  await rejectsWith(() => client.core.list(), 0, 'session_not_opened')
  assert.deepEqual(paths(), ['POST /account/login'])
  assert.equal(client.auth.session(), null)
  // login() reports it the same way, rather than answering a session whose token is empty
  await rejectsWith(() => client.auth.login(), 0, 'session_not_opened')
})

test('a token that could not travel in a header is refused, never sent', async () => {
  answer = { uuid: 'user-uuid', session: { accessToken: 'tok\r\nInjected: yes', sessionStartAt: now(), sessionEndAt: now() + 3600 } }
  const client = signingIn()

  await rejectsWith(() => client.core.list(), 0, 'session_not_opened')
  assert.deepEqual(paths(), ['POST /account/login'])
  assert.equal(client.auth.session(), null)
})

test('a sign-in that answers nothing at all is reported, not read as an object', async () => {
  answer = null                       // the mock answers `204 No Content`
  const client = signingIn()

  await rejectsWith(() => client.core.list(), 0, 'session_not_opened')
  assert.deepEqual(paths(), ['POST /account/login'])
})

test('a client given a token alone, signed out, says what it would need to sign in again', async () => {
  const client = new Probe({ scope: 'org-uuid', token: TOKEN, host: '127.0.0.1', port: api.port, isSsl: false })
  accepted = [TOKEN]
  await client.auth.logout()

  await assert.rejects(() => client.auth.login(), {
    name: 'TypeError',
    message: 'BitgenConfig.login and BitgenConfig.password are needed to open a session',
  })
  assert.deepEqual(paths(), ['DELETE /account/login/logout'])
})

test('two calls refused at once open one session, and both are sent again', async () => {
  const client = signingIn()
  await client.auth.login()
  accepted = []                       // the session is gone, as after a sign-out elsewhere
  answer = account(NEXT_TOKEN)

  await Promise.all([client.core.list(), client.core.list()])
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), ['POST /account/login', 'POST /account/login'])
  assert.equal(paths().filter((path) => path === 'GET /applications/core').length, 4)
})

test('a call refused after the session was already renewed is sent again without a second sign-in', async () => {
  const client = signingIn()
  await client.auth.login()
  accepted = []                       // the session is gone, as after a sign-out elsewhere
  answer = account(NEXT_TOKEN)
  lateRefusals = 1                    // one of the two calls learns of the refusal only after the other renewed

  await Promise.all([client.core.list(), client.core.list()])
  assert.deepEqual(paths().filter((path) => path.startsWith('POST')), ['POST /account/login', 'POST /account/login'])
})

test('login() starts a sign-in awaiting its second factor over', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()
  await client.auth.login()

  answer = { token: 'tfa-token-2', checker: 'tfa', isAuth: false }
  const again = await client.auth.login()
  assert.equal(again.token, 'tfa-token-2')
  assert.deepEqual(paths(), ['POST /account/login', 'POST /account/login'])
})

test('a sign-in the API no longer holds is dropped, a wrong code is not', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()
  await client.auth.login()

  // a wrong code leaves the sign-in where it was: another code is still accepted
  await rejectsWith(() => client.auth.tfa('000000'), 417, 'unvalid_tfa')
  assert.equal(client.auth.session().isTfaRequired, true)

  // a 404 says the API does not hold that sign-in any more
  tfaGone = true
  await rejectsWith(() => client.auth.tfa('123456'), 404, 'unknown_session')
  assert.equal(client.auth.session(), null)

  // and the next call simply signs in again
  tfaGone = false
  answer = account(NEXT_TOKEN)
  await client.core.list()
  assert.equal(api.last().headers.authorization, `Bearer ${NEXT_TOKEN}`)
})

test('tfa() outside a sign-in that awaits it is a usage error', async () => {
  const client = signingIn()
  await client.auth.login()
  await assert.rejects(() => client.auth.tfa('123456'), {
    name: 'TypeError',
    message: 'client.auth.tfa() needs a sign-in awaiting its second factor',
  })
})

// ─── Sign-out ─────────────────────────────────────────────────────────────────

test('logout() closes the session and the next call opens another one', async () => {
  const client = signingIn()
  await client.core.list()

  await client.auth.logout()
  assert.equal(client.auth.session(), null)
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)

  answer = account(NEXT_TOKEN)
  await client.core.list()
  assert.equal(api.last().headers.authorization, `Bearer ${NEXT_TOKEN}`)
  assert.deepEqual(paths(), [
    'POST /account/login',
    'GET /applications/core',
    'DELETE /account/login/logout',
    'POST /account/login',
    'GET /applications/core',
  ])
})

test('logout() keeps the session when no answer came at all', async () => {
  const client = signingIn()
  await client.auth.login()
  dropLogout = true

  await rejectsWith(() => client.auth.logout(), 0, 'network_error')
  // Nothing says the API forgot the session: the token is kept rather than stranding a live session
  assert.equal(client.auth.session().token, TOKEN)
})

test('logout() drops the token as soon as the API has answered, a refusal included', async () => {
  const client = signingIn()
  await client.auth.login()
  accepted = []                       // the API has already forgotten the session

  await rejectsWith(() => client.auth.logout(), 404, 'unknown_session')
  assert.equal(client.auth.session(), null)
})

test('logout() without a session does nothing', async () => {
  const client = signingIn()
  await client.auth.logout()
  assert.deepEqual(paths(), [])
})

// ─── Scope ────────────────────────────────────────────────────────────────────

test('useScope() moves the calls to another organization, the session staying the same', async () => {
  const client = signingIn()
  await client.core.list()
  client.useScope('other-org')
  await client.core.list()

  assert.equal(api.last().headers['bitgen-scope'], 'other-org')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
  assert.equal(client.transport.scope, 'other-org')
  assert.throws(() => client.useScope(''), { name: 'TypeError', message: 'BitgenConfig.scope must be a non-empty string' })
})

test('the token and the password are redacted from a body that echoes them', async () => {
  const client = signingIn()
  await client.auth.login()

  await assert.rejects(() => client.transport.post('/echo', { password: 'secret-password' }), (err) => {
    assert.ok(!err.code.includes(TOKEN), err.code)
    assert.ok(!err.code.includes('secret-password'), err.code)
    assert.ok(err.code.includes('[redacted]'))
    return true
  })
})

test('BitgenError of a sign-in is a BitgenError of the SDK', async () => {
  answer = { error: true, message: 'account_throttled', code: 429 }
  const client = signingIn()
  await assert.rejects(() => client.auth.login(), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 429)
    assert.equal(err.code, 'account_throttled')
    return true
  })
})

test('use() carries the token given and drops the sign-in awaiting its second factor', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn()
  await client.auth.login()

  const carried = client.auth.use(TOKEN)

  assert.equal(carried.isTfaRequired, false)
  accepted.push(TOKEN)
  await client.transport.get('/applications/core')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('use() forgets the user and the bounds of the session held', async () => {
  answer = account(TOKEN, 3600, true)
  const client = signingIn({ remember: true })
  await client.auth.login()

  const carried = client.auth.use(NEXT_TOKEN)

  assert.deepEqual(carried, {
    user: null, token: NEXT_TOKEN, startAt: null, endAt: null, rememberMe: false, isTfaRequired: false, organizations: null,
  })
})

test('use() refuses an empty token', () => {
  const client = signingIn()
  assert.throws(() => client.auth.use(''), { name: 'TypeError', message: 'token must be a non-empty string' })
})

test('use() refuses a token that could not travel in a header', () => {
  const client = signingIn()
  assert.throws(
    () => client.auth.use('tok\r\nInjected: yes'),
    { name: 'TypeError', message: 'token contains invalid characters (printable ASCII expected)' },
  )
})

// ─── Scope chosen after signing in ───────────────────────────────────────────

test('a key always names its organization, a session may go without one — never an empty one', () => {
  const where = { host: '127.0.0.1', port: api.port, isSsl: false }
  assert.throws(() => new Probe({ apiKey: 'k', ...where }), { name: 'TypeError', message: 'BitgenConfig.scope must be a non-empty string' })
  assert.doesNotThrow(() => new Probe({ login: 'user@example.com', password: 'p', ...where }))
  assert.doesNotThrow(() => new Probe({ token: TOKEN, ...where }))
  assert.throws(() => signingIn({ scope: '' }), { name: 'TypeError', message: 'BitgenConfig.scope must be a non-empty string' })
  assert.throws(() => signingIn({ scope: ' ' }), { name: 'TypeError', message: 'BitgenConfig.scope must be a non-empty string' })
})

test('without a scope: signing in answers the organizations, a call that needs one is refused before any request', async () => {
  const client = signingIn({ scope: undefined })

  // refused before the lazy sign-in: not even the sign-in leaves
  await assert.rejects(() => client.core.list(), NO_SCOPE)
  assert.deepEqual(paths(), [])

  const session = await client.auth.login()
  assert.deepEqual(session.organizations, ORGANIZATIONS)
  assert.deepEqual(paths(), ['POST /account/login'])
  assert.equal(api.seen[0].headers['bitgen-scope'], undefined)

  // signed in, still no organization chosen: refused, nothing sent — the same refusal where the scope is a path
  // segment or a field of the body
  await assert.rejects(() => client.core.list(), NO_SCOPE)
  await assert.rejects(() => client.apikeys.list(), NO_SCOPE)
  await assert.rejects(() => client.webhooks.subscribe('a-webhook-type'), NO_SCOPE)
  assert.deepEqual(paths(), ['POST /account/login'])

  // one organization the user works in: the application takes it
  client.useScope(session.organizations[0].uuid)
  await client.core.list()
  assert.equal(api.last().headers['bitgen-scope'], 'org-a')
  assert.equal(api.last().headers.authorization, `Bearer ${TOKEN}`)
})

test('without a scope: the second factor and the sign-out go through, the header left out', async () => {
  answer = { token: TFA_TOKEN, checker: 'tfa', isAuth: false }
  const client = signingIn({ scope: undefined })

  assert.equal((await client.auth.login()).organizations, null)
  const session = await client.auth.tfa('123456')
  assert.deepEqual(session.organizations, ORGANIZATIONS)
  await client.auth.logout()

  assert.deepEqual(paths(), ['POST /account/login', 'PATCH /account/login', 'DELETE /account/login/logout'])
  assert.ok(api.seen.every((request) => request.headers['bitgen-scope'] === undefined))
  assert.equal(client.auth.session(), null)
})

test('the organizations stay with the session: a second login(), session(), and a renewal brings the new ones', async () => {
  const client = signingIn()
  await client.auth.login()
  assert.deepEqual((await client.auth.login()).organizations, ORGANIZATIONS)
  assert.deepEqual(client.auth.session().organizations, ORGANIZATIONS)
  assert.deepEqual(paths(), ['POST /account/login'])

  // the session is refused: the SDK signs in again, and the answer of that sign-in is what it holds
  const only = [ORGANIZATIONS[0]]
  answer = account(NEXT_TOKEN, 3600, false, only)
  accepted = []
  await client.core.list()
  assert.deepEqual(client.auth.session().organizations, only)
})

test('a user who works nowhere: null from the API, or nothing at all, reads as no organization', async () => {
  const without = account(TOKEN)
  delete without.organizations
  for (const signIn of [account(TOKEN, 3600, false, null), without]) {
    answer = signIn
    const client = signingIn({ scope: undefined })
    assert.deepEqual((await client.auth.login()).organizations, [])
  }
})
