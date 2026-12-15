import { error_response, response_headers } from "@/server/api/response"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { verified_session } from "@/server/services/auth/session"

/**
 * Read the current session
 * @tag Authentication
 * @openapi
 * @security SessionCookie
 * @responseSet read
 * @response 200:session_response
 */
export async function GET() {
  try {
    const { client, user } = await verified_session()
    const profile = await ensure_profile(client, user)
    return Response.json(
      { data: { user: { id: user.id, email: user.email }, profile } },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
