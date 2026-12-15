import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import { process_deadlines } from "@/server/services/milestones/deadline_worker"

/**
 * Process due deadlines
 * @tag Workers
 * @openapi
 * @security WorkerToken
 * @responseSet worker
 * @response 200:deadline_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    const result = await process_deadlines(request.headers.get("authorization"))
    return Response.json(
      { data: result },
      { headers: response_headers, status: result.failed ? 503 : 200 }
    )
  } catch (error) {
    return error_response(error)
  }
}
