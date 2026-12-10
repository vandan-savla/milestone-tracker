# Next.js template

This is a Next.js template with shadcn/ui.

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button";
```

## Backend API

The App Router handlers in `app/api` are the controllers. `server/services` handles session checks and workflow logic. `server/models` uses the signed-in user's Supabase client for reads and basic writes governed by RLS. Workflows such as agreement approval use `.rpc()` to keep their related database changes in one transaction.

### Configuration

Copy the settings in `.env.example` to `.env.local`. Set `APP_URL` to the browser-facing origin and add its `/auth/callback` URL to Supabase Auth's redirect allowlist. The backend accepts the default PKCE code callback and an email confirmation callback with `token_hash` and `type=email`.

Set `SUPABASE_SECRET_KEY` for server-side RPC and Storage calls. Fresh database installs include the policies and RPCs. On a database with the previous Data API functions, apply [08_sdk_access.sql](supabase/schemas/08_sdk_access.sql) as the database owner in one transaction.

Set `CRON_SECRET` to at least 32 characters if you use the internal workers. Keep server keys and provider credentials in server-side environment variables.

Project invitations are copyable links. The recipient can sign in and accept at `/invite`. The server checks that the account matches the intended email and that the link is still valid. Use verified email addresses for production accounts.

Transactional email is disabled by default. Enable it with `MAIL_TRANSPORT=smtp`, `MAIL_FROM`, and a TLS-capable `SMTP_URL`. On a disposable test database, `MAIL_TRANSPORT=preview` processes email jobs without sending messages.

Set `PDF_SIGNING_P12_BASE64` to a base64-encoded RSA PKCS#12 bundle and `PDF_SIGNING_P12_PASSWORD` to its passphrase. Use a disposable certificate for local tests. Schedule periodic calls to the deadline and PDF workers, plus the email worker when email is enabled. Each call processes a bounded batch. Failed attempts are retried through the database queues.

### Routes

Application requests use the session cookie from the auth endpoints. Send JSON for requests with a body and multipart form data for uploads. Success bodies use `{ data }` and errors use `{ error: { code, message, details? } }`.

| Route | Methods and purpose |
| --- | --- |
| `/api/auth/{sign-up,sign-in,sign-out,session}` | `POST` to register, sign in, or sign out. `GET /session` to check the session and provision the profile if needed. Signup accepts `email`, `password`, and `displayName`. |
| `/api/profile` | `GET`, `PATCH` own profile and email reminder preference. |
| `/api/projects`, `/api/projects/{projectId}` | List or create projects. `GET` and `PUT` project details. |
| `/api/projects/{projectId}/invites`, `/api/invites/redeem` | `POST` with `email` to issue a seven-day invitation. Share the returned `url`, or redeem it through the API by posting the returned `token`. |
| `/api/projects/{projectId}/agreements`, `/api/projects/{projectId}/agreements/{agreementId}` | List versions, create a draft, read a version, or replace an editable draft with `PUT`. A draft takes `terms`, `earliestStartDate`, and `expiresAt`. |
| `/api/projects/{projectId}/agreements/{agreementId}/{action}` | `POST` to `publish`, `approve`, or `withdraw`. Approval requires the published `contentHash`. `GET /document` returns a short-lived URL once the PDF exists. |
| `/api/projects/{projectId}/milestones` | List milestones or append `/{milestoneId}` to read delivery history. Append `/{milestoneId}/submissions` to submit work and `/{milestoneId}/submissions/{submissionId}/review` to review it. |
| `/api/projects/{projectId}/milestones/{milestoneId}/uploads` | `POST` one multipart `file` up to 4 MiB as the freelancer. `GET /{uploadId}` returns a short-lived signed download URL once the file is part of a submission. |
| `/api/notifications`, `/api/notifications/{id}` | `GET` the inbox and unread count. `PATCH` to mark all or one notification as read. |
| `/api/internal/{deadlines,email,pdfs}` | `POST` from a scheduler with `Authorization: Bearer <CRON_SECRET>` to process a batch of due jobs. |

In a submission's `artifacts` array, each item takes `name`, `criterion_keys`, and either `external_url` or the `upload_id` returned by the upload route. Use the required artifact name from the agreement when applicable. The backend records the file's SHA-256 and byte count with the submission. Project members can request a signed download URL once the file is submitted.

Download the issued PDF via `GET /document` on the executed agreement version. Compare its SHA-256 against the value in that response and check the digital signature in a PDF viewer. The PDF includes the exact UTF-8 agreement snapshot and both approval records as attachments.

### Demo data

The [demo fixtures](tests/demo_data/fixtures.json) list five synthetic accounts and their plaintext test passwords. Start the app against your Supabase test project. Pass that project's reference explicitly when running the seed:

```sh
node --env-file=.env.local tests/demo_data/seed.mjs http://localhost:3000 --test-project <test-project-ref>
```

The seed creates confirmed demo users through Supabase Auth's admin API, then signs in through the app and creates five projects. The scenarios cover a pending invitation, an agreement draft, an agreement with one approval, a revision request, and a completed project. It prints the pending link and checks member and outsider file access. Each run creates a fresh set of projects. Run it with the app's `CRON_SECRET` in the process environment and a test signing certificate configured in the app to also issue and verify the two signed PDFs.
