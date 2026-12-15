import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import { notification_id } from "@/server/schemas/requests"
import { read_notification } from "@/server/services/notifications/notifications"
import { verified_session } from "@/server/services/auth/session"

/**
 * Mark a notification read
 * @tag Notifications
 * @openapi
 * @security SessionCookie
 * @path notification_parameters
 * @responseSet write
 * @response 200:notification_response
 */
export async function PATCH(
  request: Request,
  context: RouteContext<"/api/notifications/[notification_id]">
) {
  try {
    require_same_origin(request)
    const { client, user } = await verified_session()
    return Response.json(
      {
        data: await read_notification(
          client,
          user.id,
          notification_id.parse((await context.params).notification_id)
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
