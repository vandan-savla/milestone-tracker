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

The App Router handlers in `app/api` parse requests and return responses. `server/schemas` holds the Zod request and response schemas. Feature folders in `server/services` contain workflow logic and Supabase queries. Workflows such as agreement approval use `.rpc()` to keep related database changes in one transaction.

### Configuration

Copy the settings in `.env.example` to `.env.local`. Set `APP_URL` to the browser-facing origin and add its `/auth/callback` URL to Supabase Auth's redirect allowlist. The backend accepts the default PKCE code callback and an email confirmation callback with `token_hash` and `type=email`.

Set `SUPABASE_SECRET_KEY` for server-side RPC and Storage calls. Fresh database installs include the policies, RPCs, and project total column. On an existing installation, apply [08_sdk_access.sql](supabase/schemas/08_sdk_access.sql) if the SDK access changes are missing, then apply [09_project_totals.sql](supabase/schemas/09_project_totals.sql). Run each as the database owner in one transaction.

Set `CRON_SECRET` to at least 32 characters if you use the internal workers. Keep server keys and provider credentials in server-side environment variables.

Project invitations are copyable links. The recipient can sign in and accept at `/invite`. The server checks that the account matches the intended email and that the link is still valid. Use verified email addresses for production accounts.

Transactional email is disabled by default. Enable it with `MAIL_TRANSPORT=smtp`, `MAIL_FROM`, and a TLS-capable `SMTP_URL`. On a disposable test database, `MAIL_TRANSPORT=preview` processes email jobs without sending messages.

Set `PDF_SIGNING_P12_BASE64` to a base64-encoded RSA PKCS#12 bundle and `PDF_SIGNING_P12_PASSWORD` to its passphrase. Use a disposable certificate for local tests. Schedule periodic calls to the deadline and PDF workers, plus the email worker when email is enabled. Each call processes a bounded batch. Failed attempts are retried through the database queues.

### Routes

Application requests use the session cookie from the auth endpoints. Send JSON for requests with a body and multipart form data for uploads. Success bodies use `{ data }` and errors use `{ error: { code, message, details? } }`.

Open `/api-docs` for request and response schemas, parameters, and authentication details. Import `/openapi.json` into an API client. Sign in with `POST /api/auth/sign-in` on the same origin and retain the returned cookies. Read routes use Supabase to verify the signed cookie claims, and row-level security checks which records that user can read. Mutations and the session endpoint check the current user with Supabase Auth. `npm run dev` and `npm run build` regenerate and verify the OpenAPI spec. To refresh the spec after a route change during development, run `npm run docs:generate`.

Project, agreement, and notification lists default to `limit=50` and accept integers from 1 through 100. Omit the cursor for the first page. Pass the returned `nextCursor` as `after` for projects or `before` for agreements and notifications. A `null` cursor marks the last page.

| Route | Methods and purpose |
| --- | --- |
| `/api/auth/{sign-up,sign-in,sign-out,session}` | `POST` to register, sign in, or sign out. `GET /session` to check the session and provision the profile if needed. Signup accepts `email`, `password`, and `displayName`. |
| `/api/profile` | `GET`, `PATCH` own profile and email reminder preference. |
| `/api/projects`, `/api/projects/{projectId}` | List or create projects as a client or freelancer. `GET` project details with the milestone total. The creator edits the brief with `PUT`. With test deletion enabled, the creator can use `DELETE` with `updatedAt` from the latest project response. |
| `/api/projects/{projectId}/invites`, `/api/invites/redeem` | `POST` with `email` to issue a seven-day invitation. Share the returned `url`, or redeem it through the API by posting the returned `token`. |
| `/api/projects/{projectId}/agreements`, `/api/projects/{projectId}/agreements/{agreementId}` | List versions, create a draft, read a version, or replace an editable draft with `PUT`. A draft takes `terms`, `earliestStartDate`, and `expiresAt`. |
| `/api/projects/{projectId}/agreements/{agreementId}/{action}` | `POST` to `publish`, `approve`, or `withdraw`. Approval requires the published `contentHash`. `GET /document` returns a short-lived URL once the PDF exists. |
| `/api/projects/{projectId}/lifecycle` | `POST` with `action` set to `close` or `reopen` and `updatedAt` set to the project's current `updated_at`. |
| `/api/projects/{projectId}/plan` | `GET` current milestone proposals. `POST` an action and the exact version IDs displayed. Use `approve` to accept unchanged terms, `counter` to revise and send one offer, and `propose` to add and send a new offer. `send`, `revise`, and `append` support saved drafts. |
| `/api/projects/{projectId}/milestones` | List milestones or append `/{milestoneId}` to read delivery history. Append `/{milestoneId}/submissions` to submit work and `/{milestoneId}/submissions/{submissionId}/review` to review it. |
| `/api/projects/{projectId}/milestones/{milestoneId}/uploads` | `POST` one multipart `file` up to 4 MiB as the freelancer. `GET /{uploadId}` returns a short-lived signed download URL once the file is part of a submission. |
| `/api/notifications`, `/api/notifications/{id}` | `GET` the inbox and unread count. `PATCH` to mark all or one notification as read. |
| `/api/internal/{deadlines,email,pdfs}` | `POST` from a scheduler with `Authorization: Bearer <CRON_SECRET>` to process a batch of due jobs. |

### Project request bodies

`POST /api/projects` requires a `title`. It accepts `summary`, `details`, `currency`, and `timezone`, which default to `""`, `{}`, `"INR"`, and `"Asia/Kolkata"`. Put project-specific JSON inside `details`.

```json
{
  "title": "Website redesign",
  "role": "client",
  "sendProposal": true,
  "summary": "Update the storefront and checkout",
  "details": { "platform": "Next.js" },
  "currency": "INR",
  "timezone": "Asia/Kolkata",
  "milestones": [
    { "title": "Checkout preview", "deliverables": "A working checkout preview URL", "amount_minor": 150000, "start_date": "2027-01-12", "duration_days": 5 }
  ]
}
```

`PUT /api/projects/{projectId}` requires `title`, `summary`, and `details`. Project list and detail responses include the read-only `total_amount_minor` as a decimal string for exact arithmetic. For example, `"150000"` represents ₹1,500.00 for a project with currency `INR`. For a milestone plan, the total includes the latest price of each draft or approved milestone. For a whole-project agreement, the total reflects its execution milestones.

The creator can share a recipient-bound link with the other participant. Creating with `sendProposal: true` publishes the initial terms immediately. The invited participant sees the offers after signing in and joining. Sending a plan version records the sender?s consent. Either party can propose revised terms until both approve that milestone. Revisions receive a new ID. A stale ID returns HTTP 409 and an unsuccessful bulk approval rolls back every item. Delivery starts in milestone order after mutual approval and the earliest start date.

Either participant can add milestones while the project is open. The other party still needs to approve each addition. After all deliveries are accepted, either participant can close the project. A closed project is read-only until its freelancer reopens it. Adding a milestone to a completed project makes it active again.

Set `ENABLE_TEST_PROJECT_DELETE=true` in the test environment to enable **Delete test project** for project creators. This permanently removes the project's database records in one transaction. Uploaded files are stored separately in Supabase Storage.

Open **Milestone deliveries** on a project to send work, review a submission, or inspect an accepted delivery. The freelancer can send a link or file once the signed milestone opens. The client can accept it or request changes from the same delivery page.

In a submission's `artifacts` array, each item takes `name`, `criterion_keys`, and either `external_url` or the `upload_id` returned by the upload route. Use the required artifact name from the agreement when applicable. The backend records the file's SHA-256 and byte count with the submission. Project members can request a signed download URL once the file is submitted.

Download the issued PDF via `GET /document` on the executed agreement version. Compare its SHA-256 against the value in that response and check the digital signature in a PDF viewer. The PDF includes the exact UTF-8 agreement snapshot and both approval records as attachments.

### Demo data

The [demo fixtures](tests/demo_data/fixtures.json) list five synthetic accounts and their plaintext test passwords. Start the app against your Supabase test project. Pass that project's reference explicitly when running the seed:

```sh
node --env-file=.env.local tests/demo_data/seed.mjs http://localhost:3000 --test-project <test-project-ref>
```

The seed creates confirmed demo users through Supabase Auth's admin API, then signs in through the app and creates five projects. The scenarios cover a pending invitation, an agreement draft, an agreement with one approval, a revision request, and a completed project. It prints the pending link and checks member and outsider file access. Each run creates a fresh set of projects. Run it with the app's `CRON_SECRET` in the process environment and a test signing certificate configured in the app to also issue and verify the two signed PDFs.
