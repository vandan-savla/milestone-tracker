import {
  json_response,
  error_response,
  require_same_origin,
} from "@/server/http"
import { process_deadlines } from "@/server/services/deadline_worker"

export async function POST(request: Request) {
  try {
    require_same_origin(request)
    const result = await process_deadlines(request.headers.get("authorization"))
    return json_response(result, result.failed ? 503 : 200)
  } catch (error) {
    return error_response(error)
  }
}
