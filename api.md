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

The Club Event Facilitation website uses the shared JDJS Supabase project for sign-in. Its backend calls the JDJS API to verify that the signed-in account has administrator access specifically for Club Event Facilitation.

## Before connecting

1. Run the [Connected Site Administrators migration](supabase/migrations/031_connected_site_admins.sql) in the shared Supabase project if it has not been applied.
2. In JDJS, open **Super Admin → User Management → Connected site admins**. Create a sign-in account or assign an existing confirmed account. Choose **Club Event Facilitation** as the website and make sure the assignment is active.
3. Configure the Club website with the shared Supabase project URL and publishable key. Configure its backend with `JDJS_BASE_URL`, the HTTPS origin of the deployed JDJS portal. The JDJS server keeps its own `SUPABASE_SECRET_APIKEY` for the private assignment lookup.

## Verify a Club admin

`GET /api/connected-sites/clubs/auth`

Sign the user in through [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), then pass the session access token to the Club backend. The backend sends the token as a bearer credential. This request has no body or query parameters.

```bash
curl --include "${JDJS_BASE_URL%/}/api/connected-sites/clubs/auth" \
  -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" \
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
| `401` | `TOKEN_REQUIRED` or `INVALID_TOKEN` | Require sign-in or refresh the Supabase session. |
| `403` | `SITE_ACCESS_DENIED` | Deny Club admin access. Check that the account is confirmed and has an active Club Event Facilitation assignment. |
| `404` | `UNKNOWN_SITE` | Check the configured URL and use the fixed `clubs` path. |
| `503` | `AUTH_UNAVAILABLE` or `SITE_ACCESS_UNAVAILABLE` | Deny the protected action and retry when the service is available. |

## Use the result on the Club backend

Allow a protected operation only after a `200` response with `admin.role === "admin"` and `admin.site === "clubs"`. Keep the site path fixed in the backend so an incoming request cannot select a different website. Check access on each protected server request so disabling an assignment in User Management takes effect at the next check. JDJS returns `Cache-Control: private, no-store`.

```ts
// Run on the Club backend with the signed-in user's Supabase access token.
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

Treat a `null` result, timeout, network failure, or malformed response as denied access. Store the Supabase session using the Club website's existing secure session handling and keep access tokens out of logs.
