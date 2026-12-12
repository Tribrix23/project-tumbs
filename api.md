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

### Set up the account and connection

1. The JDJS operator applies the [Connected Site Administrators migration](supabase/migrations/031_connected_site_admins.sql) once, if needed.
2. In JDJS, open **Super Admin → User Management → Connected site admins**. Create a Club administrator account or assign an existing confirmed account. Select **Club Event Facilitation** and make sure the assignment is active.
3. Set `JDJS_BASE_URL` on the Club backend to the HTTPS origin of the JDJS deployment that serves these endpoints. The administrator enters their own email and password when signing in to the Club website.

### Connect the Club login form to JDJS

`POST /api/connected-sites/clubs/auth`

1. Set the Club login form to submit the administrator's email and password to the Club backend's existing login handler.
2. From that handler, send the credentials as JSON to `${JDJS_BASE_URL}/api/connected-sites/clubs/auth` over HTTPS.
3. On `200 OK`, confirm `admin.role === "admin"` and `admin.site === "clubs"`, then create the Club site's own session. Use `admin.id` to identify the administrator in the Club system. Keep the returned `accessToken` in server-side session storage for access checks. On any failed response, deny sign-in.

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

### Verify a Club admin

`GET /api/connected-sites/clubs/auth`

Send the `accessToken` returned by JDJS as a bearer token. This request has no body or query parameters and needs no `apikey` header.

```bash
curl --include "${JDJS_BASE_URL%/}/api/connected-sites/clubs/auth" \
  -H "Authorization: Bearer ${JDJS_USER_ACCESS_TOKEN}" \
  -H "Accept: application/json"
```

The JDJS API verifies the token against the shared Supabase Auth service, obtains the user ID from the verified identity, then checks for an active `connected_site_admins` row for that user ID with `site_key = 'clubs'`. An assignment to Maintenance or Equipment alone gives no Club admin access. One sign-in can have separate assignments for several websites.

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
| `admin.id` | Verified Supabase Auth user ID. Use it as the account identifier in the Club system. |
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
| `400` | `INVALID_SIGN_IN_REQUEST` | Send a JSON body with the account email and password. |
| `401` | `SIGN_IN_FAILED` | Check the admin account email and password and confirm that the account can sign in. |
| `401` | `TOKEN_REQUIRED` or `INVALID_TOKEN` | Prompt the administrator to sign in again on the Club login page and use the new user access token. |
| `403` | `SITE_ACCESS_DENIED` | Deny Club admin access. Check that the account is confirmed and has an active Club Event Facilitation assignment. |
| `404` | `UNKNOWN_SITE` | Check the configured URL and use the fixed `clubs` path. |
| `429` | `SIGN_IN_RATE_LIMITED` | Wait before retrying sign-in. |
| `503` | `AUTH_UNAVAILABLE` or `SITE_ACCESS_UNAVAILABLE` | Deny the protected action and retry when the service is available. |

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

Equipment Borrowing keeps its own login page and session. In JDJS, go to **Super Admin → User Management → Connected site admins** and create or assign the account under **Equipment Borrowing**. The assignment must be active. A Club assignment alone does not grant Equipment access.

1. Set `JDJS_BASE_URL` on the Equipment backend to the HTTPS origin of the JDJS portal. The Equipment system needs no Supabase project URL, API key, service-role key, or database credentials.
2. From the Equipment login handler, send the administrator's email and password as JSON to `POST /api/connected-sites/equipment/auth`. The request and response match the Club sign-in examples, with `admin.site` set to `equipment`.
3. On `200 OK`, check that `admin.role === "admin"` and `admin.site === "equipment"`, then create an Equipment session. Keep the returned `accessToken` on the Equipment backend.
4. Before each protected server operation, send `Authorization: Bearer <accessToken>` to `GET /api/connected-sites/equipment/auth` and require a successful response for `equipment`. Prompt the administrator to sign in again when the token expires.

`403 SITE_ACCESS_DENIED` means the signed-in account lacks access to Equipment Borrowing. In JDJS, check that the account is confirmed and its Equipment assignment is active.
