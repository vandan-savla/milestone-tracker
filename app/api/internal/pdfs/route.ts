import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import { process_pdf_jobs } from "@/server/services/agreements/pdf_worker"
import { require_worker_token } from "@/server/services/workers/worker_auth"

/**
 * Process queued signed PDFs
 * @tag Workers
 * @openapi
 * @description Requires a signing certificate and worker configuration.
 * @security WorkerToken
 * @responseSet worker
 * @response 200:pdf_jobs_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    require_worker_token(request.headers.get("authorization"))
    return Response.json(
      { data: await process_pdf_jobs() },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
