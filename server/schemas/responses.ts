import { z } from "zod"
import { project_state, uuid } from "./requests"

function _response<T extends z.ZodType>(data: T) {
  return z.object({ data })
}

const timestamp = z.iso.datetime({ offset: true })
const date = z.iso.date()
const hash = z.string().regex(/^[a-f0-9]{64}$/)
const nonnegative_integer = z.number().int().nonnegative()
const fields = z.record(z.string(), z.unknown())

const profile = z.object({
  user_id: uuid,
  display_name: z.string(),
  email_reminders: z.boolean(),
  created_at: timestamp,
})
export const id_response = _response(z.object({ id: uuid }))
export const profile_response = _response(profile)
export const session_response = _response(
  z.object({
    user: z.object({ id: uuid, email: z.email() }),
    profile,
  })
)
export const signup_response = _response(
  z.object({ accepted: z.literal(true) })
)
export const signout_response = _response(
  z.object({ signedOut: z.literal(true) })
)

const project = z.object({
  id: uuid,
  freelancer_user_id: uuid.nullable(),
  created_by: uuid,
  client_user_id: uuid.nullable(),
  participants: z
    .object({
      client: z.string().nullable(),
      freelancer: z.string().nullable(),
    })
    .describe(
      "Display names of the assigned project participants. An open seat is null."
    ),
  title: z.string(),
  summary: z.string(),
  details: fields,
  currency: z.string().regex(/^[A-Z]{3}$/),
  timezone: z.string(),
  state: project_state,
  plan_versions: z.array(uuid),
  planned_start_date: date.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
  total_amount_minor: z
    .string()
    .regex(/^[0-9]+$/)
    .describe(
      'Sum of current milestone plan amounts (including drafts), or execution milestone amounts for legacy agreements, in the project currency\'s minor units. A draft without milestones has "0".'
    ),
})
export const project_response = _response(project)
export const project_lifecycle_response = _response(
  z.object({ state: z.enum(["closed", "completed"]) })
)
export const project_list_response = _response(
  z.object({
    items: z.array(project),
    nextCursor: uuid.nullable(),
  })
)
export const invite_response = _response(
  z.object({
    id: uuid,
    token: uuid,
    expiresAt: timestamp,
    url: z.url(),
  })
)
export const redeem_response = _response(z.object({ projectId: uuid }))

const agreement_summary = z.object({
  id: uuid,
  project_id: uuid,
  version: z.number().int().positive(),
  based_on_id: uuid.nullable(),
  authored_by: uuid,
  state: z.enum([
    "draft",
    "published",
    "superseded",
    "withdrawn",
    "expired",
    "executed",
  ]),
  expires_at: timestamp,
  published_at: timestamp.nullable(),
  state_changed_at: timestamp,
  executed_at: timestamp.nullable(),
  pdf_state: z.enum(["pending", "rendering", "ready", "failed"]).nullable(),
  created_at: timestamp,
})
const consent = z.object({
  user_id: uuid,
  role: z.enum(["freelancer", "client"]),
  name: z.string(),
  approved_at: timestamp,
  content_hash: hash,
  consent_version: z.number().int(),
  consent_text: z.string(),
})
export const agreement_response = _response(
  agreement_summary.extend({
    terms: fields,
    earliest_start_date: date,
    schedule_mode: z.enum(["relative", "fixed"]),
    review_days: z.number().int(),
    revision_days: z.number().int(),
    auto_accept: z.boolean(),
    canonical_terms: z.string().nullable(),
    contentHash: hash.nullable(),
    freelancer_consent: consent.nullable(),
    client_consent: consent.nullable(),
    pdf_metadata: fields.nullable(),
  })
)
export const agreement_list_response = _response(
  z.object({
    items: z.array(agreement_summary),
    nextCursor: z.number().int().nullable(),
  })
)
export const publish_response = _response(z.object({ contentHash: hash }))
export const approve_response = _response(
  z.object({ state: z.enum(["published", "executed"]) })
)
export const withdraw_response = _response(
  z.object({ withdrawn: z.literal(true) })
)

const signed_download = z.object({
  url: z.url(),
  expiresIn: z.number().int().positive(),
  sha256: hash,
})
export const document_response = _response(
  signed_download.extend({ certificateFingerprint: hash })
)
export const file_response = _response(signed_download)
export const upload_response = _response(
  z.object({ upload_id: uuid, sha256: hash, byte_count: nonnegative_integer })
)

const milestone = z.object({
  id: uuid,
  project_id: uuid,
  agreement_id: uuid,
  position: z.number().int().positive(),
  title: z.string(),
  deliverables: z.string(),
  amount_minor: nonnegative_integer,
  duration_days: z.number().int().positive(),
  details: fields,
  criteria: z.array(
    z.object({
      key: z.string(),
      description: z.string(),
      mandatory: z.boolean().optional(),
    })
  ),
  required_artifacts: z.array(z.string()),
  revision_allowance: nonnegative_integer,
  revisions_used: nonnegative_integer,
  state: z.enum([
    "not_started",
    "in_progress",
    "submitted",
    "revision_requested",
    "review_overdue",
    "accepted",
  ]),
  baseline_start_date: date,
  forecast_start_date: date,
  delivery_deadline_at: timestamp,
  schedule_at_risk: z.boolean(),
  review_due_at: timestamp.nullable(),
  revision_due_at: timestamp.nullable(),
  actual_started_at: timestamp.nullable(),
  accepted_at: timestamp.nullable(),
})
export const milestone_list_response = _response(z.array(milestone))
export const milestone_response = _response(
  milestone.extend({
    schedule_log: z.array(fields),
    submissions: z.array(
      z.object({
        id: uuid,
        version: z.number().int().positive(),
        submitted_by: uuid,
        submitted_at: timestamp,
        note: z.string(),
        files: z.array(fields),
        review: fields,
        delivery_deadline_at: timestamp,
        is_late: z.boolean(),
      })
    ),
  })
)
export const review_response = _response(
  z.object({
    state: z.enum(["open", "revision_requested", "accepted"]),
  })
)

const notification = z.object({
  id: z.string(),
  project_id: uuid,
  event_key: z.string(),
  title: z.string(),
  created_at: timestamp,
  read_at: timestamp.nullable(),
})
export const notification_response = _response(notification)
export const notification_list_response = _response(
  z.object({
    items: z.array(notification),
    nextCursor: z.string().nullable(),
    unreadCount: nonnegative_integer,
  })
)
export const marked_read_response = _response(
  z.object({ updated: nonnegative_integer })
)

export const deadline_response = _response(
  z.object({
    candidates: nonnegative_integer,
    processed: nonnegative_integer,
    failed: nonnegative_integer,
  })
)
export const pdf_jobs_response = _response(
  z.object({
    claimed: nonnegative_integer,
    results: z.array(z.string()),
  })
)
export const email_jobs_response = _response(
  z.object({
    mode: z.enum(["smtp", "preview"]),
    claimed: nonnegative_integer,
    results: z.array(z.string()),
  })
)

export const plan_response = _response(
  z.array(
    agreement_summary
      .pick({
        id: true,
        version: true,
        state: true,
        authored_by: true,
        expires_at: true,
      })
      .extend({
        plan_position: z.number().int().positive(),
        earliest_start_date: date,
        review_days: z.number().int(),
        terms: z.object({
          scope: z.string(),
          proposal_note: z.string().optional(),
          exclusions: z.array(z.string()),
          milestones: z.array(
            z.object({
              title: z.string(),
              deliverables: z.string(),
              amount_minor: nonnegative_integer,
              duration_days: z.number().int().positive(),
              criteria: z.array(fields),
              required_artifacts: z.array(z.string()),
              revision_allowance: nonnegative_integer,
              details: fields,
            })
          ),
        }),
      })
  )
)
