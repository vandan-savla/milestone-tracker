import "server-only"
import { admin_client, write_data } from "../database/data_api"

export type Consent = {
  user_id: string
  role: "freelancer" | "client"
  name: string
  approved_at: string
  content_hash: string
  consent_version: number
  consent_text: string
}

export type PdfJob = {
  project_id: string
  id: string
  canonical_terms: string
  content_hash: string
  freelancer_consent: Consent
  client_consent: Consent
  executed_at: string
  pdf_lease_token: string
}

export async function claim_pdf_jobs() {
  return write_data<PdfJob[]>(await admin_client().rpc("api_claim_pdf_work"))
}

export async function record_pdf(
  job: PdfJob,
  byteCount: number,
  hash: string,
  fingerprint: string
) {
  return write_data<boolean>(
    await admin_client().rpc("api_record_signed_pdf", {
      p_project: job.project_id,
      p_version: job.id,
      p_token: job.pdf_lease_token,
      p_byte_count: byteCount,
      p_hash: hash,
      p_certificate: fingerprint,
    })
  )
}

export async function fail_pdf(job: PdfJob, code: string) {
  return write_data<boolean>(
    await admin_client().rpc("api_fail_pdf_work", {
      p_project: job.project_id,
      p_version: job.id,
      p_token: job.pdf_lease_token,
      p_error: code,
    })
  )
}
