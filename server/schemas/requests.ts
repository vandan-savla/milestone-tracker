import { z } from "zod"

export const uuid = z.uuid()
export const display_name = z.string().trim().min(1).max(120)
const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .meta({ format: "email" })
const title = z.string().trim().min(1).max(200)
const description = z.string().trim().max(10_000)
const details = z.record(z.string(), z.unknown())
const timezone = z
  .string()
  .max(100)
  .refine((name) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: name })
      return true
    } catch {
      return false
    }
  }, "Use a valid IANA timezone")

export const sign_up_input = z.strictObject({
  email,
  password: z.string().min(8).max(128),
  displayName: display_name,
})
export const sign_in_input = z
  .strictObject({
    email,
    password: z
      .string()
      .min(1)
      .max(128)
      .meta({ format: "password", writeOnly: true }),
  })
  .meta({
    examples: [{ email: "user@example.com", password: "your-password" }],
  })
export const profile_input = z
  .strictObject({
    displayName: display_name.optional(),
    emailReminders: z.boolean().optional(),
  })
  .refine(
    (value) =>
      value.displayName !== undefined || value.emailReminders !== undefined
  )
  .meta({ minProperties: 1 })
export const project_role = z.enum(["client", "freelancer"])
export const project_state = z.enum(["draft", "active", "completed", "closed"])
export const project_lifecycle_input = z.strictObject({
  action: z.enum(["close", "reopen"]),
  updatedAt: z.iso.datetime({ offset: true }),
})
export const delete_project_input = z.strictObject({
  updatedAt: z.iso
    .datetime({ offset: true })
    .describe("The current updated_at value from the project."),
})

export const plan_terms = z.strictObject({
  title,
  deliverables: description.min(1),
  amount_minor: z.number().int().nonnegative(),
  start_date: z.iso.date(),
  duration_days: z.number().int().min(1).max(3660),
  acceptance_criteria: z
    .array(z.string().trim().min(1).max(1000))
    .min(1)
    .max(20)
    .optional(),
  exclusions: z.array(z.string().trim().min(1).max(1000)).max(20).optional(),
  revision_allowance: z.number().int().min(0).max(20).optional(),
  review_days: z.number().int().min(1).max(30).optional(),
  proposal_note: z.string().trim().max(3000).optional(),
})
export const plan_action_input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum(["revise", "counter"]),
    versions: z.array(uuid).length(1),
    terms: plan_terms,
  }),
  z.strictObject({
    action: z.enum(["append", "propose"]),
    versions: z.array(uuid).max(99),
    terms: plan_terms,
  }),
  z.strictObject({
    action: z.enum(["send", "approve"]),
    versions: z.array(uuid).min(1).max(100),
  }),
])
export const create_project_input = z
  .strictObject({
    title,
    summary: description.default(""),
    role: project_role.default("freelancer"),
    sendProposal: z.boolean().default(false),
    milestones: z
      .array(plan_terms)
      .min(1)
      .max(100)
      .optional()
      .describe(
        "Initial milestone drafts in delivery order. Amounts use the project's minor currency units."
      ),
    details: details.default({}),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default("INR"),
    timezone: timezone.default("Asia/Kolkata"),
  })
  .refine((input) => !input.sendProposal || Boolean(input.milestones?.length), {
    path: ["milestones"],
    message: "Add a milestone before sending terms",
  })
  .meta({
    examples: [
      {
        title: "Storefront refresh",
        role: "client",
        sendProposal: true,
        summary: "Update checkout and catalogue pages",
        details: { platform: "Next.js" },
        currency: "INR",
        timezone: "Asia/Kolkata",
        milestones: [
          {
            title: "Checkout prototype",
            deliverables: "A working checkout preview URL",
            amount_minor: 150000,
            start_date: "2027-01-12",
            duration_days: 5,
          },
        ],
      },
      { title: "Website redesign" },
    ],
  })
export const update_project_input = z.strictObject({
  title,
  summary: description,
  details,
})
export const invitation_input = z.strictObject({ email })
export const redemption_input = z.strictObject({
  token: z.union([uuid, z.string().regex(/^[A-Za-z0-9_-]{43}$/)]),
})
export const notification_id = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  .refine((value) => value.length < 19 || value <= "9223372036854775807")

const criterion_key = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)
const criterion = z.strictObject({
  key: criterion_key,
  description: z.string().trim().min(1).max(1000),
  mandatory: z.boolean().default(true),
})
const milestone_input = z
  .strictObject({
    title,
    deliverables: description.min(1),
    amount_minor: z.number().int().nonnegative(),
    duration_days: z.number().int().min(1).max(3660),
    revision_allowance: z.number().int().nonnegative().default(0),
    required_artifacts: z.array(title).max(50).default([]),
    details: details.default({}),
    criteria: z.array(criterion).max(100),
  })
  .refine(
    (value) =>
      new Set(value.criteria.map(({ key }) => key)).size ===
      value.criteria.length,
    "Criterion keys must be unique"
  )

export const agreement_input = z.strictObject({
  terms: z
    .object({
      scope: z.string().trim().min(1).max(50_000),
      exclusions: z
        .array(z.string().trim().min(1).max(1000))
        .max(100)
        .default([]),
      milestones: z.array(milestone_input).min(1).max(100),
    })
    .catchall(z.unknown()),
  earliestStartDate: z.iso.date(),
  expiresAt: z.iso.datetime({ offset: true }),
  scheduleMode: z.enum(["relative", "fixed"]).default("relative"),
  reviewDays: z.number().int().min(1).max(365).default(7),
  revisionDays: z.number().int().min(1).max(365).default(3),
  autoAccept: z.boolean().default(false),
})
export const approval_input = z.strictObject({
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
})
const artifact_fields = {
  name: title,
  criterion_keys: z.array(criterion_key).max(100).default([]),
}
export const submission_input = z.strictObject({
  note: description.default(""),
  artifacts: z
    .array(
      z.union([
        z.strictObject({
          ...artifact_fields,
          external_url: z.url({ protocol: /^https?$/ }).max(2048),
        }),
        z.strictObject({ ...artifact_fields, upload_id: uuid }),
      ])
    )
    .min(1)
    .max(50),
})
const review_decisions = z
  .record(criterion_key, z.enum(["satisfied", "defect"]))
  .default({})
const feedback = description.min(1)

export const review_input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("accept"),
    decisions: review_decisions,
    feedback: feedback.optional(),
  }),
  z.strictObject({
    action: z.enum(["defect", "discretionary"]),
    decisions: review_decisions,
    feedback,
  }),
  z.strictObject({
    action: z.literal("partial_proposal"),
    decisions: review_decisions,
    feedback,
    partialAmountMinor: z.number().int().nonnegative(),
  }),
])
