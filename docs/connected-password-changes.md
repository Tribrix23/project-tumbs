# JDJS Club administrator password changes

This implements the **JDJS side** of CHANGE_PASSWORD.md. Accounts, approvals,
email codes and password writes stay in the JDJS database. Nothing is installed
in the Club database. The Club application is a separate codebase and must wire
its Settings page through its authenticated backend to these real endpoints.
Club member registration/recovery OTP flows are not changed by this JDJS feature.

## Deploy

1. Apply `supabase/migrations/045_connected_password_changes.sql` **to JDJS**.
   It requires `connected_site_accounts_without_auth.sql` and `faculty_users`.
   The migration is additive and re-runnable. This file is explicitly included
   in Git even though the existing repository ignores other migration files.
2. Redeploy JDJS with its existing token signing and SMTP configuration.
   Approval and code HMACs use `CONNECTED_SITE_TOKEN_SECRET`, falling back to
   `SUPABASE_SECRET_APIKEY`. Keep the signing secret stable across instances.
   SMTP uses the existing mailer settings. No new secret or environment file is
   needed for the implementation. A missing signing or email configuration
   fails closed; the API does not report email sent when delivery fails.
3. In Super Admin → User Management → Connected site admins, open **Password
   change requests**. Review the request reason and enter a decision reason.
   Only active Super Administrators with a personal password can review.
4. Connect the Club backend using the contract below. Do not enable password
   submission based on a browser flag. JDJS enforces every step independently.

## Club backend API contract

Use `Authorization: Bearer <JDJS access token>` on every connected-site call.
Tokens are obtained and checked through the existing `/api/connected-sites/clubs/auth`
API. Club password sign-in remains email/password only, without an OTP.
Requests cannot supply an owner or a site. JDJS derives both from the verified
token. Authentication errors require sign-in; these endpoints are not a
forgotten-password recovery identity flow.

Send JSON for POST calls. Do not log or store request bodies containing passwords,
codes or capabilities, and do not put them in URLs. Keep the JDJS bearer token
and capability in authenticated Club backend session storage, not public pages.

### 1. Request approval

`POST /api/connected-sites/clubs/password-change-requests`

Header: `Idempotency-Key: <unique UUID or 8–128 ASCII letters/digits/_/->`.
Reuse exactly the same key and reason if retrying after a lost response.

Body: `{ "reason": "Scheduled security password rotation" }`

Returns 201 with `{ id, status, createdAt, expiresAt, reason, decisionReason,
decidedAt, completedAt }`. No password is accepted here. A repeated key and
identical reason returns the same request; a different reason with that key
returns 409. There is one active pending/approved request per account. Pending
requests expire after 24 hours. At most five new requests per rolling 24 hours
per account are accepted, enforced in the database across server instances.

### 2. Read status and approval capability

`GET /api/connected-sites/clubs/password-change-requests/current`

Returns `{ "request": null }` or `{ "request": { id, status, ... } }` for the
owner's latest request only. Status is `pending`, `approved`, `rejected`, `expired`
or `completed`. An approved request includes `approvalCapability` and `expiresAt`.
The capability is signed, bound to the original identity/account/request, and
expires 15 minutes after approval. Do not expose it through list/review APIs.
Keep password fields disabled until JDJS confirms approval.

### 3. Verify the owner's inbox

`POST /api/connected-sites/clubs/password-change-requests/{id}/email-code`

Body: `{ "approvalCapability": "<from current status>" }`

JDJS sends a random six-digit code to the verified account's JDJS email; the
caller cannot choose another email. Returns `{ "sent": true }` only after SMTP
accepts the email. Codes last at most 10 minutes, capped by approval expiry.
Resends are limited to one per minute and three per 15 minutes. Each issued
code has five attempts. Only keyed digests are stored, never plaintext codes.

### 4. Complete the approved change

`POST /api/connected-sites/clubs/password-change-requests/{id}/complete`

Header: a **new** `Idempotency-Key`, retained for exact retries of this completion.

Body: `{ "password": "<exact new password>", "code": "<six digits>",
"approvalCapability": "<from current status>" }`

Passwords must have at least 12 characters, uppercase, lowercase, a number and
a symbol, with a maximum of **72 UTF-8 bytes**. Passwords are never trimmed or
Unicode-normalized. Successful response:
`{ "id": "...", "status": "completed", "completedAt": "...", "requiresSignIn": true }`.

Clear the Club authenticated session and require a new JDJS sign-in. The new
password hash/account timestamp revokes older JDJS tokens on protected access.
The Club backend must continue checking `/auth` on protected requests, rather
than trusting an old local session forever.

If the response is lost, retry with the exact same body, key and original
still-unexpired token. This narrowly scoped retry may return the recorded
completion even though that token has been revoked for all ordinary access.
It does not authorize another password write. Different bodies, different keys,
expired identities, another account or another request cannot use this exception.
Retry receipts are valid for at most one hour and only within the token's original
validity window. No fresh access token is issued during completion or retry.

## Review API and audit

`GET /api/faculty/password-change-requests` lists the latest 50 requests with
account labels, status and reasons. `POST` accepts `{ id, decision: "approve" |
"reject", reason }`. This API uses the existing faculty session cookie and
Super Admin check, rejects bearer tokens, and checks request origin. The SQL
function independently verifies the active Super Admin account before recording
a decision. Repeat identical decisions do not duplicate audit events.

Request, decision and completion events are recorded in JDJS and displayed in
Audit Logs under Administration. The event includes the reviewer ID/time/reason,
never passwords, verification codes, bearer tokens or approval capabilities.
Existing Club passwords cannot be reset directly through the old account editor;
initial password setup and other connected-site account flows remain available.

The SQL function locks the account and request, revalidates the identity under
the lock, consumes the approval, writes the password and creates the audit event
in the same transaction. Failed writes roll back the entire completion.

## Local integration verification

`tests/connected-password-changes.test.mjs` uses only a disposable PostgreSQL
database named `password_change_test` at `127.0.0.1:55439`, with synthetic keys
and mocked email delivery. Opt in using `RUN_PASSWORD_CHANGE_DB_TESTS=1` and run
`node --experimental-strip-types --test tests/connected-password-changes.test.mjs`.
Never point this test harness at JDJS production or the Club database.
