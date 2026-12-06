# Product Requirements Document (PRD)

**Product:** Freelance Contract & Milestone Management Platform (working title)  
**Event:** GFG Codex Hackathon  
**Document version:** 1.3  
**Target:** Working hackathon MVP, followed by incremental releases

## 1. Product overview

A platform for independent freelancers and their existing clients to negotiate, sign and execute commercial agreements, manage milestone deliveries, control scope changes and resolve disagreements through documented evidence. It is not a freelancer discovery marketplace. All negotiation, signing, milestone execution, amendments, disputes and settlement approvals occur inside the platform. The platform is the source of truth; downloadable signed PDFs are optional evidence copies, never a prerequisite for continuing a workflow.

**Value proposition:** Turn informal freelance commitments into mutually approved, traceable contracts with measurable deliverables and a transparent acceptance process. Payment protection is simulated during the hackathon and may be introduced through a suitable provider later.

## 2. Problems and objectives

| Problem | Product objective |
|---|---|
| Informal agreements | Versioned contracts, mutual electronic signing and downloadable PDFs |
| Scope creep | Explicit exclusions, revision limits and signed change requests |
| Non-delivery or unfair rejection | Criterion-level acceptance, submission history and review deadlines |
| Disagreements | Structured evidence, negotiation and settlement proposals |
| Non-payment | Simulated milestone funding initially; provider-backed payments later |
| Administrative effort | AI-assisted drafting and freelancer-issued invoices in later releases |

## 3. User profiles

| Persona | Example | Primary needs |
|---|---|---|
| Freelancer | Independent developer building a ₹50,000 website | Define scope, obtain signed agreements, submit work and prevent unpaid scope expansion |
| Client | Small business owner commissioning a website | Understand commitments, review deliverables, request corrections and track costs |
| Mediator | Neutral, authorized reviewer invited to a dispute | Inspect evidence and propose fair settlements without unilateral control of funds |
| Platform administrator | Hackathon operator | Manage demo environments and operational issues without silently modifying contracts |

Users may be freelancers in one project and clients in another. Permissions are project-specific.

## 4. Version-wise product roadmap

| Version | Release | Priority | Outcome |
|---|---|---|---|
| v0.1 | Contract workspace | P0 | Create, negotiate and sign agreements in-app; optional signed PDF export and notifications |
| v0.2 | Milestone execution | P0 | Deliver, review and accept contracted work |
| v0.3 | Scope protection and disputes | P0 | Handle amendments, exceptions and evidence |
| v0.4 | Simulated payments and demo hardening | P0 | Demonstrate the complete commercial lifecycle without real money |
| v0.5 | AI contract assistant | P1 | Generate and improve contract drafts |
| v1.0 | Payment integration and invoicing | P2 | Connect eligible providers and issue invoices |

P0 = hackathon MVP; P1 = stretch or post-hackathon; P2 = deferred. Each version builds upon the previous one.

### v0.1: Contract workspace and electronic signing

- FR-01: Authenticate users; maintain profiles and project-level roles. Invite clients through expiring, recipient-bound links.
- FR-02: Create projects with title, parties, currency, scope, exclusions, deliverables, milestone prices, deadlines, revision allowance, review window and commercial terms. Support one or multiple milestones.
- FR-03: Submit proposals, request changes, compare versions and retain immutable version history. Either party can propose revisions; prior approvals never carry forward to a new version.
- FR-04: Require authenticated approval from both parties on the same version. The only primary negotiation actions are Approve and Propose Change. Approve records electronic consent to the displayed terms; no drawn signature, signature upload or separate signing step is required. Record signer identity, intent, timestamps, agreement version and content hash. Prevent stale or duplicate signing.
- FR-05: Automatically finalize a digitally signed, tamper-evident PDF for each fully executed agreement, amendment and applicable settlement or termination agreement. Apply a platform-controlled certificate-based PDF signature after both parties have provided authenticated in-app consent; the certificate attests to platform issuance, not independently certified personal signatures. Generate once per executed version and store the finalized artifact. Downloads return the same bytes without re-signing. PDF download, upload, email exchange or manual signature collection must never be required for any workflow transition. Include exact terms, approver names and approval timestamps, document ID and an audit certificate with signing events. Store the final PDF hash separately from the agreement content hash; retain immutable copies and offer a verification mechanism. Unsigned previews must be clearly marked.
- FR-06: Provide project dashboards, contract status, version history and in-app notifications.
- FR-31: Implement a shared notification service with persistent in-app notifications (bell, unread count, read/unread status, mark all read and authorized deep links) and transactional email notifications. Notify the relevant recipient on invitations, proposal revisions, signature requests, completed signing, milestone submissions, revision requests, acceptance, approaching deadlines, review expiry, change requests, disputes and settlement decisions; add mock funding/release/refund events in v0.4 and invoice/payment events in v1.0. Emails direct users back to the authenticated platform, rather than requiring PDF exchange or approvals by email.
- FR-32: Persist notification events and email delivery jobs transactionally with domain changes, deduplicate by event/recipient/channel, retry transient failures with backoff, record delivery status and provide an email test adapter for demos. Support email preferences for optional reminders; keep essential transactional events enabled where appropriate. Notification failure must not undo a successful business action.

**Acceptance:** A client accepts v1, a freelancer creates v2, and the client must sign v2 again. After both sign v2, the agreement becomes effective in-app without either party downloading anything. Both can optionally download the same finalized digitally signed PDF and verify its integrity. The appropriate recipients receive in-app and email notifications.

**Compliance boundary:** The hackathon implements authenticated in-app electronic consent and a cryptographic PDF signature using a platform-controlled demo certificate (which may be self-signed and therefore not trusted by PDF viewers by default). This is not equivalent to independently certified personal signatures or a guarantee of legal enforceability. Applicable jurisdiction, identity assurance, consent requirements, retention, signing provider and certificate-based signatures must be reviewed before production claims of compliance. No signature is fabricated for a non-consenting party.

### v0.2: Milestone execution and acceptance

- FR-07: Display sequential milestones with amount, deadline, acceptance criteria and required artifacts. Until v0.4, allow execution without a payment gate, explicitly marked as unprotected.
- FR-08: Submit files and URLs with criterion mappings, timestamps, immutable submission versions and file hashes. For external links, record the URL and metadata; do not claim linked content is immutable.
- FR-09: Client reviews each criterion and approves the milestone, requests a correction or proposes partial acceptance. Full acceptance requires all mandatory criteria to be satisfied or explicitly waived through mutual agreement.
- FR-10: Distinguish defect corrections, included discretionary revisions and additional scope. Defect corrections do not exhaust discretionary revision allowances.
- FR-11: Track submission and review deadlines. Notify parties, and automatically accept eligible submissions only where the signed agreement permits it, the review window expires and no valid hold or dispute exists. Out-of-scope requests do not automatically extend the window.

**Acceptance:** A client rejects a submission against a specific criterion; the freelancer resubmits a corrected version; the client approves it. The complete submission history remains accessible.

### v0.3: Scope amendments and dispute resolution

- FR-12: Either party creates a change request with revised scope, price and timeline. The other may accept, reject or counter-propose. Changes become effective only after mutual signing of an amendment; completed commitments remain unchanged.
- FR-13: Open milestone disputes with reasons and evidence; freeze automatic acceptance and settlement while unresolved.
- FR-14: Support structured negotiation, correction proposals, deadline extensions, cancellation and full or partial settlement proposals. Both parties must approve the exact settlement version unless a future legally authorized process applies.
- FR-15: Generate a downloadable dispute evidence package containing accepted contracts, amendments, submissions, feedback, hashes and activity records. Give invited mediators restricted access to relevant evidence and the ability to propose resolutions.
- FR-16: Export signed settlement and termination agreements when applicable using the v0.1 signing workflow. Preserve all historical records.

**Acceptance:** A client requests a native app outside a website contract. The freelancer proposes a paid amendment. Nothing changes until both sign. A disputed milestone cannot be automatically accepted or settled.

### v0.4: Simulated payments and hackathon release

- FR-17: Implement a payment-provider interface with a local mock adapter. No payment credentials, KYC, bank details or real funds required. Clearly label all monetary states as simulated.
- FR-18: Require simulated full funding of the upcoming milestone before protected work begins. Additional agreed obligations require corresponding funding before extra work begins.
- FR-19: Simulate funding, release, refund, split settlement, payment failures and retries. Release only after authorized acceptance or settlement; freeze during disputes.
- FR-20: Maintain an append-only balanced ledger in integer minor units (paise), payment references and idempotency keys. Prevent duplicate release and reconcile simulated transactions.
- FR-21: Provide seeded demo projects, separate freelancer/client/mediator sessions and a demo-only clock for review expiry. Include reset controls and security, concurrency and end-to-end tests.

**Acceptance:** A ₹15,000 funded milestone is disputed and mutually settled with ₹10,000 released and ₹5,000 refunded. Duplicate payment events must not change balances again. No real money moves.

### v0.5: AI-assisted contract creation (stretch)

- FR-22: Generate an editable structured contract draft from project description, budget, timeline and deliverables. Suggest milestones, acceptance criteria, exclusions, revision rules and review deadlines.
- FR-23: Flag ambiguous requirements, conflicting terms and missing commercial details; suggest measurable alternatives.
- FR-24: Compare change requests and rejection reasons against signed scope, and summarize dispute evidence with references to underlying records.
- FR-25: Require human review before publishing or signing any AI-generated draft. AI cannot sign contracts, decide disputes or authorize payments. Do not present generated text as legal advice.

**Acceptance:** A freelancer enters a website project brief and receives a usable draft with measurable criteria. Editing or regenerating the draft does not alter any previously signed contract.

### v1.0: Payment integration and freelancer invoicing (deferred)

- FR-26: Optionally integrate an external gateway sandbox after the mock workflow works. Provider availability, registration and KYC requirements must be verified before selection.
- FR-27: For production, use an appropriately authorized payment provider supporting the intended collection and settlement arrangements. Implement authenticated webhooks, reconciliation, failure recovery, refunds and provider onboarding. Do not hold third-party funds in the platform's ordinary bank account or advertise escrow without a valid arrangement.
- FR-28: Allow freelancers to create, preview, issue and download numbered PDF invoices linked to contracts and milestones. Support seller/client details, invoice date, due date, line items, currency, applicable taxes and total; share invoices with clients.
- FR-29: Track draft, issued, partially paid, paid, overdue and void/credited invoice states. Reconcile payments with invoices; never mark an invoice paid merely because a milestone is accepted. Preserve issued invoices and correction history.
- FR-30: Provide payment and invoice histories and receipts for confirmed transactions. Tax treatment, statutory invoice fields, credit-note rules and invoice timing require jurisdiction-specific validation before launch.

**Acceptance:** A freelancer issues an invoice linked to a ₹15,000 milestone. A confirmed provider transaction is reconciled once, updates the invoice balance and creates a receipt. Failed transactions do not mark the invoice paid.

**Release gate:** External sandbox integration is optional; production payments and invoicing are not required to complete the hackathon. The local mock provider remains the default demo path.

## 5. Example user journey

A freelance developer and a retailer agree to a four-week e-commerce website project.

| Milestone | Amount | Example acceptance criterion |
|---|---:|---|
| UI design | ₹10,000 | Approved responsive design screens supplied |
| Frontend | ₹15,000 | Product pages and cart work on agreed screen sizes |
| Backend | ₹15,000 | Product and order APIs pass agreed tests |
| Testing and deployment | ₹10,000 | Application deployed with documented test results |
| **Total** | **₹50,000** | |

1. Freelancer creates a proposal; client requests changes; both sign the revised version inside the platform. The agreement becomes active; either may optionally download its finalized digitally signed PDF. In-app and email notifications confirm execution.
2. Client simulates funding the first milestone; freelancer submits design files; client approves and the mock payment is released.
3. During frontend development, client asks for a wishlist. Freelancer proposes a ₹3,000 amendment with two extra days. Both sign the amendment before additional work starts.
4. If a subsequent submission is rejected unfairly, either party can raise a dispute, review evidence and agree to a split settlement.
5. In later releases, the freelancer may use AI to draft the agreement and issue invoices against milestone obligations with actual payment reconciliation.

## 6. Core business rules and states

| Domain | Main states |
|---|---|
| Agreement | Draft → Negotiating → Awaiting signatures → Accepted → Amended / Terminated; older proposals may be Superseded |
| Milestone | Awaiting funding → In progress → Submitted → Revision requested / Accepted / Disputed / Cancelled |
| Payment | Unfunded → Processing → Secured → Release/refund pending → Released / Refunded / Split settled / Failed |
| Dispute | Open → Negotiating → Settlement proposed → Resolved |
| Invoice (v1.0) | Draft → Issued → Partially paid / Paid / Overdue / Void or credited |

Agreement, milestone and payment states must remain independent. The pre-v0.4 milestone workflow skips simulated funding and must not imply protection. Only authorized transitions are allowed. Disputes block automated settlement. Accepted documents cannot be overwritten. For the fee-free mock ledger: funded amount = held + released + refunded + pending settlement, with no double counting.

## 6A. Implementation contract: approvals, calendar and deadline rules

These rules are normative for the coding agent. Proposed defaults below must be visible in the contract before approval and configurable where indicated. No hidden changes to signed commitments.

### Approval and negotiation (v0.1)

- Publishing a proposal does not implicitly approve it. The author and counterparty each click **Approve** on the same published version. Display consent text directly beside the button: “By approving, I agree to the terms of this version.” No signature drawing, typing, upload, PDF exchange or additional signing ceremony.
- **Propose Change** creates a draft based on the current version. Draft edits do not change the published version. Publishing a counterproposal supersedes the previous pending version and invalidates all pending approvals. Show a field-level diff including price and dates. Either party may withdraw an unsigned proposal; signed agreements require an amendment or termination.
- The second valid approval atomically executes the agreement. Record actor, role, server timestamp, version ID, canonical content hash and consent text/version. Both parties see approval status and the event timeline. A repeated click is idempotent; a stale version returns a conflict and prompts refresh. A user cannot approve on behalf of the other party.
- Generate the downloadable PDF asynchronously from the executed snapshot, once per version. Show document status Pending/Ready/Failed and retry safely. PDF failure never blocks the active contract. The platform certificate attests to the document and recorded approvals, not to personal certificate signatures. Apply the identical approval pattern to amendments, extensions and settlements.

### Calendar and project timeline (v0.1–v0.3)

- Default project timezone: Asia/Kolkata; selectable before agreement execution, then fixed unless amended. Store instants in UTC and calendar dates with the agreed timezone. Server clock is authoritative. Calendar days include weekends and holidays by default; no business-day adjustment in MVP.
- On proposal creation, choose earliest start date, milestone durations in whole calendar days (minimum 1), review windows (default 7 calendar days), revision response windows (default 3 calendar days), and proposal expiry (default 7 calendar days or an explicit earlier deadline). Show projected calendar dates before approval and the latest date/time for approval. Reject inconsistent or impossible schedules, negative durations, overlapping sequential milestones and expiry after a fixed start boundary.
- Default schedule mode is **relative to execution**: the project starts on the later of the agreed earliest start date and the local calendar date of the second approval. For milestone 1, in v0.4 also require confirmed mock funding; if funding is late, actual start is the later of the planned start date and funding date. Approval before the planned start does not start the clock early. Approval on/after the planned date shifts the relative schedule by calendar days; do not silently backdate. Both parties approve this scheduling formula, not an unconditional fixed date.
- Offer an explicitly selected **fixed deadline** mode: both approvals must arrive before the agreed start boundary (local midnight at start date); if not, the proposal expires and parties must propose revised dates. Late funding or upstream delay flags schedule risk; fixed deadlines never silently shift. Require a mutually approved extension to change them. For MVP use the relative mode as the default.
- Relative sequential milestones start no earlier than the day after the preceding planned delivery date, and no earlier than the local date of prerequisite acceptance and required funding. Early completion does not pull forward later milestones automatically. Late prerequisites shift only dependent, not-yet-started relative milestones. Current milestone deadlines and historical baselines are not rewritten. Show original plan, current forecast, actual start/end, and reason for each shift. Review and revision time can extend the projected project finish; displayed forecast is not a guaranteed date.
- Day 1 is the local start date. A duration of N calendar days has inclusive due date startDate + (N − 1) days; deadline is exclusive midnight at the start of the following local day. Before start show Not started / Day 0; during execution show Day min(N, calendarDateDifference(today,start)+1) of N; after deadline show Overdue by calendar days, starting at 1 on the first late date. Elapsed days derive from dates, never from a counter incremented by cron. Refresh at local midnight or next fetch. Completed milestones retain actual completion date and final elapsed duration. Display date, timezone, countdown and schedule status on both dashboards.
- Example: planned start Dec 10, duration 5 days, approval Dec 8 => Day 1 Dec 10, Day 2 Dec 11, Day 5 Dec 14, deadline Dec 15 00:00 IST. Approval Dec 12 in relative mode => Day 1 Dec 12, due Dec 16, deadline Dec 17 00:00 IST. In fixed mode the same late approval is rejected. If funding arrives Dec 13 in relative mode, Day 1 Dec 13 and due Dec 17. These are illustrative dates, not event deadlines.

### Submission, review and delay rules (v0.2)

- Accept submissions only from the authorized freelancer for an active milestone. Store immutable submission versions. Submission at or after the exclusive delivery deadline is late but may still be accepted; notify both parties and preserve lateness history. No automatic cancellation or refund for late delivery. Client may request an extension, propose cancellation or raise a dispute.
- Valid submission starts a review clock: default N calendar days, with exclusive deadline at the same local wall-clock time N calendar days after submission (not the original delivery deadline). Display the exact instant and countdown. Invalid/incomplete upload does not start review. A submission cannot be silently replaced while under review; replacement requires an agreed correction or authorized withdrawal, preserving history.
- Client actions: Approve, Request Revision, Propose Change, or Raise Dispute. Approve applies to the current submission and mandatory acceptance criteria only. In-scope revision must cite criteria or an included discretionary revision allowance; out-of-scope changes use amendments and do not stop the review clock. A correction request received before review expiry closes that review round and starts the agreed revision response window. Valid resubmission starts a fresh full review window. Corrections do not consume discretionary allowances; discretionary rounds do. Repeated or contested corrections may escalate to dispute; never force acceptance merely because allowance is exhausted.
- At review expiry, auto-accept only if the executed contract explicitly permits it and the valid current submission has no outstanding correction, dispute or agreed hold. Otherwise mark Review overdue and notify both; no payment release. Auto-accept is a system event, not a fabricated client approval. At the exact deadline, normal review/revision actions lose eligibility; a dispute submitted before expiry blocks auto-accept. A later dispute follows post-acceptance resolution rules and does not reverse completed settlement automatically.
- An open dispute freezes automated acceptance and settlement and records remaining review/revision time. Delivery lateness history remains visible; no implied extension of delivery deadlines. On mutual resolution, either close the milestone or resume the paused clock using recorded remaining time and a signed extension if delivery dates change. Pending amendments alone never pause clocks. Cancellation requires mutual approval or an explicitly agreed authorized rule; completed obligations remain intact.

### Deadline execution and notification requirements (v0.1–v0.4)

- Persist proposal expiry, milestone start/delivery, review, revision and reminder due instants; use deadline generation/version identifiers to invalidate superseded jobs. Process due jobs using a protected scheduled Next.js Route Handler and transactional database locks or compare-and-swap. Process overdue jobs after outages; record effective due time separately from actual processing time. Never rely on browser timers or job punctuality for authorization.
- Every mutation checks authoritative time and current version inside the transaction. If a job has not run yet, apply the same deadline eligibility rules on request; serialize conflicting approval, expiry, submission and dispute operations. Duplicate jobs cannot double-accept, notify or settle. Use unique event keys and transactional outbox. Demo clock is isolated per demo workspace, forward-only except reset, and drives both UI and server checks.
- Send in-app and email notifications for proposal awaiting approval, proposal changes, expiry, mutual approval, start, approaching delivery/review/revision deadline (default 24 hours before), missed deadlines, resubmission, schedule shifts, amendments and dispute pause/resume. Overdue reminder defaults to once per local day while actionable, not once per page load. Skip obsolete reminders and notify only relevant authorized parties. Persist delivery attempts and retry failures; workflow state must remain correct even if email fails.

### Required acceptance tests for coding agent

| ID | Scenario | Expected result |
|---|---|---|
| AT-01 | One party approves, then counterproposal published | Both approvals required on new version; old consent retained for audit |
| AT-02 | Simultaneous approvals, duplicate clicks, stale tab | Exactly one execution and one document job; stale version rejected |
| AT-03 | Approval before planned start | Day 0 until start; Day 1 on start; no premature work clock |
| AT-04 | Late approval in relative/fixed modes | Relative plan shifts by agreed formula; fixed proposal expires |
| AT-05 | Approval exactly at expiry | Rejected; no execution even if expiry job delayed |
| AT-06 | Midnight, month/year rollover, leap day and timezone change of viewer | Agreed project timezone controls dates; day count remains correct |
| AT-07 | Scheduler offline for 3 days | Correct day count immediately; overdue jobs catch up once |
| AT-08 | Late funding / prior milestone acceptance | Dependent relative dates shift; fixed dates flagged, not overwritten |
| AT-09 | Submission just before / at delivery deadline | First on time; second late; timestamps preserved |
| AT-10 | Valid correction, resubmission, exhausted revision allowance | Fresh review clock; defects still correctable; no forced acceptance |
| AT-11 | Out-of-scope change during review | No automatic pause or extension; amendment required |
| AT-12 | Dispute immediately before review expiry; duplicate expiry jobs | No automatic acceptance/release; duplicate jobs harmless |
| AT-13 | Review expires with auto-accept enabled/disabled | Eligible acceptance once / overdue notification only |
| AT-14 | Extension approved versus merely proposed | Only approved extension changes applicable deadline; stale jobs ignored |
| AT-15 | PDF generation or email fails | Approval remains effective; retry does not duplicate artifact or logical event |
| AT-16 | Unauthorized participant or demo clock manipulation | Denied; no workflow or timestamp modification |
| AT-17 | Dispute resolution resumes review | Remaining time restored; no retroactive rewriting of delivery history |

## 7. Success measures

These are proposed release targets, not observed results.

| Metric | Target / verification |
|---|---|
| Core workflow completion | 100% of scripted happy-path scenarios pass |
| Contract creation usability | At least 4 of 5 pilot users create and share a proposal within 5 minutes |
| Signed PDF integrity | 100% of mutually signed agreements and amendments produce verifiable downloadable PDFs; altered documents fail verification |
| Platform-only workflow | All core end-to-end scenarios pass without downloading, uploading or emailing signed PDFs |
| Digital signature integrity | Repeated downloads return identical bytes; cryptographic validation detects altered signed content |
| Notification reliability | All scripted event/recipient/channel cases pass; in-app notifications visible within 5 seconds and email jobs attempted within 2 minutes under demo conditions; retries do not create duplicate logical notifications |
| Version correctness | 100% of stale-signature and unauthorized amendment tests rejected |
| Delivery and review | All scripted acceptance, correction and timeout scenarios pass |
| Approval and calendar correctness | All AT-01 through AT-17 pass, including boundary times, delayed jobs and schedule shifts |
| Scope protection | No unsigned change request modifies accepted commitments |
| Dispute safety | Zero automated settlements while a valid dispute is open |
| Mock financial integrity | Zero duplicate payouts and zero ledger imbalances across retry and concurrency tests |
| Access control | All cross-project unauthorized access tests rejected |
| AI draft quality (v0.5) | At least 8 of 10 sample drafts contain required structured fields and usable criteria after review |
| Invoice reconciliation (v1.0) | All scripted confirmed, partial, duplicate and failed payment cases reconcile correctly |

Post-launch metrics: signed-contract conversion, median time to acceptance, dispute rate, repeat engagements and invoice collection time. Establish baselines before setting commercial targets.

## 8. Engineering and non-functional requirements

- Full-stack framework: Next.js App Router with TypeScript for the entire application, including frontend, backend, authentication integration and business logic.
- Server layer: React Server Components for server-rendered reads, Server Actions for authenticated mutations, and Route Handlers for APIs, file access, document downloads, scheduled jobs and future payment webhooks. Keep domain logic in reusable server-only modules.
- Proposed supporting dependencies: Supabase for DB and Authentication and Mailing; Tailwind CSS for styling; Supabase private S3-compatible object storage for files; generation; a compatible CMS/PDF signing library (proposed @signpdf) and protected certificate/key material for cryptographic PDF signatures; Node.js crypto for document hashing. Transactional email through a configurable provider adapter or SMTP, with a local test adapter.
- Background processing: persist deadline, document-generation and notification delivery jobs in PostgreSQL; process them through protected Next.js Route Handlers triggered by the deployment scheduler. Use transactional job claims and idempotent retries; do not rely on in-memory timers or work continuing after a request ends.
- Deployment: a single Next.js application using the Node.js runtime for database, PDF and cryptographic operations, with managed PostgreSQL and private object storage. AI and external payment integrations, when introduced, run through the same Next.js server layer.
- Modular monolith with contract/signing, milestone, delivery, change request, dispute, audit, deadline, notification and payment modules; add AI and invoicing modules later.
- Core entities: users, projects, project_members, agreement_versions, agreement_approvals, signed_documents, milestonpdf-lib for server-side PDF es, acceptance_criteria, submissions, submission_files, revision_requests, change_requests, disputes, dispute_evidence, settlement_proposals, settlement_approvals, payment_transactions, ledger_entries, scheduled_jobs, milestone_schedule_history, deadline_events, notifications, notification_preferences, notification_outbox, email_delivery_attempts and audit_events. Add invoices and invoice_items in v1.0.
- Security: backend project-level authorization, private file storage, expiring access links, secure sessions, input and upload validation, encryption in transit and secrets outside source control.
- Reliability: transactional state changes, concurrency protection, idempotent jobs and events, append-only audit records and recoverable PDF generation. No duplicate finalization or settlement on retries. Protect signing keys, never expose them to clients, and separate notification delivery from workflow state transitions. Restrict notification content to authorized recipients; avoid sensitive attachments in email.
- Testing: Vitest unit tests for state transitions, integration tests for signing and ledger consistency, adversarial authorization/concurrency tests and Playwright end-to-end journeys.
- Proposed performance target: p95 under 500 ms for ordinary API reads/writes under a small demo load (10 concurrent users), excluding uploads, PDF generation and AI calls.

## 9. Hackathon delivery plan (proposed 14 days)

| Days | Deliverable |
|---|---|
| 1–2 | Requirements, user flows, state machines, architecture and schema |
| 3–5 | v0.1: authentication, negotiation, in-app signing, digitally signed PDF export and notification foundation |
| 6–7 | v0.2: milestone submissions, revisions, review deadlines and notification triggers |
| 8–9 | v0.3: signed amendments, disputes and evidence export |
| 10–11 | v0.4: mock funding, ledger, settlement and demo clock |
| 12–14 | Security tests, deployment, demo walkthrough and documentation |

Capture Codex usage throughout: requirement refinement, architecture decisions, implementation, test generation, adversarial review, debugging and deployment. Keep a record of prompts, model/reasoning choices and verified outcomes for judging. AI contract creation is a stretch goal only after the P0 workflow is stable.

## 10. Out of scope and open decisions

**Out of scope for the hackathon:** Real-money custody, production payment onboarding, production invoicing, international payments, freelancer marketplace, binding arbitration, time tracking, full accounting and tax automation.

**Assumptions and decisions to validate:** India-focused INR demo; sequential milestones; two contracting parties; mediator proposes rather than imposes settlements; authenticated in-app electronic consent plus a platform certificate-based PDF signature; independently trusted signer certificates deferred; local mock payments before any external gateway; 14-day schedule based on the supplied proposal, not a confirmed event deadline. Supporting library choices (Prisma, Auth.js, Tailwind CSS, pdf-lib), storage and hosting providers are proposed rather than mandated; scheduler availability must be verified for the chosen deployment. The final product name, legal jurisdiction, signature assurance requirements, payment provider, invoice tax rules, cancellation terms and retention policy remain open.

**Source:** Supplied freelance engagement platform proposal, with user-requested changes prioritizing platform-native workflows, optional digitally signed contract downloads, in-app and email notifications, and deferring AI drafting, payment integration and invoicing. Release boundaries, quantitative targets and the sequencing above are proposed product decisions.
