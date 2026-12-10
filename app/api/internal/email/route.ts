import {
  json_response,
  error_response,
  require_same_origin,
} from "@/server/http"
import { process_email_jobs } from "@/server/services/email_worker"
import { require_worker_token } from "@/server/services/worker_auth"

export async function POST(request: Request) {
  try {
    require_same_origin(request)
    require_worker_token(request.headers.get("authorization"))
    return json_response(await process_email_jobs())
  } catch (error) {
    return error_response(error)
  }
}
