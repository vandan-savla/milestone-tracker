import "server-only"
import type { z } from "zod"
import type { agreement_input } from "../../schemas/requests"
import type { UserClient } from "../database/session_client"
import { ApiError } from "@/server/api_error"
import { admin_client, read_data, write_data } from "../database/data_api"

const summary =
  "id,project_id,version,based_on_id,authored_by,state,expires_at,published_at,state_changed_at,executed_at,pdf_state,created_at"
const columns =
  `${summary},terms,earliest_start_date,schedule_mode,review_days,revision_days,auto_accept,canonical_terms,content_hash,freelancer_consent,client_consent,pdf_metadata` as const

export async function list_agreements(
  client: UserClient,
  projectId: string,
  limit: number,
  before?: number
) {
  let query = client
    .from("agreements")
    .select(summary)
    .eq("project_id", projectId)
    .order("version", { ascending: false })
    .limit(limit + 1)
  if (before !== undefined) query = query.lt("version", before)
  const rows = read_data(await query) ?? []
  const items = rows.slice(0, limit)
  return {
    items,
    nextCursor: rows.length > limit ? items.at(-1)?.version : null,
  }
}

export async function get_agreement(
  client: UserClient,
  projectId: string,
  agreementId: string
) {
  const row = read_data(
    await client
      .from("agreements")
      .select(columns)
      .eq("project_id", projectId)
      .eq("id", agreementId)
      .maybeSingle()
  )
  if (!row) throw new ApiError(404, "not_found", "Agreement version not found")
  const { content_hash, ...values } = row
  const contentHash =
    typeof content_hash === "string" && content_hash.startsWith("\\x")
      ? content_hash.slice(2)
      : content_hash
  return { ...values, contentHash }
}

export async function require_agreement_access(
  client: UserClient,
  projectId: string,
  agreementId: string
) {
  const agreement = read_data(
    await client
      .from("agreements")
      .select("id,plan_position")
      .eq("project_id", projectId)
      .eq("id", agreementId)
      .maybeSingle()
  )
  if (!agreement)
    throw new ApiError(404, "not_found", "Agreement version not found")
}

export async function save_draft(
  project: string,
  actor: string,
  input: z.output<typeof agreement_input>,
  agreementId?: string
) {
  return write_data<string>(
    await admin_client().rpc("api_save_agreement_draft", {
      p_project: project,
      p_actor: actor,
      p_terms: input.terms,
      p_start: input.earliestStartDate,
      p_expiry: input.expiresAt,
      p_mode: input.scheduleMode,
      p_review_days: input.reviewDays,
      p_revision_days: input.revisionDays,
      p_auto_accept: input.autoAccept,
      p_draft: agreementId ?? null,
    })
  )
}

export async function publish_agreement(
  project: string,
  version: string,
  actor: string
) {
  const contentHash = write_data<string>(
    await admin_client().rpc("api_publish_agreement", {
      p_project: project,
      p_version: version,
      p_actor: actor,
    })
  )
  return { contentHash }
}

export async function approve_agreement(
  project: string,
  version: string,
  actor: string,
  hash: string
) {
  const state = write_data<string>(
    await admin_client().rpc("api_approve_agreement", {
      p_project: project,
      p_version: version,
      p_hash: hash,
      p_actor: actor,
    })
  )
  return { state }
}

export async function withdraw_agreement(
  project: string,
  version: string,
  actor: string
) {
  const withdrawn = write_data<boolean>(
    await admin_client().rpc("api_withdraw_agreement", {
      p_project: project,
      p_version: version,
      p_actor: actor,
    })
  )
  if (!withdrawn)
    throw new ApiError(
      409,
      "conflict",
      "Only an active, unsigned proposal can be withdrawn"
    )
  return { withdrawn }
}
