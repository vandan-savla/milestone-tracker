import "server-only"
import { admin_client, write_data } from "../database/data_api"

export type EmailJob = {
  id: string
  project_id: string
  title: string
  recipient_user_id: string | null
  email_lease_token: string
}

export type EmailOutcome = "sent" | "retry" | "failed" | "skipped"

export async function claim_email_jobs() {
  return write_data<EmailJob[]>(
    await admin_client().rpc("api_claim_email_work")
  )
}

export async function finish_email_job(
  job: EmailJob,
  outcome: EmailOutcome,
  code?: string
) {
  return write_data<boolean>(
    await admin_client().rpc("api_finish_email_work", {
      p_notice: job.id,
      p_token: job.email_lease_token,
      p_outcome: outcome,
      p_error: code ?? null,
    })
  )
}
