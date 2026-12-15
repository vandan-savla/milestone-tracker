import { error_response, response_headers } from "@/server/api/response"
import { limit_request_body, require_same_origin } from "@/server/api/request"
import { sign_in_input } from "@/server/schemas/requests"
import { sign_in } from "@/server/services/auth/authentication"

/**
 * Sign in
 * @tag Authentication
 * @openapi
 * @description Keep the session cookies from this response for subsequent requests.
 * @requestBody sign_in_input required
 * @responseHeader 200 Set-Cookie string Session cookies
 * @responseSet auth
 * @response 200:session_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const credentials = sign_in_input.parse(await request.json())
    return Response.json(
      { data: await sign_in(credentials) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
