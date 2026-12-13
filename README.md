<p align="center">
  <img src="./app/icon.png" width="72" height="72" alt="JDJS University crest">
</p>

<h1 align="center">JDJS University</h1>

<p align="center"><strong>Admissions portal and faculty workspace</strong></p>

<p align="center">
  <a href="#what-you-can-do">Features</a> ·
  <a href="#run-locally">Local setup</a> ·
  <a href="#environment-variables">Configuration</a> ·
  <a href="./api.md">Club API</a>
</p>

<p align="center">
  <img src="./public/jdjs-main-campus-aerial.webp" width="1120" alt="Aerial campus illustration showing the JDJS University administration building, courtyard, academic wings, and athletics field">
  <br>
  <em>JDJS Main Campus as pictured on the university homepage.</em>
</p>

Prospective students can explore undergraduate programs and apply online. Applicants use the portal to upload credentials, schedule entrance exams, and check their results. Faculty and administrators use a separate workspace to review applications and manage admissions and academic operations.

## What you can do

| Area | What it covers | Where to start |
| --- | --- | --- |
| University website | Explore the campus and browse published colleges and courses. | `/` |
| Applications | Register for an admissions account and complete an applicant profile. | `/apply` |
| Applicant dashboard | Upload academic credentials, book exam sessions, take published assessments, and check results and notifications. | `/login` → `/dashboard` |
| Faculty workspace | Review applicants and submitted documents, build and publish admission tests, configure exam schedules, and manage course class schedules. | `/faculty/login` → `/faculty/dashboard` |
| Administration | Manage the school catalog, academic calendar, institutional policies, and connected-site administrator assignments. Access depends on the account’s role. | Faculty workspace |

## Run locally

**Requirements** · Node.js 22 or later and npm. Database-backed features require an authorized JDJS development Supabase project with the application schema and migrations already applied.

1. Install dependencies from the repository root.

   ```bash
   npm ci
   ```

2. Create an `.env.local` file in the repository root. Add the values for the services you need from [Environment variables](#environment-variables).

3. Start the development server.

   ```bash
   npm run dev
   ```

4. Open [localhost:3000](http://localhost:3000). Use your issued applicant or faculty account to exercise signed-in flows.

> [!NOTE]
> The database bootstrap script and SQL schema and migrations are excluded from version control. For a fresh database, obtain the setup files from a maintainer. The `npm run db:setup` command also expects `DIRECT_DB_ACCESS` in a local `.env` file.

### Environment variables

| Service | Variables | Used for |
| --- | --- | --- |
| Supabase | `SUPABASE_URL`, `SUPABASE_SECRET_APIKEY` | Authentication, applicant records, admissions, and catalog data. |
| Club database | `CLUB_URL`, `CLUB_SECRET_KEY` | Server-side Supabase connection for the Super Administrator’s Club Event Facilitation register. The register reads `club_events` and `clubs`, and uses club entries in `campus_records` when those tables are empty. |
| Cloudflare R2 | `S3_CLOUDFLARE_API`, `ACCESS_ID`, `S3_SECRET_ACCESS_KEY`, `CLOUDFLARE_DEVELOPMENT_URL` | File uploads. Use the S3 API URL with the bucket path and configure the development URL for serving uploaded files. |
| SMTP | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` with optional `SMTP_PORT` and `SMTP_SECURE` | Outbound email, including account confirmation and exam reminders. |
| Exam reminders | `CRON_SECRET` | Authorizes scheduled reminder requests. Set the same value in the deployed app and the GitHub Actions secret, and set `APP_URL` in Actions to the deployed app origin. |

Keep credentials in local environment files or your deployment secret store. The [exam reminders workflow](./.github/workflows/exam-reminders.yml) runs daily at noon Philippine time.

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server with hot reload. |
| `npm run lint` | Run ESLint. |
| `npm run build` | Build the application for production. |
| `npm start` | Serve the production build. |

## Codebase

The app uses Next.js 16 App Router, React 19, TypeScript, and Tailwind CSS 4. Supabase provides PostgreSQL storage. Application-owned public tables and signed sessions handle sign-in. Cloudflare R2 stores uploads, and Nodemailer sends email. MediaPipe powers camera checks during supported online assessments.

| Path | Contents |
| --- | --- |
| [`app/`](./app/) | Public pages, applicant and faculty workspaces, and shared UI components. |
| [`app/api/`](./app/api/) | Route handlers for authentication, admissions, scheduling, notifications, and integrations. |
| [`lib/`](./lib/) | Shared business logic and service clients. |
| [`public/`](./public/) | Campus imagery and browser-served assets. |

## Connected-site accounts

Connected-site administrators are stored in `public.connected_site_admins` with scrypt password hashes. Apply [connected_site_accounts_without_auth.sql](./connected_site_accounts_without_auth.sql), then set passwords for imported rows in Super Admin User Management. Connected-site sign-in and authorization do not use Supabase Auth.

## Club Event Facilitation integration

The [Club API reference](./api.md) covers the public course catalog at `GET /api/public/catalog` and the Club administrator access check at `GET /api/connected-sites/clubs/auth`.

## License

Proprietary software. Copyright © 2026 John David L. Perez. All rights reserved. See [License.md](./License.md).
