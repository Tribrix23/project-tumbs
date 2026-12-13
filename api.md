# JDJS APIs for Club Event Facilitation

## Public colleges and courses

`GET /api/public/catalog`

The Club website can call this endpoint directly from its public pages or from its backend. Use the HTTPS origin of the deployed JDJS portal. The request needs no account, bearer token, API key, cookies, query parameters, or body.

```bash
curl --include "${JDJS_BASE_URL%/}/api/public/catalog"
```

`200 OK` returns all published courses. The example shows one entry.

```json
{
  "colleges": ["College of Computing & Engineering"],
  "courses": [
    {
      "id": "CRS-BSCS",
      "name": "BS Computer Science",
      "college": "College of Computing & Engineering"
    }
  ]
}
```

- `colleges` lists the distinct college names associated with published courses.
- Each `courses` entry contains the catalog ID, course name, and college name. A published course without an assigned college has `college: null`.
- A `503` response with code `CATALOG_UNAVAILABLE` means the catalog could not be loaded.
- Browser requests are allowed from any origin. Fetch the catalog without credentials.

## Club admin API

The Club website keeps its own login page and manages its own sessions. Administrators enter the email and password of the account provisioned for them in JDJS directly on the Club login page. The Club backend sends those credentials to JDJS for verification, then creates a Club session if JDJS approves access. The administrator stays on the Club website throughout this flow.

**The Club backend only needs the JDJS API base URL (`JDJS_BASE_URL`).** It does not need the JDJS Supabase project URL, a publishable or `anon` key, a `service_role` key, a Supabase secret key, or database credentials. JDJS keeps its project keys on its own server.

### Keep your existing login page and handler

Your login page can use your own design, heading, and branding. A heading such as "Registrar Console" does not select an account type in JDJS. The upstream URL called by your backend selects the connected site.

Your browser may continue posting to your own `/api/auth/login` handler. That handler must forward the credentials to the JDJS connected-site endpoint on the JDJS origin:

```text
Your login form
  → POST https://<your-site-host>/api/auth/login
  → Your backend sends POST https://<jdjs-host>/api/connected-sites/clubs/auth
  ← JDJS returns admin, accessToken, expiresIn
  ← Your backend creates its own session and responds to the browser
```

In this example, replace the host placeholders with the actual deployments. Set `JDJS_BASE_URL` to `https://<jdjs-host>`, without an `/api` suffix. Use the JDJS deployment's origin, rather than your own website's origin or the Supabase project URL.

| Request destination | Purpose |
| --- | --- |
| Your website's `/api/auth/login` | Your existing login handler; it calls JDJS from the server. |
| JDJS `/api/connected-sites/clubs/auth` | Authenticate a Club connected-site administrator. |
| JDJS `/api/connected-sites/equipment/auth` | Authenticate an Equipment connected-site administrator. |
| JDJS `/api/connected-sites/maintenance/auth` | Authenticate a Maintenance connected-site administrator. |
| JDJS `/api/auth/login` | Applicant login; it does not authenticate connected-site administrators. |
| JDJS `/api/faculty/login` | Portal faculty login; it does not authenticate connected-site administrators. |

Use the site endpoint matching the assignment created in JDJS, regardless of the wording on your login page. Keep that choice fixed on your backend. Connected-site authentication is a server-to-server integration; the login form submits to your backend.

### Set up the account and connection

1. The JDJS operator applies the [public site-account setup](connected_site_accounts_without_auth.sql) once, if needed.
2. In JDJS, open **Super Admin → User Management → Connected site admins**. Create a Club administrator account with its own email and password. For migrated accounts, use Set password first. Select **Club Event Facilitation** and make sure the assignment is active.
3. Set `JDJS_BASE_URL` on the Club backend to the HTTPS origin of the JDJS deployment that serves these endpoints. The administrator enters their own email and password when signing in to the Club website.

### Connect the Club login form to JDJS

`POST /api/connected-sites/clubs/auth`

1. Set the Club login form to submit the administrator's email and password to the Club backend's existing login handler.
2. From that handler, send the credentials as JSON to `${JDJS_BASE_URL}/api/connected-sites/clubs/auth` over HTTPS.
3. On `200 OK`, confirm `admin.role === "admin"` and `admin.site === "clubs"`, then create the Club site's own session. Use `admin.id` to identify the administrator in the Club system. Keep the returned `accessToken` in server-side session storage for access checks. On any failed response, deny sign-in.

Send the password exactly as entered. Do not trim, lowercase, hash, or otherwise transform it before forwarding. Use the password set for this specific connected-site account in JDJS; a faculty, applicant, or another site's password is not a substitute.

```http
POST /api/connected-sites/clubs/auth
Content-Type: application/json
Accept: application/json

{
  "email": "club-admin@example.com",
  "password": "<password entered by the administrator>"
}
```

`200 OK`

```json
{
  "admin": {
    "id": "cb4dd5ce-9529-43d7-8567-b274c62c1adb",
    "displayName": "Club Administrator",
    "role": "admin",
    "site": "clubs"
  },
  "accessToken": "<user access token>",
  "expiresIn": 3600
}
```

`expiresIn` gives the token lifetime in seconds. Store `accessToken` in the Club backend's secure session storage and have the administrator sign in again when it expires. The response contains no refresh token. Keep passwords and access tokens out of logs.

### Server-side sign-in example

Call this helper from your existing backend login handler. It performs the JDJS request and validates the success payload; your handler must still create your website's session using its existing session mechanism. The token belongs in server-side session storage. Set a secure, HttpOnly session cookie in the browser.

```ts
// Server-side code only. Never call this helper from a browser component.
type ClubSignInResult = {
  admin: { id: string; displayName: string; role: "admin"; site: "clubs" };
  accessToken: string;
  expiresIn: number;
};

async function signInClubAdmin(email: string, password: string): Promise<ClubSignInResult> {
  const baseUrl = process.env.JDJS_BASE_URL;
  if (!baseUrl) throw new Error("JDJS_BASE_URL is required");

  const url = new URL("/api/connected-sites/clubs/auth", baseUrl);
  if (url.protocol !== "https:") throw new Error("JDJS_BASE_URL must use HTTPS");

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });

  const payload = await response.json().catch(() => null);
  if (response.status !== 200) {
    // Log only safe diagnostic fields on your server, never the request body,
    // password, token, Authorization header, or full success response.
    console.warn("JDJS connected-site sign-in rejected", {
      endpoint: url.origin + url.pathname,
      status: response.status,
      code: typeof payload?.code === "string" ? payload.code : "UNEXPECTED_RESPONSE",
    });
    throw new Error("Administrator sign-in was not approved by JDJS.");
  }

  if (
    payload?.admin?.role !== "admin" || payload.admin.site !== "clubs" ||
    typeof payload.admin.id !== "string" || !payload.admin.id ||
    typeof payload.admin.displayName !== "string" ||
    typeof payload.accessToken !== "string" || !payload.accessToken ||
    !Number.isInteger(payload.expiresIn) || payload.expiresIn <= 0
  ) {
    throw new Error("JDJS returned an invalid sign-in response.");
  }

  return payload as ClubSignInResult;
}
```

Your login handler must catch failures, including timeouts and network errors, and deny sign-in. Create a local session only after this helper succeeds. A successful JDJS response uses `admin` and `accessToken`, rather than a `user`, `faculty`, or Supabase session object. Set the local session lifetime no longer than `expiresIn` and perform the GET access check described below before protected operations.

### Verify a Club admin

`GET /api/connected-sites/clubs/auth`

Send the `accessToken` returned by JDJS as a bearer token. This request has no body or query parameters and needs no `apikey` header.

```bash
curl --include "${JDJS_BASE_URL%/}/api/connected-sites/clubs/auth" \
  -H "Authorization: Bearer ${JDJS_USER_ACCESS_TOKEN}" \
  -H "Accept: application/json"
```

JDJS validates its own signed, one-hour token and checks the current row in `public.connected_site_admins`. The token is bound to the account ID, website, password version and update timestamp. Changing the password, disabling or deleting the account invalidates access at the next check. No Supabase Auth service or Auth-schema identity is used. Each website has its own account and password; a token for Equipment or Maintenance cannot authorize Club access.

### Successful response

`200 OK`

```json
{
  "admin": {
    "id": "cb4dd5ce-9529-43d7-8567-b274c62c1adb",
    "displayName": "Club Administrator",
    "role": "admin",
    "site": "clubs"
  }
}
```

| Field | Meaning |
| --- | --- |
| `admin.id` | Public connected_site_admins row ID. Use it as the account identifier in the Club system. |
| `admin.displayName` | Display name saved with the Club assignment in User Management. |
| `admin.role` | The role granted for this website. The current value is `admin`. |
| `admin.site` | The website whose assignment was checked. For Club Event Facilitation the value is `clubs`. |

### Error responses

Errors return an `error` message and a machine-readable `code`.

```json
{
  "error": "This account has no active admin access for this site.",
  "code": "SITE_ACCESS_DENIED"
}
```

| Status | Code | Club backend action |
| --- | --- | --- |
| `400` | `INVALID_SIGN_IN_REQUEST` | Send a JSON body with a valid email and a nonempty password of at most 72 UTF-8 bytes. |
| `413` | `INVALID_SIGN_IN_REQUEST` | Reduce the sign-in request body; the endpoint limits it to 8192 bytes/characters as checked by the server. |
| `401` | `SIGN_IN_FAILED` | POST sign-in failed: the account may be missing for this site, inactive, missing a supported password hash, or the password may be incorrect. Check the account and reset its password in JDJS if needed. |
| `401` | `TOKEN_REQUIRED` or `INVALID_TOKEN` | Prompt the administrator to sign in again on the Club login page and use the new user access token. |
| `403` | `SITE_ACCESS_DENIED` | GET access check failed: deny Club admin access. Check that the public account has a password set and active Club Event Facilitation access. |
| `404` | `UNKNOWN_SITE` | Check the configured URL and use the fixed `clubs` path. |
| `429` | `SIGN_IN_RATE_LIMITED` | Wait before retrying sign-in. |
| `503` | `AUTH_UNAVAILABLE` or `SITE_ACCESS_UNAVAILABLE` | Deny the protected action and retry when the service is available. |

### Troubleshoot a 401 from your login page

A browser screenshot showing `401` on your own `/api/auth/login` identifies your handler's response. It does not show which upstream JDJS URL was called or prove that JDJS rejected the password.

1. Inspect your backend's outgoing request. Confirm its destination is the intended JDJS deployment and `/api/connected-sites/clubs/auth` (or the Equipment/Maintenance equivalent). A request to JDJS `/api/auth/login` reaches applicant authentication instead.
2. Capture the upstream HTTP status and JSON `code` using safe server-side diagnostics, as in the helper above. Inspect the JSON response body rather than relying on the status alone. Keep passwords and tokens out of logs and screenshots.
3. If JDJS returns `401 SIGN_IN_FAILED`, open **Super Admin → User Management → Connected site admins** on the same JDJS deployment. Confirm the email, correct website assignment, active status, and a password set for that account. For migrated accounts, use **Set password** before retrying. An inactive or missing account also returns this generic 401 during POST sign-in.
4. Confirm the backend forwards JSON fields named `email` and `password`, with `Content-Type: application/json`, and preserves the password exactly. No bearer token or API key is required for POST sign-in.
5. If JDJS returns `200` but your handler returns `401`, inspect your handler's success parsing and local session creation. It must read `admin`, `accessToken`, and `expiresIn` and require the expected `admin.site` and `admin.role`.
6. If GET later returns `401 TOKEN_REQUIRED` or `401 INVALID_TOKEN`, check the stored bearer token and prompt for sign-in again. Tokens expire after one hour; password/account updates or signing-secret rotation can invalidate them earlier.

Do not automatically retry rejected passwords; repeated attempts can produce `429 SIGN_IN_RATE_LIMITED`. A failure against your own login route without a connected-site error code needs investigation in your backend or its upstream response before attributing it to JDJS credentials.

## Use the result on the Club backend

Allow a protected operation only after a `200` response with `admin.role === "admin"` and `admin.site === "clubs"`. Keep the site path fixed in the backend so an incoming request cannot select a different website. Check access on each protected server request so disabling an assignment in User Management takes effect at the next check. JDJS returns `Cache-Control: private, no-store`.

```ts
// Run on the Club backend with the accessToken returned by the JDJS sign-in endpoint.
async function getClubAdmin(accessToken: string) {
  const baseUrl = process.env.JDJS_BASE_URL;
  if (!baseUrl) throw new Error("JDJS_BASE_URL is required");

  const response = await fetch(new URL("/api/connected-sites/clubs/auth", baseUrl), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });

  if (response.status !== 200) return null;
  const { admin } = await response.json();
  return admin?.site === "clubs" && admin.role === "admin" && typeof admin.id === "string"
    ? admin
    : null;
}
```

Treat a `null` result, timeout, network failure, or malformed response as denied access.

## Equipment Borrowing admin API

Equipment Borrowing keeps its own login page and session. In JDJS, go to **Super Admin → User Management → Connected site admins** and create the account under **Equipment Borrowing**. The assignment must be active. A Club assignment alone does not grant Equipment access.

1. Set `JDJS_BASE_URL` on the Equipment backend to the HTTPS origin of the JDJS portal. The Equipment system needs no Supabase project URL, API key, service-role key, or database credentials.
2. From the Equipment login handler, send the administrator's email and password as JSON to `POST /api/connected-sites/equipment/auth`. The request and response match the Club sign-in examples, with `admin.site` set to `equipment`.
3. On `200 OK`, check that `admin.role === "admin"` and `admin.site === "equipment"`, then create an Equipment session. Keep the returned `accessToken` on the Equipment backend.
4. Before each protected server operation, send `Authorization: Bearer <accessToken>` to `GET /api/connected-sites/equipment/auth` and require a successful response for `equipment`. Prompt the administrator to sign in again when the token expires.

During POST sign-in, an incorrect password, missing Equipment account, inactive account, or missing supported password hash returns `401 SIGN_IN_FAILED`. During GET verification, `403 SITE_ACCESS_DENIED` means the account no longer has active, password-ready Equipment access. In JDJS, check that the public account has a password set and its Equipment access is active.

## Migrating away from Supabase Auth

Apply `connected_site_accounts_without_auth.sql`, deploy the updated portal, and set a new password for every imported site administrator using User Management. The migration preserves public row IDs and old identity UUIDs in `legacy_identity_id` for external account reconciliation, detaches the old foreign key and does not access or delete Auth records. Accounts without a new password cannot sign in.

All existing external sessions must sign in again. `admin.id` is now the public account row ID; reconcile any external records previously keyed by an Auth identity using `legacy_identity_id`. The POST/GET paths and response fields stay the same. Treat `accessToken` as an opaque JDJS token and validate it through GET; do not pass it to Supabase SDKs or database policies. The old database-policy helper is retired and fails closed.

The Maintenance website uses the same flow at `/api/connected-sites/maintenance/auth`. Public-directory accounts are unique by email and website. Deleting a site account frees that email for that website. The password reset action affects only that site account.

The portal signs tokens with `CONNECTED_SITE_TOKEN_SECRET`, falling back to its existing server-only `SUPABASE_SECRET_APIKEY`. No Auth endpoint is called with either key. Rotate the signing secret to invalidate all site sessions. Sign-in has a bounded per-instance rate limit; configure a shared gateway limiter for multi-instance deployments.
