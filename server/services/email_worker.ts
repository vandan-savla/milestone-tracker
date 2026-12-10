import "server-only"
import nodemailer from "nodemailer"
import { ApiError } from "@/server/http"
import { admin_client } from "@/server/models/database"
import {
  claim_email_jobs,
  finish_email_job,
  type EmailJob,
  type EmailOutcome,
} from "@/server/models/email_jobs"
async function _recipient(job: EmailJob) {
  if (!job.recipient_user_id) return null
  const { data, error } = await admin_client().auth.admin.getUserById(
    job.recipient_user_id
  )
  if (error && error.status !== 404) throw error
  const user = data?.user
  return user?.email_confirmed_at ? user.email : null
}

export async function process_email_jobs() {
  if (!["smtp", "preview"].includes(process.env.MAIL_TRANSPORT ?? ""))
    throw new ApiError(
      503,
      "email_not_configured",
      "Transactional email is disabled"
    )
  const preview = process.env.MAIL_TRANSPORT === "preview"
  const smtpUrl = process.env.SMTP_URL
  const from = process.env.MAIL_FROM
  const appUrl = process.env.APP_URL
  if (!from || !appUrl || (!preview && !smtpUrl))
    throw new ApiError(
      503,
      "email_not_configured",
      "Transactional email is not configured"
    )

  const app = new URL(appUrl)
  const mailer = preview
    ? nodemailer.createTransport({ jsonTransport: true })
    : nodemailer.createTransport({
        url: smtpUrl,
        requireTLS: true,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      })
  const jobs = await claim_email_jobs()
  const results = await Promise.all(
    jobs.map(async (job) => {
      let outcome: EmailOutcome = "sent"
      let code: string | undefined
      try {
        const to = await _recipient(job)
        if (!to) {
          outcome = "skipped"
        } else {
          const link = new URL(`/api/projects/${job.project_id}`, app)
          await mailer.sendMail({
            from,
            to,
            subject: job.title,
            text: `${job.title}\n\nOpen Milestone Tracker to continue:\n${link.href}\n`,
            messageId: `<milestone-notice-${job.id}@${app.hostname}>`,
          })
        }
      } catch (error) {
        const smtpCode =
          error && typeof error === "object" && "responseCode" in error
            ? Number(error.responseCode)
            : 0
        outcome = smtpCode >= 500 && smtpCode < 600 ? "failed" : "retry"
        code = outcome === "failed" ? "mail_rejected" : "mail_delivery_failed"
      }
      try {
        return (await finish_email_job(job, outcome, code))
          ? outcome
          : "lease_lost"
      } catch {
        return "unrecorded"
      }
    })
  )
  return {
    mode: preview ? "preview" : "smtp",
    claimed: jobs.length,
    results,
  }
}
