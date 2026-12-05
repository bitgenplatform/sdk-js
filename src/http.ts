import { ApiKeyCredentials, SessionCredentials, type AuthTransport, type Credentials } from './auth.js'
import { Env } from './constants.js'
import { BitgenError, MAX_CODE_LENGTH } from './error.js'
import type { BitgenConfig, BitgenErrorBody } from './types/index.js'
import { requireText } from './utils.js'
import { VERSION } from './version.js'

const LOCALHOST_PORT = 3002

/** Shortest secret that is redacted from an error — a real credential is far longer, a shorter one is a placeholder */
const MIN_REDACTED = 8

/** Default request timeout, in seconds (`BitgenConfig.timeout`) */
const DEFAULT_TIMEOUT = 30
/** Largest timeout, in seconds: `setTimeout` — hence `AbortSignal.timeout` — accepts at most 2^31 − 1 ms */
const MAX_TIMEOUT = 2_147_483

/** A call of a session client made before an organization was chosen */
const NO_SCOPE = 'This call needs a scope: call client.useScope() with one of the organizations of the session, or give scope in the configuration'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** Query string entries — `undefined` and `null` are skipped */
export type Query = Record<string, string | number | boolean | null | undefined>

interface RequestOptions {
  method?: HttpMethod
  body?: unknown
  query?: Query | undefined
  /** Values this call carries that must never appear in an error — a password given as an argument */
  secrets?: string[] | undefined
  /** The call goes without a scope too — the API reads none for it (`client.account.get()`) */
  unscoped?: boolean
}

export class HttpClient implements AuthTransport {
  /** Organization uuid the requests carry — `null` until a session client is given one */
  private chosenScope: string | null
  private readonly baseUrl: string
  private headers: Record<string, string>
  /** Request timeout in milliseconds (`BitgenConfig.timeout` × 1000), `0` = none */
  private readonly timeout: number
  /** What authenticates every request: a key, or a session of a user */
  private readonly credentials: Credentials

  constructor(config: BitgenConfig) {
    if (typeof fetch !== 'function') {
      throw new Error('@bitgen/sdk needs a global fetch: use Node.js 20 or later')
    }
    // A key always names its organization; a session may choose it after signing in
    if (config.scope !== undefined || config.apiKey !== undefined) {
      requireHeaderValue(config.scope, 'scope')
    }

    this.chosenScope = config.scope ?? null
    this.credentials = resolveCredentials(config, this)
    this.baseUrl = resolveBaseUrl(config)
    this.timeout = resolveTimeout(config.timeout)
    this.headers = {
      'Content-Type': 'application/json',
      'User-Agent': `bitgen-sdk-nodejs/${VERSION}`,
      ...(config.scope === undefined ? {} : { 'BITGEN-Scope': config.scope }),
    }
  }

  /**
   * Organization uuid the requests carry — resources use it where the API expects the organization. Read without
   * one, it refuses the call before any request.
   */
  get scope(): string {
    if (this.chosenScope === null) {
      throw new TypeError(NO_SCOPE)
    }
    return this.chosenScope
  }

  /** Work in another organization from now on, the credentials staying as they are */
  useScope(scope: string): void {
    requireHeaderValue(scope, 'scope')
    this.chosenScope = scope
    this.headers = { ...this.headers, 'BITGEN-Scope': scope }
  }

  /**
   * The credentials of the session, when the client was configured for one.
   *
   * @internal
   */
  session(): SessionCredentials {
    if (!(this.credentials instanceof SessionCredentials)) {
      throw new TypeError('client.auth needs login and password, or token, in the configuration')
    }
    return this.credentials
  }

  /**
   * Whether the client signs in a person, rather than calling with an API key
   *
   * @internal
   */
  hasSession(): boolean {
    return this.credentials instanceof SessionCredentials
  }

  /**
   * Refuses, before any request, a call only a signed-in user may make: the API would answer
   * `400 missing_account_id` or refuse the whole call.
   *
   * @internal
   */
  requireSession(call: string): void {
    if (!(this.credentials instanceof SessionCredentials)) {
      throw new TypeError(`${call} needs a session: give login and password, or a token, in the configuration`)
    }
  }

  /** Authenticates the request, and sends it once more when the API refused the session it carried */
  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    // Refused before the session is opened: no request at all leaves without the organization the call needs
    if (options.unscoped !== true && this.chosenScope === null) {
      throw new TypeError(NO_SCOPE)
    }
    const auth = await this.credentials.headers()
    try {
      return await this.send<T>(path, options, auth)
    } catch (error) {
      if (!(error instanceof BitgenError) || error.status !== 401 || !(await this.credentials.renew(auth))) {
        throw error
      }
      return await this.send<T>(path, options, await this.credentials.headers())
    }
  }

  /**
   * One request on the wire, with the headers given: nothing is added to authenticate it, nothing is sent again.
   *
   * @internal
   */
  async send<T>(path: string, options: RequestOptions = {}, auth: Record<string, string> = {}): Promise<T> {
    const { method = 'GET', body, query, secrets = [] } = options

    // Build URL with optional query params — undefined and null entries are skipped
    const url = new URL(path, this.baseUrl)
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value))
        }
      }
    }

    // Redirects are never followed: the API does not redirect, and following one would replay the key to another host
    const init: RequestInit = { method, headers: { ...this.headers, ...auth }, redirect: 'manual' }
    if (body !== undefined) {
      init.body = JSON.stringify(body)
    }
    const signal = this.timeout > 0 ? AbortSignal.timeout(this.timeout) : undefined
    if (signal) {
      init.signal = signal
    }

    let response: Response
    let text: string
    try {
      response = await fetch(url, init)
      text = response.status === 204 ? '' : await response.text()
    } catch (cause) {
      // No HTTP response at all: our own timeout fired, or the network failed (DNS, refused, TLS…)
      const code = signal?.aborted ? 'request_timeout' : 'network_error'
      throw new BitgenError(0, { error: true, message: code, code: 0 }, { cause })
    }

    // v4 sends the real HTTP status: anything outside 2xx is an error
    if (!response.ok) {
      throw new BitgenError(response.status, parseErrorBody(text, response.status, this.redactor(secrets)) ?? rawBody(text, response, this.redactor(secrets)))
    }

    // 204 No Content or empty body — nothing to parse
    if (SPACES_ONLY.test(text)) {
      return undefined as unknown as T
    }

    try {
      return JSON.parse(text) as T
    } catch {
      // A 2xx that is not JSON (proxy page…): reported like a non-JSON error, never rethrown raw
      throw new BitgenError(response.status, rawBody(text, response, this.redactor(secrets)))
    }
  }

  /**
   * A raw body that echoes the request (a debugging proxy page…) must not put a credential in the error. A secret
   * shorter than a credential can be (a placeholder of a test) is left alone: replacing its every occurrence would
   * garble the codes of the API (`unknown_asset` with the key `k`).
   */
  private redactor(secrets: string[]): (text: string) => string {
    const kept = [...this.credentials.secrets(), ...secrets].filter((secret) => [...secret].length >= MIN_REDACTED)
    return (text) => redactHead(text, kept)
  }

  get<T>(path: string, query?: Query): Promise<T> {
    return this.request<T>(path, { method: 'GET', query })
  }

  post<T>(path: string, body?: unknown, secrets?: string[]): Promise<T> {
    return this.request<T>(path, { method: 'POST', body, secrets })
  }

  put<T>(path: string, body?: unknown, secrets?: string[]): Promise<T> {
    return this.request<T>(path, { method: 'PUT', body, secrets })
  }

  patch<T>(path: string, body?: unknown, secrets?: string[]): Promise<T> {
    return this.request<T>(path, { method: 'PATCH', body, secrets })
  }

  delete<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: 'DELETE', body })
  }
}

/**
 * The credentials of the configuration: exactly one way among a key, a login with its password, and a token of a
 * session already open. The values are checked here, before any request, and never echoed in a message.
 */
function resolveCredentials(config: BitgenConfig, transport: AuthTransport): Credentials {
  const ways = [config.apiKey !== undefined, config.login !== undefined || config.password !== undefined, config.token !== undefined]
  if (ways.filter(Boolean).length !== 1) {
    throw new TypeError('BitgenConfig needs exactly one of apiKey, login with password, and token')
  }
  if (config.apiKey !== undefined) {
    requireHeaderValue(config.apiKey, 'apiKey')
    return new ApiKeyCredentials(config.apiKey)
  }
  if (config.token !== undefined) {
    requireHeaderValue(config.token, 'token')
    return new SessionCredentials(transport, config)
  }
  // login and password travel in a body, not in a header: any non-empty string goes
  requireText(config.login, 'BitgenConfig.login')
  requireText(config.password, 'BitgenConfig.password')
  return new SessionCredentials(transport, config)
}

/** Fails fast on a missing, empty or non-printable-ASCII header value — never echoes the value itself */
function requireHeaderValue(value: unknown, name: string): void {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`BitgenConfig.${name} must be a non-empty string`)
  }
  if (!/^[\x20-\x7E]+$/.test(value)) {
    throw new TypeError(`BitgenConfig.${name} contains invalid characters (printable ASCII expected)`)
  }
}

/** Seconds from the config → integer milliseconds for `AbortSignal.timeout` (`0` = no timeout, any positive value ≥ 1 ms) */
function resolveTimeout(value: number | undefined): number {
  const seconds = value === undefined ? DEFAULT_TIMEOUT : value
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || seconds > MAX_TIMEOUT) {
    throw new TypeError(`BitgenConfig.timeout must be a number of seconds between 0 (no timeout) and ${MAX_TIMEOUT}`)
  }
  return seconds === 0 ? 0 : Math.max(1, Math.round(seconds * 1000))
}

function resolveBaseUrl(config: BitgenConfig): string {
  if (config.port !== undefined && (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535)) {
    throw new TypeError('BitgenConfig.port must be an integer between 1 and 65535')
  }
  const base = resolveBase(config)
  try {
    new URL(base)
  } catch {
    throw new TypeError('BitgenConfig.host and port do not form a valid URL')
  }
  return base
}

function resolveBase(config: BitgenConfig): string {
  // Custom host (e.g. Docker container): bare hostname, scheme and port come from isSsl / port
  if (config.host !== undefined) {
    // Letters, digits, dots, hyphens (and underscores of internal DNS names): a scheme, a port, a path, userinfo (`me@attacker`) or a bracketed IPv6 are refused
    if (typeof config.host !== 'string' || !/^[A-Za-z0-9._-]+$/.test(config.host)) {
      throw new TypeError('BitgenConfig.host must be a bare hostname (no scheme, port or path): use port and isSsl')
    }
    const port = config.port ?? 80
    const scheme = config.isSsl !== false ? 'https' : 'http'
    return `${scheme}://${config.host}:${port}`
  }

  const env = config.env ?? Env.PRODUCTION
  switch (env) {
    case Env.PRODUCTION: return 'https://api.bitgen.com'
    case Env.SANDBOX: return 'https://api.sandbox.bitgen.com'
    case Env.STAGING: return 'https://api.staging.btgn.dev'
    case Env.LOCALHOST: return `http://localhost:${config.port ?? LOCALHOST_PORT}`
    default:
      // The value given is not echoed: a config mix-up must not leak into logs
      throw new TypeError(`BitgenConfig.env must be one of ${Object.values(Env).join(', ')} (see Env)`)
  }
}

/** What a JSON escape `\x` stands for */
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', "'": "'", b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' }

/** A text and, for each of its UTF-16 units, the span of the body it was read from — `null` for the body as is */
interface View { text: string, from: number[] | null, to: number[] | null }

/**
 * The spans of every occurrence of a secret — as sent, or escaped by JSON encoders once or more (`\"`, `\/`, `\n`,
 * `\uXXXX`…): the text is read as is, then unescaped level by level, each unit keeping the span it comes from, and
 * every occurrence of every secret is found, overlapping ones included
 */
function spansOf(text: string, secrets: string[]): Array<[number, number]> {
  const spans: Array<[number, number]> = []
  let view: View = { text, from: null, to: null }
  for (let level = 0; level <= MAX_ESCAPE_LEVELS; level++) {
    const { from, to } = view
    for (const secret of secrets) {
      // found in order: an occurrence that overlaps the one before extends it
      let run: [number, number] | null = null
      for (let at = view.text.indexOf(secret); at !== -1; at = view.text.indexOf(secret, at + 1)) {
        const last = at + secret.length - 1
        const span: [number, number] = [from === null ? at : from[at] ?? 0, to === null ? last + 1 : to[last] ?? 0]
        if (run !== null && span[0] <= run[1]) {
          run[1] = span[1]
        } else {
          run = span
          spans.push(run)
        }
      }
    }
    if (!view.text.includes('\\')) {
      break
    }
    view = unescaped(view)
  }
  return spans
}

/** The first window read for a code — widened, by doubling, until the code comes out of it whole */
const HEAD = 4096

/** The widest window read for a code: past it, what was read — redacted — is the code, shorter */
const MAX_WINDOW = 262144

/** The spaces a code is trimmed of, as the three SDKs trim them */
const SPACES_ONLY = /^[ \t\n\r]*$/

/**
 * The longest a secret can be written, escaped as many times as is read, UTF-16 unit by unit: `\"` doubles its
 * backslashes at each level — and the last level may write the quote `\u0022` —, `\uXXXX` adds one at each level, a
 * pair of them beyond the basic plane
 */
function escapedLength(secret: string): number {
  let length = 0
  for (const unit of secret.split('')) {
    const plain = /^[ -~]$/.test(unit) && !`"\\/'<>&`.includes(unit)
    length += plain ? 1 : `"\\/`.includes(unit) ? 2 ** MAX_ESCAPE_LEVELS + 4 : 2 ** (MAX_ESCAPE_LEVELS - 1) + 5
  }
  return length
}

/**
 * The head of a text redacted, as long as the code needs. A window of the text is redacted, and only what lies a
 * margin before its end is kept — the longest a secret can be written —: an occurrence that starts there ends inside
 * the window, and is found whole. The window doubles until 200 characters come out after the spaces that lead; at its
 * widest, what was kept is the code
 */
function redactHead(text: string, secrets: string[]): string {
  const margin = Math.max(0, ...secrets.map(escapedLength))
  const lead = text.length - text.replace(/^[ \t\n\r]+/, '').length
  // a secret made of blanks only can lie in the blanks that lead: the window then starts with them
  const start = secrets.some((secret) => /^[ \t\n\r]+$/.test(secret)) ? 0 : Math.max(0, lead - margin)
  for (let size = HEAD; ; size *= 2) {
    const window = text.slice(start, start + size + margin)
    const whole = start + size + margin >= text.length
    const kept = whole ? window.length : Math.max(0, window.length - margin)
    const read = replaced(window.slice(0, kept), spansOf(window, secrets).filter(([from]) => from < kept))
    if (whole || size >= MAX_WINDOW || Array.from(read).length - (lead - start) >= MAX_CODE_LENGTH) {
      // the spaces before the window, as written: no more than a code can show
      return text.slice(start - Math.min(start, MAX_CODE_LENGTH), start) + read
    }
  }
}

/** The deepest JSON encoding read: a request echoed inside a JSON text echoed in turn… */
const MAX_ESCAPE_LEVELS = 8

/** The text with one level of JSON escapes read */
function unescaped(view: View): View {
  const { text, from, to } = view
  const next = { text: '', from: [] as number[], to: [] as number[] }
  for (let i = 0; i < text.length;) {
    let length = 1
    let value = text.charAt(i)
    const hex = text.slice(i + 2, i + 6)
    if (value === '\\' && text.charAt(i + 1) === 'u' && /^[0-9a-fA-F]{4}$/.test(hex)) {
      value = String.fromCharCode(parseInt(hex, 16))
      length = 6
    } else if (value === '\\' && ESCAPES[text.charAt(i + 1)] !== undefined) {
      value = ESCAPES[text.charAt(i + 1)] ?? value
      length = 2
    }
    next.text += value
    next.from.push(from === null ? i : from[i] ?? 0)
    next.to.push(to === null ? i + length : to[i + length - 1] ?? 0)
    i += length
  }
  return next
}

/** The text with the union of the spans replaced by `[redacted]` */
function replaced(text: string, spans: Array<[number, number]>): string {
  const merged: Array<[number, number]> = []
  for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
    const last = merged[merged.length - 1]
    if (last !== undefined && start <= last[1]) {
      last[1] = Math.max(last[1], end)
    } else {
      merged.push([start, end])
    }
  }
  let result = ''
  let cursor = 0
  for (const [start, end] of merged) {
    result += `${text.slice(cursor, start)}[redacted]`
    cursor = end
  }
  return result + text.slice(cursor)
}

/** Error body built from a non-JSON response: the raw text, redacted then truncated, stands for the code */
function rawBody(text: string, response: Response, redact: (text: string) => string): BitgenErrorBody {
  const trimmed = redact(text).replace(/^[ \t\n\r]+|[ \t\n\r]+$/g, '')
  const message = Array.from(trimmed).slice(0, MAX_CODE_LENGTH).join('') || redact(response.statusText) || String(response.status)
  return { error: true, message, code: response.status }
}

/** The error a broken body starts with, or null: its `message`, a JSON string read to its closing quote */
function errorHead(text: string): unknown {
  const head = ERROR_HEAD.exec(text)
  if (head === null) {
    return null
  }
  const from = head[0].length - 1
  let at = from + 1
  while (at < text.length && text.charAt(at) !== '"') {
    at += text.charAt(at) === '\\' ? 2 : 1
  }
  try {
    return at < text.length ? { error: true, message: JSON.parse(text.slice(from, at + 1)) as unknown } : null
  } catch {
    return null
  }
}

/** The start of a v4 error the API can follow with more — a second JSON, a page: its `message` is the code that counts */
const ERROR_HEAD = /^[ \t\n\r]*\{[ \t\n\r]*"error"[ \t\n\r]*:[ \t\n\r]*true[ \t\n\r]*,[ \t\n\r]*"message"[ \t\n\r]*:[ \t\n\r]*"/

/**
 * The code of a v4 error payload `{ error: true, message, code }` — or of one the API followed with more —; null
 * when the body is not one, or carries an empty `message`. `fetch` drops a byte order mark
 */
function parseErrorBody(text: string, status: number, redact: (text: string) => string): BitgenErrorBody | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    data = errorHead(text)
  }
  if (typeof data !== 'object' || data === null) {
    return null
  }
  const { error, message } = data as { error?: unknown, message?: unknown }
  if (error !== true || typeof message !== 'string' || message === '') {
    return null
  }
  return { error: true, message: redact(message), code: status }
}
