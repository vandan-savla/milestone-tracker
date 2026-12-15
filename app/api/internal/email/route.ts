import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import { process_email_jobs } from "@/server/services/notifications/email_worker"
import { require_worker_token } from "@/server/services/workers/worker_auth"

/**
 * Process queued email
 * @tag Workers
 * @openapi
 * @description Requires an enabled mail transport and worker configuration.
 * @security WorkerToken
 * @responseSet worker
 * @response 200:email_jobs_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    require_worker_token(request.headers.get("authorization"))
    return Response.json(
      { data: await process_email_jobs() },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
