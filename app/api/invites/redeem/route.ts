import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin, limit_request_body } from "@/server/api/request"
import { redemption_input } from "@/server/schemas/requests"
import { ensure_profile } from "@/server/services/profiles/profiles"
import { verified_session } from "@/server/services/auth/session"
import { redeem_invite } from "@/server/services/projects/invitations"

/**
 * Accept a project invitation
 * @tag Invitations
 * @openapi
 * @description Sign in with the email address specified on the invitation.
 * @security SessionCookie
 * @requestBody redemption_input required
 * @responseSet write
 * @response 200:redeem_response
 */
export async function POST(request: Request) {
  try {
    require_same_origin(request)
    request = limit_request_body(request, 8192)
    const { client, user } = await verified_session()
    const { token } = redemption_input.parse(await request.json())
    await ensure_profile(client, user)
    return Response.json(
      { data: { projectId: await redeem_invite(user.id, token) } },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error, request)
  }
}
