import type { z } from "zod"
import type * as schema from "@/server/schemas/responses"
import type { agreement_input } from "@/server/schemas/requests"

export type Project = z.infer<typeof schema.project_response>["data"]
export type Agreement = z.infer<typeof schema.agreement_response>["data"]
export type AgreementTerms = z.output<typeof agreement_input>["terms"]
export type Milestone = z.infer<typeof schema.milestone_response>["data"]
export type Notification = z.infer<typeof schema.notification_response>["data"]
export type Profile = z.infer<typeof schema.profile_response>["data"]

export type PlanOffer = z.infer<typeof schema.plan_response>["data"][number]
