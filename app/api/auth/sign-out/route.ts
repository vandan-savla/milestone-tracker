import { error_response, response_headers } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import { sign_out } from "@/server/services/auth/authentication"

/**
 * Sign out
 * @tag Authentication
 * @openapi
 * @security SessionCookie
 * @responseSet auth
 * @response 200:signout_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    await sign_out()
    return Response.json(
      { data: { signedOut: true } },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
