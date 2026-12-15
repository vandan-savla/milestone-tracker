import {
  app_origin,
  limit_request_body,
  require_same_origin,
} from "@/server/api/request"
import { error_response, response_headers } from "@/server/api/response"
import { sign_up_input } from "@/server/schemas/requests"
import { sign_up } from "@/server/services/auth/authentication"

/**
 * Register an account
 * @tag Authentication
 * @openapi
 * @description A session is issued immediately when email confirmation is disabled.
 * @requestBody sign_up_input required
 * @responseHeader 202 Set-Cookie string Session cookies
 * @responseSet auth
 * @response 202:signup_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const registration = sign_up_input.parse(await request.json())
    const callback = new URL("/auth/callback", app_origin(request))
    await sign_up(registration, callback.href)
    return Response.json(
      { data: { accepted: true } },
      { headers: response_headers, status: 202 }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
