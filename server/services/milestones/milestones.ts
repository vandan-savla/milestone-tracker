import "server-only"
import type { z } from "zod"
import type { review_input, submission_input } from "../../schemas/requests"
import type { UserClient } from "../database/session_client"
import { ApiError } from "@/server/api_error"
import { admin_client, read_data, write_data } from "../database/data_api"
import { resolve_artifacts } from "./uploads"

const columns =
  "id,agreement_id,project_id,position,title,deliverables,amount_minor,duration_days,details,criteria,required_artifacts,revision_allowance,revisions_used,state,baseline_start_date,forecast_start_date,delivery_deadline_at,schedule_at_risk,review_due_at,revision_due_at,actual_started_at,accepted_at"

export async function list_milestones(client: UserClient, project: string) {
  return (
    read_data(
      await client
        .from("milestones")
        .select(columns)
        .eq("project_id", project)
        .order("position")
    ) ?? []
  )
}

export async function get_milestone(
  client: UserClient,
  project: string,
  milestone: string
) {
  const row = read_data(
    await client
      .from("milestones")
      .select(`${columns},schedule_log,submissions`)
      .eq("project_id", project)
      .eq("id", milestone)
      .maybeSingle()
  )
  if (!row) throw new ApiError(404, "not_found", "Milestone not found")
  return row
}

export async function submit_milestone(
  project: string,
  milestone: string,
  actor: string,
  input: z.output<typeof submission_input>
) {
  const artifacts = await resolve_artifacts(project, milestone, input.artifacts)
  return write_data<string>(
    await admin_client().rpc("api_submit_milestone", {
      p_project: project,
      p_milestone: milestone,
      p_actor: actor,
      p_note: input.note,
      p_files: artifacts,
    })
  )
}

export async function review_submission(
  project: string,
  milestone: string,
  submission: string,
  actor: string,
  input: z.output<typeof review_input>
) {
  const state = write_data<string>(
    await admin_client().rpc("api_review_submission", {
      p_project: project,
      p_milestone: milestone,
      p_submission: submission,
      p_actor: actor,
      p_action: input.action,
      p_decisions: input.decisions,
      p_feedback: input.feedback ?? null,
      p_partial_amount:
        input.action === "partial_proposal" ? input.partialAmountMinor : null,
    })
  )
  return { state }
}
