import "server-only"
import { ApiError } from "@/server/api_error"
import { private_download_url } from "../storage/private_storage"

export function agreement_pdf_path(projectId: string, agreementId: string) {
  return `${projectId}/agreements/${agreementId}.pdf`
}

export async function signed_pdf_url(
  projectId: string,
  agreementId: string,
  document: unknown
) {
  const path = agreement_pdf_path(projectId, agreementId)
  if (
    !document ||
    typeof document !== "object" ||
    !("object_key" in document) ||
    document.object_key !== path ||
    !("sha256" in document) ||
    !("certificate_fingerprint" in document)
  ) {
    throw new ApiError(
      404,
      "document_unavailable",
      "The signed PDF is not ready"
    )
  }
  return {
    ...(await private_download_url(path, "signed-agreement.pdf")),
    sha256: document.sha256,
    certificateFingerprint: document.certificate_fingerprint,
  }
}
