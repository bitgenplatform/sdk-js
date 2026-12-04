# Sign in

Two kinds of credentials reach the API. An **API key** belongs to an organization and carries the rights an administrator gave it: it is what a server-to-server integration uses, and it needs no sign-in ([Configuration](../configuration.md#credentials)). The **login and password of a user** open a session instead, and the calls then carry the rights of that user — what an interface of your own needs, where each person acts under their own account.

`client.auth` is that session: the SDK opens it on `login()` — or on the first call, once an organization is chosen —, carries its token on every request, opens another one when it has run out, and closes it on `logout()`. A client built on an API key has no session, and every method here throws a `TypeError`.

```ts
import { BitgenClient } from '@bitgen/sdk'

const client = new BitgenClient({
  login: 'user@example.com',
  password: 'THEIR_PASSWORD',
})

const { organizations } = await client.auth.login()   // signs in: the organizations of the user come with it
const [organization] = organizations ?? []
if (organization) {
  client.useScope(organization.uuid)                   // the organization the calls are made in
}
const customers = await client.customer.list({ limit: 10 })
```

Examples use `client`, a `BitgenClient` configured with a login and a password, and no organization chosen yet ([Configuration](../configuration.md#session)).

![Signing in with the SDK: the session opened, the second factor, the organization chosen, the token carried, the session renewed and closed](../media/sign-in.svg)

## Methods

| Method | What it does | Returns |
|---|---|---|
| `login()` | Opens the session now, instead of waiting for the first call | `AuthSession` |
| `tfa(code)` | Completes a sign-in the second factor held back | `AuthSession` |
| `logout()` | Closes the session | `void` |
| `session()` | The session the SDK holds, without any request | `AuthSession \| null` |

TypeScript type of this resource, exported by the package: `AuthSession`.

A session lasts **one hour**, or **one week** when the client was configured with `remember: true`. It is not extended by the calls made with it: when it runs out, the SDK signs in again on its own, with the login and password it was given. Nothing of that is stored on disk — a session lives in the client, and a new client signs in again.

One client holds one session. An interface that serves many people keeps one client per person — or, better, signs in once and keeps the `token` of `client.auth.session()` with the rest of its own state, then builds a client from that `token` on the following requests ([Session already open](../configuration.md#session-already-open)): a sign-in costs the API a password check, carrying a token costs it nothing, and the password then lives only for as long as the sign-in instead of staying in a client.

The calls made with a session are not in the logs of an API key ([API keys](apikeys.md)): the key is what those logs follow.

Most of the other pages describe what an API key can do — [Your account](account.md), [Organizations](organization.md), [Collaborators](collaborator.md), [Invitations](invitation.md), [Search](search.md) and [Extensions](extension.md) being the ones a session is for, with the review of the documents of an [Identity](identity.md) file. The same resources answer with a session, judged on the rights the user holds: a call a key is allowed may be refused with `403 forbidden_permission`, and a user who holds more — a compliance officer, an owner — may be allowed more. The routes, the parameters and the shape of the answers do not change.

A session belongs to the user, not to an organization: one client serves every organization they collaborate in, `client.useScope()` saying which one the following calls are made in. Signing in answers those organizations, and the application chooses: the only one, or the one the person picks among several. The invitations awaiting an answer are among them, with a `collaboration.state` of `WAIT`: leave them aside, or show them apart.

```ts
const { organizations } = await client.auth.login()
const [only, ...others] = (organizations ?? []).filter((organization) => organization.collaboration.state !== 'WAIT')

if (only && others.length === 0) {
  client.useScope(only.uuid)   // one organization: taken by default
}
// several: the application shows them, and client.useScope() takes the one the person picks
```

Until an organization is chosen, a call that works in one rejects with a `TypeError` before any request is sent, the sign-in included ([Scope](../configuration.md#scope)); this resource, `client.account.get()` and the public calls of [Your account](account.md) go without. What that scope bounds is the customer a call aims at — their EUR account, their wallets, their account — which must belong to it (`403 forbidden_role`, or `404 unknown_user` on the account routes). Listing the customers answers what is attached to the user: the customers of every organization they collaborate in.

## Login

```
client.auth.login(): Promise<AuthSession>
```

Takes nothing: the credentials are those of the configuration. It is how the organizations of the user are read before one is chosen; once a scope is given, calling it is optional — the first call of any resource opens the session too — and it is the way to check a password, or to know who is signing in, before anything else is done.

```ts
const session = await client.auth.login()

console.log(session.user)            // 'USER_UUID'
console.log(session.endAt)           // epoch seconds: an hour later, or a week with `remember`
console.log(session.isTfaRequired)   // false
console.log(session.organizations)   // the organizations of the user, to choose from
```

Called while a session is already open, it answers that session without signing in again — and with a `token` given in the configuration, where there is nothing to open, it answers that session too. Returns an `AuthSession`:

| Field | Description |
|---|---|
| `user` | uuid of the user the session belongs to — `null` while a second factor is awaited, and with a `token` given in the configuration |
| `token` | The token of the session, sent on every call. Keep it to hand it back later as `token` ([Session already open](../configuration.md#session-already-open)) |
| `startAt` | Epoch seconds — when the session was opened |
| `endAt` | Epoch seconds — when it runs out: an hour after `startAt`, a week with `remember` |
| `rememberMe` | Whether the session was opened for a week — `false` while a second factor is awaited |
| `isTfaRequired` | `true` when the account carries a second factor and `tfa()` has not been called yet |
| `organizations` | The organizations of the user, as `client.account.get()` describes them ([Your account](account.md#get)) — the invitations awaiting an answer included, `[]` when they work in none. `null` when the SDK holds no sign-in answer: while a second factor is awaited — `tfa()` answers them —, and with a `token` given in the configuration or to `use()`, where `client.account.get()` reads them |

A wrong login or password answers `401 login_failed` — the same code for both, and for an account that cannot sign in. Three refusals in a row lock the account for a while: `429 account_throttled`, which a correct password does not trigger.

## Tfa

```
client.auth.tfa(code: string): Promise<AuthSession>
```

`code` is the six digits of the authenticator of the user, as a string.

When the account carries a second factor, `login()` answers a session with `isTfaRequired: true` and a `token` that authenticates nothing: until the code is given, every call rejects with `tfa_required` ([Errors](#errors)). `tfa()` sends the code and answers the session that follows, which carries the rights of the user.

```ts
const pending = await client.auth.login()

if (pending.isTfaRequired) {
  const session = await client.auth.tfa('123456')   // the code of their authenticator
  console.log(session.isTfaRequired)                // false — the calls go through from here
}
```

A code that does not match answers `417 unvalid_tfa`: the sign-in stays where it was and another code can be given. A `404 unknown_session` says the API no longer holds that sign-in — already completed, or its token expired — and the SDK drops it, so the next call signs in afresh. The window accepts the code just before and the one just after the current one. Called outside a sign-in that awaits a second factor, `tfa()` throws a `TypeError` before any request.

Turning a second factor on or off is not part of this resource.

## Logout

```
client.auth.logout(): Promise<void>
```

Closes the session: the API forgets it, the SDK drops its token, and the next call opens another one with the same login and password. Without a session, it does nothing and sends no request. Signing out frees the session on the platform there and then, rather than leaving it to run out: an interface that signs people out should say so to the API.

```ts
await client.auth.logout()

console.log(client.auth.session())   // null
```

The token is dropped as soon as the API has answered — a session it had already forgotten included; it is kept when no answer came at all, so a network failure does not strand a session that is still open.

A sign-in that still awaits its second factor holds no session the API knows of: `logout()` drops its token and sends nothing.

## Session

```
client.auth.session(): AuthSession | null
```

The session the SDK holds, or `null` when it holds none — no request is sent, and nothing is opened. This is where the `token` to keep elsewhere is read, when it runs out, and the organizations the sign-in answered.

```ts
const session = client.auth.session()

if (session) {
  console.log(session.token, session.endAt)
}
```

## Errors

In addition to the [common errors](../errors.md#common-errors):

| Status | `code` | Meaning |
|---|---|---|
| `0` | `tfa_required` | A call was made while the sign-in awaits its second factor — give the code to `tfa()`. Raised by the SDK, no request was sent |
| `0` | `session_not_opened` | The sign-in answered neither a session the SDK can carry nor a second factor — nothing is sent rather than a token it does not have |
| `401` | `login_failed` | Unknown login, wrong password, or an account that cannot sign in — one code, whatever the cause |
| `401` | `token_missmatch` | The session is unknown, has run out, or the account was frozen. The SDK signs in again and sends the call once more; the code surfaces when that sign-in fails too, or when the client was given a `token` it cannot renew |
| `403` | `unauthorized_user` | The `scope` is an organization the platform does not know |
| `404` | `unknown_session` | `tfa`: the sign-in it was waiting for is gone — already completed, expired, or a token the API never gave |
| `417` | `unvalid_tfa` | `tfa`: the code does not match |
| `421` | `no_tfa` | `tfa`: the second factor was taken off the account between the sign-in and the code |
| `423` | `service_closed` | Sign-in is closed on the platform — a maintenance window |
| `429` | `account_throttled` | Three refused sign-ins in a row: the account is locked for a while |

## Related

- [Configuration](../configuration.md#credentials) — the three ways to authenticate: a key, a login and password, a token already held
- [Your account](account.md) — what the signed-in person sees and changes of themselves
- [Organizations](organization.md) — the organizations they work in
- [Collaborators](collaborator.md) — the people of an organization and their roles
- [Invitations](invitation.md) — the invitations they received, and those they sent
- [Search](search.md) — the people, hubs and organizations found from a few characters typed
- [Extensions](extension.md) — the extensions of the store, asked for and paused with a session
- [Identity](identity.md) — the documents of an identity file, read and reviewed by the compliance with a session
- [Errors](../errors.md) — `BitgenError`, `status`, `code`
