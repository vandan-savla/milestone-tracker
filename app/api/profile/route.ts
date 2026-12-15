import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { profile_input } from "@/server/schemas/requests"
import { update_profile } from "@/server/services/profiles/profiles"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { verified_session } from "@/server/services/auth/session"

/**
 * Read your profile
 * @tag Profile
 * @openapi
 * @security SessionCookie
 * @responseSet read
 * @response 200:profile_response
 */
export async function GET() {
  try {
    const { client, user } = await verified_session()
    return Response.json(
      { data: await ensure_profile(client, user) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Update your profile
 * @tag Profile
 * @openapi
 * @description Provide displayName, emailReminders, or both.
 * @security SessionCookie
 * @requestBody profile_input required
 * @responseSet write
 * @response 200:profile_response
 */
export async function PATCH(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { client, user } = await verified_session()
    const input = profile_input.parse(await request.json())
    await ensure_profile(client, user)
    return Response.json(
      { data: await update_profile(client, user.id, input) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
