import type { NextRequest } from "next/server"
import { notification_list_query } from "@/server/schemas/parameters"
import { response_headers, error_response } from "@/server/api/response"
import { require_same_origin } from "@/server/api/request"
import {
  list_notifications,
  read_all_notifications,
} from "@/server/services/notifications/notifications"
import { read_session, verified_session } from "@/server/services/auth/session"

/**
 * List notifications
 * @tag Notifications
 * @openapi
 * @security SessionCookie
 * @query notification_list_query
 * @responseSet read
 * @response 200:notification_list_response
 */
export async function GET(request: NextRequest) {
  try {
    const { client, user } = await read_session()
    const { limit, before } = notification_list_query.parse(
      Object.fromEntries(request.nextUrl.searchParams)
    )
    return Response.json(
      { data: await list_notifications(client, user.id, limit, before) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}

/**
 * Mark all notifications read
 * @tag Notifications
 * @openapi
 * @security SessionCookie
 * @responseSet write
 * @response 200:marked_read_response
 */
export async function PATCH(request: Request) {
  try {
    require_same_origin(request)
    const { client, user } = await verified_session()
    return Response.json(
      { data: await read_all_notifications(client, user.id) },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
