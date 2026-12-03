// Transport smoke tests against a mock API: config validation, headers, query, bodies, errors,
// timeout, network failures, redirects. Runs on the built ESM output — built by `pretest`.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { BitgenClient, BitgenError, Env } from '../../dist/esm/index.js'
import { startMockApi, clientFor, Probe, error, rejectsWith } from './mock-server.js'

/** The CommonJS build, loaded next to the ESM one (dual-package situation) */
const cjs = createRequire(import.meta.url)('../../dist/cjs/index.js')
const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

const hanging = []
const SECRET_AT_THE_CUT = 'a-long-api-key-cut-at-200'
const u = (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
const json = (text) => JSON.stringify(text).slice(1, -1)
/** How encoders write a text inside a JSON string: as JS does, slashes escaped, then non-ASCII, `<>'&"`, upper-case hex, twice */
const ENCODERS = {
  json,
  slashes: (text) => json(text).replace(/\//g, '\\/'),
  php: (text) => json(text).replace(/\//g, '\\/').replace(/[\u0080-\uffff]/g, u),
  symfony: (text) => json(text).replace(/\//g, '\\/').replace(/[\u0080-\uffff]/g, u).replace(/\\"/g, '\\u0022').replace(/[<>'&]/g, u),
  upper: (text) => json(text).replace(/[\u0080-\uffff]/g, (c) => u(c).toUpperCase().replace('\\U', '\\u')),
  twice: (text) => json(ENCODERS.php(text)),
  eight: (text) => Array.from({ length: 7 }).reduce((encoded) => json(encoded), ENCODERS.php(text)),
}
const KEY = Array.from({ length: 1000 }, (_, i) => 'Zq7Xw2Lp0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[(i * 7) % 62]).join('')
const LONG = KEY.repeat(5)
const PASTED = KEY.repeat(4).slice(0, 3900)
const QUOTED = `tok_Zq7Xw2Lp${'"'.repeat(700)}`
const encodedTimes = (text, times) => Array.from({ length: times }).reduce((encoded) => JSON.stringify(encoded), text)
/** Bodies at the edge of the window read for a code, and the secrets they echo */
const EDGES = {
  '/edge-cut': [' '.repeat(65536 + 12000 - 400) + KEY + ' tail', [KEY]],
  '/edge-cut-x': ' '.repeat(65536 + 12000 - 400) + 'x'.repeat(198) + KEY + ' tail',
  '/edge-pasted': KEY.repeat(100),
  '/edge-v4': JSON.stringify({ error: true, message: KEY.repeat(100) }),
  '/edge-short': ' '.repeat(65304) + encodedTimes('Hunter2!', 6),
  '/edge-seven': encodedTimes(QUOTED, 7),
  '/edge-seven-v4': JSON.stringify({ error: true, message: encodedTimes(QUOTED, 6) }),
  '/edge-long': ' '.repeat(70000) + LONG + ' tail',
  '/edge-accents': ' '.repeat(70000) + Array.from({ length: 6 }).reduce((encoded) => json(encoded), ENCODERS.php('é'.repeat(100))) + ' tail',
  '/edge-emoji': PASTED + '😀'.repeat(150) + 'b'.repeat(10000),
  '/edge-spaces': ' '.repeat(2_000_000) + '\\x',
  '/edge-same': 'a'.repeat(8_000_000),
  '/edge-beyond': `${'a'.repeat(2_000_000)} end`,
  '/edge-margin': `${'a'.repeat(262150)} Hunter2Hunter2 ${'x'.repeat(1000)}`,
}
/** An echo as long as a secret can be written: escaped 7 times, then once more with `"` as `"`, as Symfony does */
const hexQuot = (text) => [...text].map((char) => (char === '"' ? '\\u0022' : json(char))).join('')
const longestEcho = (secret, first) => hexQuot(Array.from({ length: 6 }).reduce((encoded) => json(encoded), first(secret)))
/** The echo starts one unit before the end of the part of the first window kept: it ends in the margin */
const STRADDLING = [
  ['abcdefghij' + '"'.repeat(16), json],
  ['ab' + 'é'.repeat(30) + '"', (text) => ENCODERS.php(text)],
].map(([secret, first]) => [secret, `${' '.repeat(3896)}${'x'.repeat(199)}${longestEcho(secret, first)}${'z'.repeat(20000)}`])
const PASSWORD = 'mot"de\\passe-é😀/42<\'&>fin'
const PEM = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC/+abcdEFGHijklMNOPqrstUVWXyz0123456789/+ABCD\nZm9vYmFyYmF6cXV4LyszNDU2Nzg5MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIz/+Q2Nzg5\n-----END PRIVATE KEY-----'
const ROUTES = {
  '/ok': [200, { count: 1, items: [{ iso: 'BTC' }] }],
  '/created': [201, { uuid: 'abc' }],
  '/empty-array': [200, []],
  '/err-json': error(416, 'requested_amount_error'),
  '/err-long': [400, { error: true, message: 'x'.repeat(500), code: 400 }],
  '/nocontent': (req, res) => { res.writeHead(204); res.end() },
  '/emptybody': (req, res) => { res.writeHead(200); res.end('') },
  '/err-text': (req, res) => { res.writeHead(500, { 'content-type': 'text/html' }); res.end(`<html>${'x'.repeat(500)}</html>`) },
  '/html-ok': (req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<html>${'y'.repeat(500)}</html>`) },
  '/err-empty': (req, res) => { res.writeHead(502); res.end() },
  '/redirect': (req, res) => { res.writeHead(302, { location: 'http://127.0.0.1:1/steal' }); res.end('moved') },
  '/hang': (req, res) => { hanging.push(res) },
  '/hang-body': (req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"count":'); hanging.push(res) },
  '/reset': (req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.write('{"count":'); res.destroy() },
  '/err-broken': (req, res) => {
    // the API can answer an error, then a second JSON and a page: the code of the first one is the one that counts
    res.writeHead(423, { 'content-type': 'application/json' })
    res.end('{"error":true,"message":"identity_not_renewable","code":423}{"error":true,"message":"EntityManager is closed"}<html>500</html>')
  },
  // pages that echo the secret of the request as an encoder writes it
  ...Object.fromEntries(Object.entries(ENCODERS).map(([name, encode]) => [`/err-echo-${name}`, (req, res, raw) => {
    res.writeHead(400, { 'content-type': 'text/html' })
    res.end(`refused ${encode(JSON.parse(raw).secret)} end`)
  }])),
  '/err-reason': (req, res) => { res.writeHead(502, 'Bad sk_live_0123456789abcdef'); res.end() },
  '/err-huge': (req, res) => { res.writeHead(502, { 'content-type': 'text/html' }); res.end('<p>C:\\Users\\x</p>'.repeat(250000)) },
  '/err-repeated': (req, res) => { res.writeHead(400); res.end(`${'Hunter2Hunter2'.repeat(6000)} end`) },
  '/err-lead': (req, res) => { res.writeHead(400); res.end(`${' '.repeat(70000)}Hunter2Hunter2 end`) },
  '/err-nbsp': (req, res) => { res.writeHead(400); res.end('\u00a0abc\u00a0') },
  '/nbsp-ok': (req, res) => { res.writeHead(200); res.end('\u00a0') },
  '/err-emoji': (req, res) => { res.writeHead(400); res.end('😀'.repeat(250)) },
  ...Object.fromEntries(Object.entries(EDGES).map(([path, body]) => [path, (req, res) => { res.writeHead(400); res.end(Array.isArray(body) ? body[0] : body) }])),
  ...Object.fromEntries(STRADDLING.map(([, body], index) => [`/edge-straddle-${index}`, (req, res) => { res.writeHead(400); res.end(body) }])),
  '/err-spaced-message': (req, res) => { res.writeHead(400); res.end(JSON.stringify({ error: true, message: `${' '.repeat(300)}x` })) },
  '/err-newline-message': (req, res) => { res.writeHead(400); res.end(JSON.stringify({ error: true, message: `${'\n'.repeat(30)}invalid_amount` })) },
  '/err-blank-secret': (req, res) => { res.writeHead(400); res.end(JSON.stringify({ error: true, message: `${'\t'.repeat(1100)}x` })) },
  '/err-huge-message': (req, res) => { res.writeHead(400); res.end(`{"error":true,"message":"${'a'.repeat(12_000_000)}"} trailing`) },
  '/err-camel': (req, res) => { res.writeHead(400); res.end('{"error":true,"message":"required_index_missing::oldPassword","code":400}<br/>Warning') },
  '/err-bom': (req, res) => { res.writeHead(416); res.end('\uFEFF{"error":true,"message":"invalid_amount","code":416}') },
  '/err-quoted': (req, res) => { res.writeHead(400); res.end('{"error":true,"message":"say \\"hi\\"","code":400}junk') },
  '/err-not-v4': (req, res) => { res.writeHead(400); res.end('{"message":"foo"}') },
  '/err-bad-escape': (req, res) => { res.writeHead(400); res.end('{"error":true,"message":"bad\\x","code":400}<br/>') },
  '/err-no-message': (req, res) => { res.writeHead(400); res.end('{"error":true,"message":"","code":400}') },
  '/err-raw': (req, res, raw) => { res.writeHead(400, { 'content-type': 'text/plain' }); res.end(`refused ${JSON.parse(raw).password}`) },
  '/err-cut': (req, res) => { res.writeHead(500, { 'content-type': 'text/plain' }); res.end(`${'x'.repeat(190)}${SECRET_AT_THE_CUT}`) },
}

let api
let http

before(async () => {
  api = await startMockApi(ROUTES)
  http = clientFor(api.port).http
})

after(() => {
  for (const res of hanging) res.destroy()
  api.stop()
})

// ─── Construction ─────────────────────────────────────────────────────────────

test('config validation fails fast, without echoing the values', () => {
  assert.throws(() => new BitgenClient({ scope: '', apiKey: 'k' }), { name: 'TypeError', message: 'BitgenConfig.scope must be a non-empty string' })
  assert.throws(() => new BitgenClient({ scope: 's', apiKey: '  ' }), { name: 'TypeError', message: 'BitgenConfig.apiKey must be a non-empty string' })
  assert.throws(() => new BitgenClient({ scope: 's' }), TypeError)
  assert.throws(() => new BitgenClient({ scope: 's', apiKey: 'SECRET-KEY', env: 'not-an-env' }), (err) => {
    assert.ok(err instanceof TypeError)
    assert.match(err.message, /env must be one of production, sandbox, staging, localhost/)
    assert.ok(!err.message.includes('SECRET-KEY'))
    assert.ok(!err.message.includes('not-an-env'), 'the value given is not echoed')
    return true
  })
  // userinfo (`me@attacker` would send the key elsewhere), query, fragment, bracketed IPv6 and stray characters are refused too
  for (const host of ['https://my-host', 'my-host:8080', 'my-host/api', '', 'me@attacker', 'my-host?x', 'my-host#x', '[::1]', 'a|b', 'my host']) {
    assert.throws(() => new BitgenClient({ scope: 's', apiKey: 'k', host }), { name: 'TypeError', message: /bare hostname/ })
  }
  for (const host of ['my-host', 'api_internal.corp.local', '10.0.0.7']) {
    assert.doesNotThrow(() => new BitgenClient({ scope: 's', apiKey: 'k', host }))
  }
  for (const apiKey of ['SECRET\nInjected: yes', 'SECRET\r', 'clé', 'k\x7f']) {
    assert.throws(() => new BitgenClient({ scope: 's', apiKey }), (err) => {
      assert.ok(err instanceof TypeError)
      assert.match(err.message, /apiKey contains invalid characters/)
      assert.ok(!err.message.includes('SECRET'))
      return true
    })
  }
  assert.throws(() => new BitgenClient({ scope: 'org\n', apiKey: 'k' }), { name: 'TypeError', message: /scope contains invalid characters/ })
  for (const port of [0, 70000, 8.5, '8080', NaN]) {
    assert.throws(() => new BitgenClient({ scope: 's', apiKey: 'k', env: Env.LOCALHOST, port }), { name: 'TypeError', message: /port must be an integer/ })
  }
  for (const timeout of [-1, '30', NaN, Infinity, 2_147_484, 2 ** 31]) {
    assert.throws(() => new BitgenClient({ scope: 's', apiKey: 'k', timeout }), { name: 'TypeError', message: /timeout must be a number of seconds between 0 \(no timeout\) and 2147483/ })
  }
})

test('missing global fetch (Node < 20) gives a clear error', () => {
  const saved = globalThis.fetch
  globalThis.fetch = undefined
  try {
    assert.throws(() => new BitgenClient({ scope: 's', apiKey: 'k' }), { message: /global fetch.*Node\.js 20/ })
  } finally {
    globalThis.fetch = saved
  }
})

test('two clients do not share state', () => {
  const a = new Probe({ scope: 'org-a', apiKey: 'key-a', env: Env.SANDBOX })
  const b = new Probe({ scope: 'org-b', apiKey: 'key-b', env: Env.STAGING })
  assert.notEqual(a.transport, b.transport)
  assert.equal(a.transport.headers['BITGEN-Scope'], 'org-a')
  assert.equal(b.transport.headers['BITGEN-Scope'], 'org-b')
  assert.notEqual(a.transport.baseUrl, b.transport.baseUrl)
})

test('base URL per environment and custom host', () => {
  const base = (config) => new Probe({ scope: 's', apiKey: 'k', ...config }).transport.baseUrl
  assert.equal(base({ env: Env.PRODUCTION }), 'https://api.bitgen.com')
  assert.equal(base({ env: Env.SANDBOX }), 'https://api.sandbox.bitgen.com')
  assert.equal(base({ env: Env.STAGING }), 'https://api.staging.btgn.dev')
  assert.equal(base({ env: Env.LOCALHOST }), 'http://localhost:3002')
  assert.equal(base({ env: Env.LOCALHOST, port: 4000 }), 'http://localhost:4000')
  assert.equal(base({}), 'https://api.bitgen.com')
  assert.equal(base({ host: 'my-container', port: 8080, isSsl: false }), 'http://my-container:8080')
  assert.equal(base({ host: 'my-container', port: 8443 }), 'https://my-container:8443')
})

// ─── Requests ─────────────────────────────────────────────────────────────────

test('GET sends the auth headers, the User-Agent, and skips undefined / null query entries', async () => {
  const result = await http.get('/ok', { offset: 0, limit: 10, user: undefined, none: null, flag: true })
  assert.deepEqual(result, { count: 1, items: [{ iso: 'BTC' }] })
  const { url, headers } = api.last()
  assert.equal(url, '/ok?offset=0&limit=10&flag=true')
  assert.equal(headers['bitgen-scope'], 'org-uuid')
  assert.equal(headers['api-key'], 'secret')
  assert.equal(headers['content-type'], 'application/json')
  assert.equal(headers['user-agent'], `bitgen-sdk-nodejs/${version}`)
})

test('POST sends the body as JSON and returns the 201 payload', async () => {
  const result = await http.post('/created', { amount: '0.5', asset: 'btc' })
  assert.deepEqual(result, { uuid: 'abc' })
  assert.equal(api.last().method, 'POST')
  assert.equal(api.last().body, '{"amount":"0.5","asset":"btc"}')
})

test('PUT / PATCH / DELETE without body', async () => {
  assert.deepEqual(await http.put('/empty-array'), [])
  assert.equal(api.last().method, 'PUT')
  assert.equal(api.last().body, '')
  await http.patch('/empty-array')
  assert.equal(api.last().method, 'PATCH')
  await http.delete('/empty-array')
  assert.equal(api.last().method, 'DELETE')
})

test('204 and empty body resolve to undefined', async () => {
  assert.equal(await http.get('/nocontent'), undefined)
  assert.equal(await http.get('/emptybody'), undefined)
})

// ─── Errors ───────────────────────────────────────────────────────────────────

test('JSON error body becomes a BitgenError with status and stable code', async () => {
  await rejectsWith(() => http.get('/err-json'), 416, 'requested_amount_error')
  await rejectsWith(() => http.get('/nope'), 404, 'unknown_route')
})

test('non-JSON error body: code is the raw text truncated to 200 characters', async () => {
  await assert.rejects(() => http.get('/err-text'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 500)
    assert.equal(err.code.length, 200)
    assert.ok(err.code.startsWith('<html>'))
    return true
  })
})

test('empty error body: code falls back to the HTTP status text', async () => {
  await rejectsWith(() => http.get('/err-empty'), 502, 'Bad Gateway')
})

test('redirects are not followed: a 3xx is a BitgenError and the key is not replayed', async () => {
  const before = api.seen.length
  await rejectsWith(() => http.get('/redirect'), 302, 'moved')
  assert.equal(api.seen.length, before + 1)
  assert.equal(api.last().url, '/redirect')
})

test('2xx body that is not JSON is a BitgenError too, never a raw SyntaxError', async () => {
  await assert.rejects(() => http.get('/html-ok'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 200)
    assert.equal(err.code.length, 200)
    assert.ok(err.code.startsWith('<html>'))
    return true
  })
})

test('code is capped at 200 characters even in a JSON error body', async () => {
  await assert.rejects(() => http.get('/err-long'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.code.length, 200)
    assert.equal(err.message.length, '[400] '.length + 200)
    return true
  })
})

test('timeout: a server that never answers → request_timeout, status 0, native cause', async () => {
  const { http: quick } = clientFor(api.port, { timeout: 0.1 })   // seconds
  await assert.rejects(() => quick.get('/hang'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 0)
    assert.equal(err.code, 'request_timeout')
    assert.equal(err.message, '[0] request_timeout')
    assert.ok(err.cause instanceof Error)
    return true
  })
})

test('timeout while reading the body → request_timeout too', async () => {
  const { http: quick } = clientFor(api.port, { timeout: 0.1 })
  await assert.rejects(() => quick.get('/hang-body'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 0)
    assert.equal(err.code, 'request_timeout')
    return true
  })
})

test('connection dropped while reading the body → network_error', async () => {
  await assert.rejects(() => http.get('/reset'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 0)
    assert.equal(err.code, 'network_error')
    assert.ok(err.cause instanceof Error)
    return true
  })
})

test('timeout: seconds in, integer milliseconds inside — 0 disables it, the default is 30 s', () => {
  assert.equal(clientFor(api.port).http.timeout, 30_000)
  assert.equal(clientFor(api.port, { timeout: 0 }).http.timeout, 0)
  assert.equal(clientFor(api.port, { timeout: 0.1 }).http.timeout, 100)
  assert.equal(clientFor(api.port, { timeout: 0.3 }).http.timeout, 300)       // not 300.00000000000006: AbortSignal.timeout wants an integer
  assert.equal(clientFor(api.port, { timeout: 0.0004 }).http.timeout, 1)      // a positive timeout never rounds down to "none"
  assert.equal(clientFor(api.port, { timeout: 2_147_483 }).http.timeout, 2_147_483_000)
})

test('network failure (closed port) → network_error, status 0, native cause', async () => {
  const { http: dead } = clientFor(1)
  await assert.rejects(() => dead.get('/ok'), (err) => {
    assert.ok(err instanceof BitgenError)
    assert.equal(err.status, 0)
    assert.equal(err.code, 'network_error')
    assert.ok(err.cause instanceof Error)
    assert.ok(!JSON.stringify(err).includes('cause'))
    return true
  })
})

test('the API key never appears in an error', async () => {
  await assert.rejects(() => http.get('/err-json'), (err) => {
    const dump = `${err.message} ${err.stack} ${JSON.stringify(err)}`
    assert.ok(!dump.includes('secret'))
    return true
  })
})

test('a body broken after a v4 error answers the code of that error', async () => {
  await rejectsWith(() => http.get('/err-broken'), 423, 'identity_not_renewable')
})

test('a secret echoed as sent is redacted whole', async () => {
  const password = "motdepaésse-hors-du-secret/42<'&>suite-du-secret"
  await rejectsWith(() => http.post('/err-raw', { password }, [password]), 400, 'refused [redacted]')
})

test('a secret is redacted before the raw text is cut, never half shown', async () => {
  const { http: keyed } = clientFor(api.port, { apiKey: SECRET_AT_THE_CUT })
  await rejectsWith(() => keyed.get('/err-cut'), 500, `${'x'.repeat(190)}[redacted]`)
})

test('a secret echoed escaped, whatever the encoder and however many times, is redacted whole', async () => {
  for (const [encoder, encode] of Object.entries(ENCODERS)) {
    for (const secret of [PEM, PASSWORD, 'a-secret-that-ends-escaped/é"']) {
      assert.notEqual(encode(secret), secret)
      await rejectsWith(() => http.post(`/err-echo-${encoder}`, { secret }, [secret]), 400, 'refused [redacted] end')
    }
  }
})

test('overlapping secrets, a secret that overlaps itself and a secret ending with spaces are redacted whole', async () => {
  await rejectsWith(() => http.post('/err-raw', { password: 'AAAAbbbbCCCCddddEEEE' }, ['AAAAbbbbCCCC', 'CCCCddddEEEE']), 400, 'refused [redacted]')
  await rejectsWith(() => http.post('/err-raw', { password: 'abcabcabcabcabcabc' }, ['abcabcabcabc']), 400, 'refused [redacted]')
  await rejectsWith(() => http.post('/err-raw', { password: 'x Tr0ub4dor&3   after' }, ['Tr0ub4dor&3  ']), 400, 'refused x [redacted] after')
})

test('redacting stays linear: a long run of backslashes, a long secret', async () => {
  const started = Date.now()
  await rejectsWith(() => http.post('/err-raw', { password: `Old${'\\'.repeat(40000)}` }, ['Old\\"Passw0rd!', '\\\\abcdefgh']), 400, `refused Old${'\\'.repeat(40000)}`.slice(0, 200))
  const secret = `${'é/'.repeat(3000)}${'a'.repeat(200000)}`
  await rejectsWith(() => http.post('/err-raw', { password: `x${secret}` }, [secret]), 400, 'refused x[redacted]')
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`)
})

test('a secret at the edge of the window read is redacted whole — cut, pasted, in a v4 message, escaped 6 and 7 times', async () => {
  const secrets = [KEY, QUOTED, 'Hunter2!']
  await rejectsWith(() => http.post('/edge-cut', {}, secrets), 400, '[redacted] tail')
  await rejectsWith(() => http.post('/edge-cut-x', {}, secrets), 400, `${'x'.repeat(198)}[redacted] tail`.slice(0, 200))
  await rejectsWith(() => http.post('/edge-pasted', {}, secrets), 400, '[redacted]')
  await rejectsWith(() => http.post('/edge-v4', {}, secrets), 400, '[redacted]')
  await rejectsWith(() => http.post('/edge-long', {}, [LONG]), 400, '[redacted] tail')
  await rejectsWith(() => http.post('/edge-emoji', {}, [PASTED]), 400, `[redacted]${'😀'.repeat(150)}${'b'.repeat(40)}`)
  await assert.rejects(() => http.post('/edge-accents', {}, ['é'.repeat(100)]), (err) => {
    assert.ok(err.code.includes('[redacted]') && !err.code.includes('u00e9'), err.code)
    return true
  })
  for (const path of ['/edge-short', '/edge-seven', '/edge-seven-v4']) {
    await assert.rejects(() => http.post(path, {}, secrets), (err) => {
      assert.ok(err.code.includes('[redacted]') && !err.code.includes('Hunter2!') && !err.code.includes('tok_Zq7Xw2Lp'), `${path}: ${err.code}`)
      return true
    })
  }
})

test('an echo that starts just before the margin of the window and ends in it is redacted whole', async () => {
  for (const [index, [secret]] of STRADDLING.entries()) {
    await rejectsWith(() => http.post(`/edge-straddle-${index}`, {}, [secret]), 400, `${'x'.repeat(199)}[`)
  }
})

test('a broken v4 error with a message of millions of characters is read without overflowing', async () => {
  await rejectsWith(() => http.get('/err-huge-message'), 400, 'a'.repeat(200))
  // the code of a v4 error is not trimmed: its spaces stay, as the API wrote them
  await rejectsWith(() => http.get('/err-spaced-message'), 400, ' '.repeat(200))
  // a secret made of blanks only, in the blanks that lead
  await rejectsWith(() => http.post('/err-blank-secret', {}, ['\t'.repeat(8)]), 400, '[redacted]x')
  await rejectsWith(() => http.get('/err-newline-message'), 400, `${'\n'.repeat(30)}invalid_amount`)
})

test('a body of megabytes is read for its code in a bounded window, quickly', async () => {
  const started = Date.now()
  await rejectsWith(() => http.post('/edge-spaces', {}, ['Hunter2Hunter2']), 400, '\\x')
  await rejectsWith(() => http.post('/edge-same', {}, ['aaaaaaaa']), 400, '[redacted]')
  // what lies past the widest window is not read: the code is what was read, redacted
  await rejectsWith(() => http.post('/edge-beyond', {}, ['aaaaaaaa']), 400, '[redacted]')
  await rejectsWith(() => http.post('/edge-margin', {}, ['aaaaaaaa', 'Hunter2Hunter2', 'z'.repeat(100)]), 400, '[redacted]')
  assert.ok(Date.now() - started < 3000, `${Date.now() - started} ms`)
})

test('the reason phrase of a status is redacted too', async () => {
  const { http: keyed } = clientFor(api.port, { apiKey: 'sk_live_0123456789abcdef' })
  await rejectsWith(() => keyed.get('/err-reason'), 502, 'Bad [redacted]')
})

test('a page of several megabytes full of backslashes is read in its head only, quickly', async () => {
  const started = Date.now()
  await rejectsWith(() => http.post('/err-huge', {}, ['C:\\Users\\secret']), 502, '<p>C:\\Users\\x</p>'.repeat(20).slice(0, 200))
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`)
})

test('a body that the redaction shortens is read further, never cut inside a secret', async () => {
  await rejectsWith(() => http.post('/err-repeated', {}, ['Hunter2Hunter2']), 400, '[redacted] end')
  await rejectsWith(() => http.post('/err-lead', {}, ['Hunter2Hunter2']), 400, '[redacted] end')
})

test('only the spaces of JSON are trimmed — as in the PHP and Python SDKs', async () => {
  await rejectsWith(() => http.get('/err-nbsp'), 400, '\u00a0abc\u00a0')
  await rejectsWith(() => http.get('/nbsp-ok'), 200, '\u00a0')
})

test('a code is cut at 200 characters, not inside a pair of UTF-16 units', async () => {
  await rejectsWith(() => http.get('/err-emoji'), 400, '😀'.repeat(200))
})

test('a secret shorter than 8 characters — counted as characters, not as UTF-16 units — is left alone', async () => {
  await rejectsWith(() => http.post('/err-raw', { password: '😀😀😀😀' }, ['😀😀😀😀']), 400, 'refused 😀😀😀😀')
})

test('a secret that holds another one is redacted whole', async () => {
  const { http: keyed } = clientFor(api.port, { apiKey: 'Hunter2Hunter2' })
  await rejectsWith(() => keyed.post('/err-raw', { password: 'Hunter2Hunter2-Secret-Suffix' }, ['Hunter2Hunter2-Secret-Suffix']), 400, 'refused [redacted]')
})

test('the code of a v4 error is read whatever its letters, behind a byte order mark; anything else stays raw text', async () => {
  await rejectsWith(() => http.get('/err-camel'), 400, 'required_index_missing::oldPassword')
  await rejectsWith(() => http.get('/err-bom'), 416, 'invalid_amount')
  await rejectsWith(() => http.get('/err-not-v4'), 400, '{"message":"foo"}')
  await rejectsWith(() => http.get('/err-quoted'), 400, 'say "hi"')
  await rejectsWith(() => http.get('/err-bad-escape'), 400, '{"error":true,"message":"bad\\x","code":400}<br/>')
  await rejectsWith(() => http.get('/err-no-message'), 400, '{"error":true,"message":"","code":400}')
})

test('BitgenError serializes with JSON.stringify', () => {
  const err = new BitgenError(416, { error: true, message: 'requested_amount_error', code: 416 })
  assert.deepEqual(JSON.parse(JSON.stringify(err)), { name: 'BitgenError', message: '[416] requested_amount_error', status: 416, code: 'requested_amount_error' })
})

test('instanceof works across the ESM and CommonJS builds', () => {
  assert.notEqual(cjs.BitgenError, BitgenError)
  const fromCjs = new cjs.BitgenError(400, { error: true, message: 'invalid_amount', code: 400 })
  const fromEsm = new BitgenError(400, { error: true, message: 'invalid_amount', code: 400 })
  assert.ok(fromEsm instanceof BitgenError)
  assert.ok(fromEsm instanceof Error)
  assert.ok(fromCjs instanceof BitgenError)
  assert.ok(fromEsm instanceof cjs.BitgenError)
  assert.ok(!(new Error('x') instanceof BitgenError))
  assert.ok(!({ name: 'BitgenError', status: 400, code: 'x' } instanceof BitgenError))
})
