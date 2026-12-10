import "server-only"
import { createHash } from "node:crypto"
import { claim_pdf_jobs, fail_pdf, record_pdf } from "@/server/models/pdf_jobs"
import { private_bucket } from "@/server/models/storage"
import { agreement_pdf_path } from "./documents"
import { load_signing_certificate, sign_agreement_pdf } from "./pdf_signing"

export async function process_pdf_jobs() {
  const certificate = load_signing_certificate()
  const bucket = private_bucket()
  const jobs = await claim_pdf_jobs()
  const results = []
  for (const job of jobs) {
    const path = agreement_pdf_path(job.project_id, job.id)
    try {
      const { error } = await bucket.info(path)
      if (error) {
        if (error.statusCode !== "404" && error.status !== 404) throw error
        const pdf = await sign_agreement_pdf(job, certificate)
        const sha256 = createHash("sha256").update(pdf).digest("hex")
        const uploaded = await bucket.upload(path, pdf, {
          contentType: "application/pdf",
          upsert: false,
          cacheControl: "0",
          metadata: {
            sha256,
            contentHash: job.content_hash,
            fingerprint: certificate.fingerprint,
          },
        })
        if (!uploaded.error) {
          results.push(
            (await record_pdf(job, pdf.length, sha256, certificate.fingerprint))
              ? "ready"
              : "lease_lost"
          )
          continue
        }
        // A previous attempt may have stored the PDF before its lease expired.
      }
      const stored = await bucket.info(path)
      if (stored.error) throw stored.error
      const { size, metadata } = stored.data
      if (
        !size ||
        metadata?.contentHash !== job.content_hash ||
        typeof metadata?.sha256 !== "string" ||
        !/^[0-9a-f]{64}$/.test(metadata.sha256) ||
        typeof metadata?.fingerprint !== "string" ||
        !/^[0-9a-f]{64}$/.test(metadata.fingerprint)
      )
        throw new Error("Stored PDF metadata is incomplete")
      results.push(
        (await record_pdf(job, size, metadata.sha256, metadata.fingerprint))
          ? "ready"
          : "lease_lost"
      )
    } catch {
      try {
        results.push(
          (await fail_pdf(job, "pdf_processing_failed"))
            ? "failed_attempt"
            : "lease_lost"
        )
      } catch {
        results.push("unrecorded")
      }
    }
  }
  return { claimed: jobs.length, results }
}
